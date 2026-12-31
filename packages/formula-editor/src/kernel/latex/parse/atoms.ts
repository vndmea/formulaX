import type { NumberingContext, ParseReaders, ParseState } from './context';
import type {
  FormulaCustomOperatorNode,
  FormulaFontNode,
  FormulaNode,
  FormulaOperatorNode,
  FormulaRow,
  FormulaScriptRole,
} from '../../types';
import {
  closeDelimiterOf,
  createCommandSymbol,
  createLiteralPrime,
  createRow,
  createSymbol,
  createTypedSymbol,
  isFormulaCharacter,
} from '../../nodes';
import { ParseError } from './cursor';
import { createNodeId } from '../../ids';
import { boxBodyMode, getBoxCommand } from '../../box';
import { readTextAccentArgument, readTextBox, readTextRow } from './text';
import { makeBox, readBoxOption } from './decor';
import { getDeclaration } from '../../declarations';
import { readCharCode } from '../../char-code';
import { isMathClassCommand } from '../../math-class';
import { getBigOperator, getFunctionAtom, getSymbol } from '../../symbols';
import type { FormulaFontEntry } from '../../font';
import { getFontEntry, isPmbCommand } from '../../font';
import { getAccent, getOverUnder } from '../../accents';
import { getText } from '../../text';
import { readHorizontalSpacing } from '../../horizontal-spacing';
import { getSpacing } from '../../spacing';
import { getDelimiter, getSizeCommand } from '../../delimiters';

export function createAtomReaders(
  state: ParseState,
  readers: () => Pick<
    ParseReaders,
    | 'matches'
    | 'parseArgument'
    | 'parseBegin'
    | 'parseBracedRow'
    | 'parseDecorationCommand'
    | 'parseDelimiterAtom'
    | 'parseFractionAtom'
    | 'parseNumberingControl'
    | 'parseOptionalIndex'
    | 'parseOverUnder'
    | 'parseRequiredArgument'
    | 'parseRootBreak'
    | 'parseRow'
    | 'parseSubstack'
    | 'parseTextContent'
    | 'readCommandName'
    | 'readDelimiterToken'
    | 'readGroupName'
    | 'readInlineMath'
    | 'skipWhitespace'
  >,
) {
  const { src, infixRows } = state;

  function parseAtom(
    stops: readonly string[],
    topLevel = false,
    afterInfix = false,
    numbering?: NumberingContext,
  ): FormulaNode {
    const start = state.cursor;
    const char = src[state.cursor];
    // 5-I12：字面竖线 `|` 是可直接键入的定界符原子（KaTeX math textord U+2223，
    // 可作 \left/\right 实参）。渲染字形取定界符表，literal 保留源拼写供序列化。
    if (char === '|') {
      state.cursor += 1;
      return createTypedSymbol('|');
    }
    // T5-A：`/` `.` 按定界符表 ord 键入，literal 保源拼写（KaTeX 可挂角标）。
    if (char === '/' || char === '.') {
      state.cursor += 1;
      return createTypedSymbol(char);
    }
    if (char === "'") {
      throw new ParseError('invalid-character', start, 'a bare prime needs a math row');
    }
    if (isFormulaCharacter(char)) {
      state.cursor += 1;
      return createSymbol(char);
    }
    if (char === '{') {
      const body = readers().parseBracedRow();
      return infixRows.has(body) ? body.children[0] : { type: 'group', id: createNodeId('group'), body };
    }
    if (char === '[' && state.cdRowDepth > 0 && stops.includes('}') && /^\s*}/.test(src.slice(state.cursor + 1))) {
      state.cursor += 1;
      return createSymbol(char);
    }
    if (char === '(' || char === '[') {
      state.cursor += 1;
      const close = closeDelimiterOf(char)!;
      const body = readers().parseRow([close]);
      return { type: 'delimiters', id: createNodeId('delimiters'), open: char, close, stretchy: false, body };
    }
    // A brace group shields literal closing brackets from the outer optional label.
    if (char === ']' && state.inArrowLabel && stops.includes('}')) {
      state.cursor += 1;
      return createSymbol(char);
    }
    if (char === '}' || char === ')' || char === ']') {
      throw new ParseError('unexpected-close', start, 'unexpected ' + char);
    }
    if (char !== '\\') {
      throw new ParseError('invalid-character', start, 'expected a supported formula item');
    }
    // 顶层 \\ 换行（5-P9）：仅公式顶层合法（组内/环境内沿旧不支持口径——那里 \\ 是行
    // 分隔符或不被识别）。`[size]` 可选取参不支持（裁定 6，登记延后）→ invalid-character。
    if (topLevel && src.startsWith('\\\\', state.cursor)) {
      state.cursor += 2;
      readers().skipWhitespace();
      if (src[state.cursor] === '[') {
        throw new ParseError('invalid-character', state.cursor, 'the optional [size] argument of \\\\ is not supported yet');
      }
      return readers().parseRootBreak(numbering);
    }
    const command = readers().readCommandName();
    const box = getBoxCommand(command);
    if (box) {
      if (box === 'mathstrut') return { type: 'box', id: createNodeId('box'), command: box };
      if (box === 'raisebox' || boxBodyMode(box) === 'text') {
        const result = readTextBox(src, state.cursor, box, 'latex', readers().readInlineMath);
        state.cursor = result.end;
        return result.node;
      }
      const options = readBoxOption(src, state.cursor, box);
      state.cursor = options.end;
      return makeBox(box, readers().parseRequiredArgument(stops), 'math', options.option);
    }
    if (command === 'allowbreak' || command === 'nobreak') {
      return { type: 'breakControl', id: createNodeId('breakControl'), command };
    }
    const declaration = getDeclaration(command);
    if (declaration) {
      return { type: 'declaration', id: createNodeId('declaration'), command: declaration.command };
    }
    // An implicit color or font body ends before controls owned by the surrounding row.
    const implicitStops = [...stops];
    if (topLevel && afterInfix) implicitStops.push('\\\\', '\\newline');
    if (numbering) implicitStops.push('\\tag');
    if (numbering?.scope === 'environment') implicitStops.push('\\notag', '\\nonumber');
    switch (command) {
      case 'newline':
      case 'tag':
      case 'nonumber':
      case 'notag':
        return readers().parseNumberingControl(command, start, topLevel, numbering);
      case 'binom':
      case 'dbinom':
      case 'tbinom':
      case 'cfrac':
      case 'genfrac':
      case 'over':
      case 'atop':
      case 'choose':
      case 'brace':
      case 'brack':
      case 'above':
        return readers().parseFractionAtom(command, start, stops);
      case 'char': {
        const atom = readCharCode(src, state.cursor);
        if ('diagnostic' in atom) {
          const { type, position, message } = atom.diagnostic;
          throw new ParseError(type, position, message);
        }
        state.cursor = atom.end;
        return atom.node;
      }
      case 'xhookleftarrow':
      case 'xhookrightarrow':
      case 'xLeftarrow':
      case 'xleftarrow':
      case 'xleftharpoondown':
      case 'xleftharpoonup':
      case 'xLeftrightarrow':
      case 'xleftrightarrow':
      case 'xleftrightharpoons':
      case 'xlongequal':
      case 'xmapsto':
      case 'xRightarrow':
      case 'xrightarrow':
      case 'xrightharpoondown':
      case 'xrightharpoonup':
      case 'xrightleftharpoons':
      case 'xtofrom':
      case 'xtwoheadleftarrow':
      case 'xtwoheadrightarrow': {
        readers().skipWhitespace();
        const newGeometry = command !== 'xtwoheadleftarrow' && command !== 'xtwoheadrightarrow';
        const below = src[state.cursor] === '[' ? readers().parseOptionalIndex(newGeometry) : undefined;
        readers().skipWhitespace();
        if (state.cursor >= src.length) {
          throw new ParseError('unclosed-group', state.cursor, 'expected an upper arrow label');
        }
        return {
          type: 'stretchyArrow',
          id: createNodeId('stretchyArrow'),
          command,
          above: newGeometry ? readers().parseRequiredArgument(stops) : readers().parseArgument(stops),
          below,
        };
      }
      case 'rq':
        throw new ParseError('missing-base', start, 'a prime requires a base');
      case 'frac':
      case 'dfrac':
      case 'tfrac':
      case 'sqrt':
        return readers().parseFractionAtom(command, start, stops);
      case 'left':
      case 'right':
      case 'middle':
        return readers().parseDelimiterAtom(command, start);
      case 'begin':
        return readers().parseBegin(start, topLevel);
      case 'substack':
        return readers().parseSubstack();
      case 'end':
        throw new ParseError('unexpected-close', start, 'unexpected \\end');
      case 'rule':
        return readers().parseDecorationCommand(command, stops, implicitStops);
      case 'boxed':
      case 'cancel':
      case 'bcancel':
      case 'xcancel':
      case 'phase':
        return { type: 'mathAnnotation', id: createNodeId('mathAnnotation'), command, body: readers().parseRequiredArgument(stops) };
      case 'angl': {
        readers().skipWhitespace();
        const char = src[state.cursor];
        const body = char === '{' ? readTextRow(src, state.cursor + 1, 'latex', true, readers().readInlineMath, true)
          : char === '+' ? { row: createRow([createSymbol(char)]), end: state.cursor + 1 }
          : readTextAccentArgument(src, state.cursor, 'latex', readers().readInlineMath);
        state.cursor = body.end;
        return { type: 'mathAnnotation', id: createNodeId('mathAnnotation'), command, body: body.row };
      }
      case 'angln':
        return { type: 'mathAnnotation', id: createNodeId('mathAnnotation'), command };
      case 'mathop':
        return parseCustomOperator(command, readers().parseRequiredArgument(stops), stops);
      case 'mod':
        return { type: 'mod', id: createNodeId('mod'), body: readers().parseRequiredArgument(stops) };
      case 'pmod':
      case 'pod':
        return { type: 'mod', id: createNodeId('mod'), command, body: readers().parseRequiredArgument(stops) };
      case 'operatornamewithlimits':
      case 'operatorname': {
        // A star is a suffix of the built-in command, after macro expansion.
        const afterCommand = state.cursor;
        while (/[ \t\n\r\f\v]/.test(src[state.cursor] ?? '')) state.cursor += 1;
        const starred = command === 'operatorname' && src[state.cursor] === '*';
        state.cursor = starred ? state.cursor + 1 : afterCommand;
        // S5-B（EDITOR-005 §27 预留路径）：\operatorname{arg} → 函数原子，
        // 与 \sin 复用同一布局（正立 + op 间距）与序列化机制。
        // 名字只接受非空连续字母：空/含空格或数字等按 invalid-character 拒绝。
        const name = readers().readGroupName();
        const contentStart = state.cursor - 1 - name.length;
        const invalidIndex = name.search(/[^A-Za-z]/);
        if (name === '' || invalidIndex !== -1) {
          throw new ParseError(
            'invalid-character',
            contentStart + Math.max(invalidIndex, 0),
            'expected a non-empty run of letters for \\operatorname',
          );
        }
        if (starred || command === 'operatornamewithlimits') {
          const body = createRow(Array.from(name, createSymbol));
          return parseCustomOperator(starred ? 'operatorname*' : 'operatornamewithlimits', body, stops);
        }
        return { type: 'function', id: createNodeId('func'), name };
      }
      case 'verb':
      case 'textcolor':
      case 'color':
      case 'colorbox':
      case 'fcolorbox':
        return readers().parseDecorationCommand(command, stops, implicitStops);
      default: {
        if (isMathClassCommand(command)) {
          return { type: 'mathClass', id: createNodeId('mathClass'), command, body: readers().parseRequiredArgument(stops) };
        }
        // 5-I14（M4）：大运算符统一查表分派（\int/\sum/\prod/\lim 与 P14 新增 11 条），
        // 不再逐条硬编码 case。紧随其后的 _/^（任意顺序）是节点自身的限位，而非包一层
        // scripts；显式 \limits/\nolimits 后缀先于限位，覆盖该运算符默认限位模式。
        const bigOperator = getBigOperator(command);
        if (bigOperator) {
          const node: FormulaOperatorNode = {
            type: 'operator',
            id: createNodeId('op'),
            command: bigOperator.command,
          };
          return parseOperatorLimits(node, stops);
        }
        const fontEntry = getFontEntry(command);
        if (fontEntry) {
          return parseFont(fontEntry, stops, implicitStops);
        }
        if (isPmbCommand(command)) {
          // \pmb 伪粗体：体 = 显式参数（不 normalize；间距 binrelClass 在 spacing.ts
          // 内自行解一层组边界取首元素）。
          return { type: 'pmb', id: createNodeId('pmb'), body: readers().parseArgument(stops) };
        }
        const accent = getAccent(command);
        if (accent) {
          const base = accent.decoration ? readers().parseRequiredArgument(stops) : readers().parseArgument(stops);
          return { type: 'accent', id: createNodeId('accent'), command: accent.command, base };
        }
        const overUnder = getOverUnder(command);
        if (overUnder) {
          return readers().parseOverUnder(overUnder, stops);
        }
        const text = getText(command);
        if (text && !text.textOnly) {
          let content: FormulaRow;
          if (text.bareArgument) {
            readers().skipWhitespace();
            const result = readTextAccentArgument(src, state.cursor, 'latex', readers().readInlineMath);
            state.cursor = result.end;
            content = result.row;
          } else {
            content = readers().parseTextContent(true);
          }
          return { type: 'text', id: createNodeId('text'), command: text.command, content };
        }
        const horizontal = readHorizontalSpacing(src, start, 'math');
        if (horizontal) {
          if ('diagnostic' in horizontal) {
            const { type, position, message } = horizontal.diagnostic;
            throw new ParseError(type, position, message);
          }
          state.cursor = horizontal.end;
          return horizontal.node;
        }
        const spacing = getSpacing(command);
        if (spacing) {
          return { type: 'spacing', id: createNodeId('spacing'), command: spacing.command };
        }
        if (command === 'limits' || command === 'nolimits') {
          throw new ParseError('missing-base', start, '\\' + command + ' must immediately follow an operator');
        }
        if (getFunctionAtom(command)) {
          return { type: 'function', id: createNodeId('func'), name: command };
        }
        // 5-I11 尺寸定界符（\bigl( 等 16 条）：实参只接受 sizeable 定界符，
        // 非 sizeable 的 8 条宏定界符按 invalid-character 拒绝（KaTeX 同口径）。
        const sizeCommand = getSizeCommand(command);
        if (sizeCommand) {
          const delimiter = readers().readDelimiterToken('\\' + command, true);
          return { type: 'delimiterSize', id: createNodeId('delimiterSize'), command: sizeCommand.command, level: sizeCommand.level, delimiter };
        }
        // In atom position \lt and \gt are relations. Delimiter arguments use readDelimiterToken.
        const symbol = getSymbol(command) ?? getDelimiter('\\' + command);
        if (symbol) {
          return createCommandSymbol(symbol.glyph, command);
        }
        throw new ParseError('unsupported-command', start, 'unsupported LaTeX command \\' + command);
      }
    }
  }

  function parseCustomOperator(
    command: FormulaCustomOperatorNode['command'],
    body: FormulaRow,
    stops: readonly string[],
  ): FormulaCustomOperatorNode {
    return parseOperatorLimits({ type: 'customOperator', id: createNodeId('op'), command, body }, stops);
  }

  function parseOperatorLimits<T extends FormulaOperatorNode | FormulaCustomOperatorNode>(
    node: T,
    stops: readonly string[],
  ): T {
    readers().skipWhitespace();
    if (readers().matches('\\limits')) {
      state.cursor += '\\limits'.length;
      node.limits = 'limits';
    } else if (readers().matches('\\nolimits')) {
      state.cursor += '\\nolimits'.length;
      node.limits = 'nolimits';
    }
    for (;;) {
      readers().skipWhitespace();
      const token = src[state.cursor];
      if (token === "'") {
        if (node.sup) throw new ParseError('duplicate-script', state.cursor, 'the operator already has an upper script');
        node.sup = parsePrimeSuperscript(stops);
        continue;
      }
      if (token !== '_' && token !== '^') return node;
      const position = state.cursor++;
      const role: FormulaScriptRole = token === '^' ? 'sup' : 'sub';
      if (node[role]) {
        throw new ParseError('duplicate-script', position, 'the operator already has this limit');
      }
      if (node.command === 'lim' && role === 'sup') {
        throw new ParseError('duplicate-script', position, '\\lim only supports a lower limit');
      }
      node[role] = node.type === 'customOperator' ? readers().parseRequiredArgument(stops) : readers().parseArgument(stops);
    }
  }

  function parsePrimeSuperscript(stops: readonly string[]): FormulaRow {
    const primes: FormulaNode[] = [];
    while (true) {
      if (src[state.cursor] === "'") {
        primes.push(createLiteralPrime());
        state.cursor += 1;
      } else if (readers().matches('\\rq')) {
        primes.push(createCommandSymbol('\u2032', 'rq'));
        state.cursor += '\\rq'.length;
        const end = state.cursor;
        readers().skipWhitespace();
        // Existing \rq syntax permits separation from another \rq or from the explicit script.
        if (!readers().matches('\\rq') && src[state.cursor] !== '^') state.cursor = end;
      } else {
        break;
      }
    }
    if (src[state.cursor] === '^') {
      state.cursor += 1;
      primes.push(...readers().parseArgument(stops).children);
    }
    return createRow(primes);
  }


  /** 数学字族命令（font 节点）解析：开关形隐式体 / 参数形与 binrel 形显式体。 */
  function parseFont(entry: FormulaFontEntry, stops: readonly string[], implicitStops: readonly string[]): FormulaFontNode {
    const body = entry.form === 'switch'
      // 开关形（\rm 系）：隐式体到组边界——\color 机制复用（不消费停止记号、EOF 返回）。
      ? readers().parseRow(implicitStops, { consume: false, eofReturns: true, stopAtInfix: true })
      // 参数形 + binrel 形：显式体 = parseArgument 行原样入存（A3 更正——参数括号已由
      // parseArgument 消费，不再叠 normalizeArgument；\mathrm{{+}} = Ord、\mathrm{{x}} 保持原结构）。
      : readers().parseArgument(stops);
    return {
      type: 'font',
      id: createNodeId('font'),
      command: entry.command,
      family: entry.family,
      form: entry.form,
      body,
    };
  }

  return { parseAtom, parsePrimeSuperscript };
}
