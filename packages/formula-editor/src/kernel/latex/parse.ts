import { createNodeId } from '../ids';
import { getDeclaration } from '../declarations';
import { boxBodyMode, getBoxCommand } from '../box';
import { parseCd } from '../cd';
import { readCharCode } from '../char-code';
import { FRACTION_INFIX_COMMANDS, readFractionLength, readTexLength, ZERO_FRACTION_LENGTH } from '../fraction';
import type { FractionLength } from '../fraction';
import {
  canAttachLiteralPrime,
  canAttachScript,
  closeDelimiterOf,
  createCommandSymbol,
  createLiteralPrime,
  createRow,
  createSymbol,
  createTypedSymbol,
  isFormulaCharacter,
} from '../nodes';
import { getDelimiter, getSizeCommand } from '../delimiters';
import { getBigOperator, getFunctionAtom, getSymbol } from '../symbols';
import { getSpacing } from '../spacing';
import { readHorizontalSpacing } from '../horizontal-spacing';
import { isMathClassCommand } from '../math-class';
import { getAccent, getOverUnder, getTextAccent } from '../accents';
import { foldTextAtoms, getText, isEscapedTextCharacter, isFormulaTagCharacter, readTextAtom } from '../text';
import { getFontEntry, isPmbCommand } from '../font';
import type { FormulaFontEntry } from '../font';
import { parseColorValue } from '../color';
import { isMatrixEnv, isStarEnv, parseColSpec } from '../matrix-env';
import {
  isCenteredEnv,
  isEquationEnv,
  isMultilineEnv,
  isNumberingControl,
  isNumberingEnv,
  isPairsArgEnv,
  isTopLevelOnlyEnv,
} from '../multiline-env';
import { expandLatex } from './gullet';
import { scanVerbatim } from './verbatim';
import type { FormulaOverUnderEntry } from '../accents';
import type {
  FormulaBoxNode,
  FormulaCustomOperatorNode,
  FormulaDiagnostic,
  FormulaDiagnosticType,
  FormulaDelimiter,
  FormulaDoc,
  FormulaFontNode,
  FormulaFractionNode,
  FormulaFractionVariant,
  FormulaMatrixEnv,
  FormulaMultilineNode,
  FormulaNode,
  FormulaOperatorNode,
  FormulaOverUnderNode,
  FormulaRow,
  FormulaRuleNode,
  FormulaScriptRole,
  MatrixAlign,
  MatrixHline,
  MatrixRowSeparator,
  MultilineEnv,
} from '../types';

export type ParseLatexResult =
  | { ok: true; doc: FormulaDoc }
  | { ok: false; diagnostics: FormulaDiagnostic[] };

class ParseError extends Error {
  constructor(
    readonly type: FormulaDiagnosticType,
    readonly position: number,
    message: string,
  ) {
    super(message);
  }
}

const LETTER = /^[A-Za-z]$/;
const WHITESPACE = /\s/;
const DIGIT = /^[0-9]$/;
const TEXT_CONTROL_WORD = /^\\([A-Za-z]+)[ \t\r\n]*/;

const ROW_GAP = /^(?:[0-9]+(?:\.[0-9]*)?|\.[0-9]+)em$/;
const MAX_COLUMN_PAIRS = String(Number.MAX_SAFE_INTEGER);

interface NumberingContext {
  scope: 'root' | 'environment';
  tagPosition?: number;
  hasBreak?: boolean;
}

type TextReadMode = 'latex' | 'literal' | 'paste';
type TextReadResult = { row: FormulaRow; end: number };
type TextBoxScope = 'ambient' | 'explicit';

type InlineMathReader = (offset: number, closer?: '\\)' | '$') => TextReadResult;
type ParseTextFragmentResult =
  | { ok: true; row: FormulaRow }
  | { ok: false; diagnostics: FormulaDiagnostic[] };

export function parseTextFragment(source: string, literal = false, allowPlus = false, boxScope?: TextBoxScope): ParseTextFragmentResult {
  const result = parseSource(source, literal ? 'literal' : 'paste', allowPlus, boxScope);
  if (!result.ok) return result;
  const row = result.doc.root;
  const first = source.search(/\S/);
  if (row.children.length === 0 && source[first] === '\\') {
    return { ok: false, diagnostics: [{ type: 'invalid-character', position: first, message: 'no text to paste' }] };
  }
  return { ok: true, row };
}

function readBracedTextRow(
  source: string, offset: number, mode: TextReadMode, readInline: InlineMathReader, boxScope?: TextBoxScope,
): TextReadResult {
  let cursor = offset;
  while (cursor < source.length && WHITESPACE.test(source[cursor])) cursor += 1;
  if (source[cursor] !== '{') {
    throw new ParseError('unclosed-group', cursor, 'expected a braced group');
  }
  return readTextRow(source, cursor + 1, mode, true, readInline, false, boxScope);
}

function readUnderbar(source: string, offset: number, mode: TextReadMode, readInline: InlineMathReader, boxScope?: TextBoxScope): {
  node: FormulaOverUnderNode;
  end: number;
} {
  let cursor = offset;
  while (cursor < source.length && WHITESPACE.test(source[cursor])) cursor += 1;
  const glyph = source[cursor];
  const textMode = mode === 'paste' ? 'paste' : 'latex';
  const result = glyph === '{'
    ? readTextRow(source, cursor + 1, textMode, true, readInline, false, boxScope)
    : readBareUnderbarBody(source, cursor, readInline, boxScope);
  return {
    node: { type: 'overunder', id: createNodeId('overunder'), command: 'underbar', base: result.row },
    end: result.end,
  };
}

function readBareUnderbarBody(source: string, cursor: number, readInline: InlineMathReader, boxScope: TextBoxScope | undefined): TextReadResult {
  const glyph = source[cursor];
  if (glyph === undefined || glyph === '}') {
    throw new ParseError('unclosed-group', cursor, 'expected a text argument');
  }
  if (glyph === '\\' && getTextAccent(TEXT_CONTROL_WORD.exec(source.slice(cursor))?.[1] ?? source[cursor + 1] ?? '')) {
    return readTextAccentArgument(source, cursor, 'latex', readInline, boxScope);
  }
  if (glyph !== '\\' || isEscapedTextCharacter(source[cursor + 1] ?? '') || source[cursor + 1] === ' ') {
    const atom = readTextAtom(source, cursor, 'latex');
    if (atom && 'node' in atom) return { row: createRow([atom.node]), end: atom.end };
  }
  throw new ParseError('invalid-character', cursor, 'expected one literal text character or a braced argument');
}

function readTextCommand(source: string, offset: number, mode: TextReadMode, readInline: InlineMathReader, boxScope?: TextBoxScope): {
  node: FormulaNode;
  end: number;
} | undefined {
  const word = TEXT_CONTROL_WORD.exec(source.slice(offset));
  const command = word?.[1] ?? source[offset + 1] ?? '';
  const end = offset + (word?.[0].length ?? 2);
  const accent = getTextAccent(command);
  if (accent) {
    const argument = readTextAccentArgument(source, end, mode === 'paste' ? 'paste' : 'latex', readInline, boxScope);
    return { node: { type: 'accent', id: createNodeId('accent'), command: accent, base: argument.row }, end: argument.end };
  }
  if (command === 'underbar') return readUnderbar(source, end, mode, readInline, boxScope);
  if (command === 'verb') return readVerbatim(source, offset + 5);
  if (command === '(') {
    const { row, end: close } = readInline(end);
    return { node: { type: 'inlineMath', id: createNodeId('inlineMath'), body: row }, end: close };
  }
  if (command === ')') throw new ParseError('invalid-character', offset, 'unexpected inline math closer');
  const text = getText(command);
  if (text?.bareArgument) {
    const group = readTextAccentArgument(source, end, mode === 'paste' ? 'paste' : 'latex', readInline, boxScope);
    return { node: { type: 'text', id: createNodeId('text'), command: text.command, content: group.row }, end: group.end };
  }
  const box = getBoxCommand(command);
  if (box && boxBodyMode(box) !== 'math') return readTextBox(source, end, box, mode, readInline, boxScope);
  if (mode === 'literal' && !boxScope) return undefined;
  if (command === 'rule') return readRule(source, end);
  if (boxScope && (command === 'textcolor' || command === 'colorbox' || command === 'fcolorbox')) {
    const first = readColorParameter(source, end);
    const background = command === 'fcolorbox' ? readColorParameter(source, first.end) : first;
    const group = readBracedTextRow(source, background.end, mode, readInline, boxScope);
    const node: FormulaNode = command === 'textcolor'
      ? { type: 'color', id: createNodeId('color'), command, color: background.color, body: group.row, textBody: true }
      : { type: 'colorBox', id: createNodeId('colorBox'), background: background.color, body: group.row,
          ...(command === 'fcolorbox' ? { border: first.color } : {}) };
    return { node, end: group.end };
  }

  const declaration = getDeclaration(command);
  if (declaration) {
    return { node: { type: 'declaration', id: createNodeId('declaration'), command: declaration.command }, end };
  }
  if (text) {
    const group = readBracedTextRow(source, end, mode, readInline, boxScope);
    return { node: { type: 'text', id: createNodeId('text'), command: text.command, content: group.row }, end: group.end };
  }
  return undefined;
}

const RULE_WHITESPACE = /^[ \t\r\n\f\v]*/;
const RULE_FIELD_BOUNDARY = /^(?:[}\]&)]|\\\\|\\\)|\\(?:right|middle|end)(?![A-Za-z]))/;

function readColorParameter(source: string, offset: number): { color: string; end: number } {
  let start = offset;
  while (start < source.length && WHITESPACE.test(source[start])) start += 1;
  if (source[start] !== '{') throw new ParseError('unclosed-group', start, 'expected a braced color');
  start += 1;
  const end = source.indexOf('}', start);
  if (end < 0) throw new ParseError('unclosed-group', source.length, 'expected } to close the color group');
  const parsed = parseColorValue(source.slice(start, end));
  if (!parsed.ok) throw new ParseError('invalid-color', start, 'invalid color value');
  return { color: parsed.color, end: end + 1 };
}

function readRule(source: string, offset: number): { node: FormulaRuleNode; end: number } {
  let cursor = offset;
  const skipWhitespace = () => { cursor += RULE_WHITESPACE.exec(source.slice(cursor))![0].length; };

  function readLength(field: 'raise' | 'width' | 'height'): FractionLength {
    skipWhitespace();
    const first = source[cursor];
    const closing = field === 'raise' ? ']' : first === '{' ? '}' : undefined;
    if (first === undefined || RULE_FIELD_BOUNDARY.test(source.slice(cursor))) {
      throw new ParseError('unclosed-group', cursor, 'expected a rule ' + field);
    }
    if (closing) {
      cursor += 1;
      skipWhitespace();
    }
    const end = closing ? source.indexOf(closing, cursor) : source.length;
    if (end < 0) throw new ParseError('unclosed-group', source.length, 'expected ' + closing + ' to close the rule ' + field);
    if (cursor === end && field !== 'raise' && closing) {
      cursor = end + 1;
      return ZERO_FRACTION_LENGTH;
    }
    const parsed = readTexLength(source.slice(cursor, end), closing !== undefined, 'rule');
    if ('error' in parsed) throw new ParseError('invalid-character', cursor + parsed.error, parsed.message);
    if (field !== 'raise' && parsed.length.coefficient < 0) {
      throw new ParseError('invalid-character', cursor, 'rule ' + field + ' cannot be negative');
    }
    cursor = closing ? end + 1 : cursor + parsed.consumed;
    return parsed.length;
  }

  skipWhitespace();
  const raise = source[cursor] === '[' ? readLength('raise') : undefined;
  const width = readLength('width');
  const height = readLength('height');
  return { node: { type: 'rule', id: createNodeId('rule'), width, height, ...(raise ? { raise } : {}) }, end: cursor };
}

function readVerbatim(source: string, offset: number): { node: FormulaNode; end: number } {
  const result = scanVerbatim(source, offset);
  if ('diagnostic' in result) {
    const { type, position, message } = result.diagnostic;
    throw new ParseError(type, position, message);
  }
  const { end, ...literal } = result;
  return { node: { type: 'verbatim', id: createNodeId('verbatim'), ...literal }, end };
}

function readTextAccentArgument(
  source: string, offset: number, mode: TextReadMode, readInline: InlineMathReader, boxScope?: TextBoxScope,
): TextReadResult {
  const glyph = source[offset];
  if (glyph === '{') return readTextRow(source, offset + 1, mode, true, readInline, false, boxScope);
  if (glyph === undefined || glyph === '}') {
    throw new ParseError('unclosed-group', offset, 'expected a text accent argument');
  }
  if (WHITESPACE.test(glyph)) {
    return { row: createRow([createCommandSymbol(' ', 'space')]), end: offset + 1 };
  }
  if (glyph === '$' && boxScope === 'explicit') {
    const inline = readInline(offset + 1, '$');
    return { row: createRow([{ type: 'inlineMath', id: createNodeId('inlineMath'), body: inline.row }]), end: inline.end };
  }
  const command = glyph === '\\' ? readTextCommand(source, offset, mode, readInline, boxScope) : undefined;
  const atom = command ?? readTextAtom(source, offset, mode);
  if (atom && 'diagnostic' in atom) {
    const { type, position, message } = atom.diagnostic;
    throw new ParseError(type, position, message);
  }
  if (atom) return { row: createRow([atom.node]), end: atom.end };
  if (glyph === '\\') throw new ParseError('unsupported-command', offset, 'unsupported text accent argument');
  throw new ParseError('invalid-character', offset, 'expected a supported text character');
}

function readBoxOption(source: string, offset: number, command: FormulaBoxNode['command']): { end: number; option?: string } {
  let cursor = offset + RULE_WHITESPACE.exec(source.slice(offset))![0].length;
  if (command !== 'smash' || source[cursor] !== '[') return { end: cursor };
  let option = '';
  for (cursor += 1; cursor < source.length; cursor += 1) {
    const glyph = source[cursor];
    if (glyph === ']') return { end: cursor + 1, option };
    if (glyph === 't' || glyph === 'b') option += glyph;
    else if (!/^[ \t\r\n\f\v]$/.test(glyph)) throw new ParseError('invalid-character', cursor, 'invalid smash option');
  }
  throw new ParseError('unclosed-group', cursor, 'expected ] to close the smash option');
}

function readTextBoxArgument(
  source: string, offset: number, mode: TextReadMode, readInline: InlineMathReader, boxScope: TextBoxScope | undefined,
): TextReadResult {
  const start = offset + RULE_WHITESPACE.exec(source.slice(offset))![0].length;
  return readTextAccentArgument(source, start, mode === 'paste' ? 'paste' : 'latex', readInline, boxScope);
}

function readTextBox(
  source: string, offset: number, command: FormulaBoxNode['command'], mode: TextReadMode,
  readInline: InlineMathReader, boxScope?: TextBoxScope,
): { node: FormulaBoxNode; end: number } {
  if (command === 'mathstrut') return { node: { type: 'box', id: createNodeId('box'), command }, end: offset };
  if (command === 'raisebox') {
    const distance = readRaiseDistance(source, offset);
    const body = readTextBoxArgument(source, distance.end, mode, readInline, 'explicit');
    return {
      node: { type: 'box', id: createNodeId('box'), command, body: body.row, bodyMode: 'text', distance: distance.length },
      end: body.end,
    };
  }
  const options = readBoxOption(source, offset, command);
  const body = readTextBoxArgument(
    source, options.end, mode, readInline, boxBodyMode(command) === 'text' ? 'explicit' : boxScope ?? 'ambient',
  );
  return { node: makeBox(command, body.row, 'text', options.option), end: body.end };
}

function readRaiseDistance(source: string, offset: number): { length: FractionLength; end: number } {
  let start = offset + RULE_WHITESPACE.exec(source.slice(offset))![0].length;
  if (source[start] === undefined || RULE_FIELD_BOUNDARY.test(source.slice(start))) {
    throw new ParseError('unclosed-group', start, 'expected a raisebox distance');
  }
  const braced = source[start] === '{';
  if (braced) {
    start += 1;
    start += RULE_WHITESPACE.exec(source.slice(start))![0].length;
  }
  const close = braced ? source.indexOf('}', start) : source.length;
  if (close < 0) throw new ParseError('unclosed-group', source.length, 'expected } to close the raisebox distance');
  const length = start === close && braced
    ? { length: ZERO_FRACTION_LENGTH, consumed: 0 }
    : readTexLength(source.slice(start, close), braced, 'rule');
  if ('error' in length) throw new ParseError('invalid-character', start + length.error, length.message);
  const end = braced ? close + 1 : start + length.consumed;
  const bodyStart = end + RULE_WHITESPACE.exec(source.slice(end))![0].length;
  if (source[bodyStart] === '[') {
    throw new ParseError('invalid-character', bodyStart, 'optional height or depth is not supported for raisebox');
  }
  return { length: length.length, end: bodyStart };
}

function makeBox(
  command: Exclude<FormulaBoxNode['command'], 'mathstrut' | 'raisebox'>,
  body: FormulaRow, bodyMode: 'math' | 'text', option?: string,
): FormulaBoxNode {
  const box = { type: 'box' as const, id: createNodeId('box'), body, bodyMode };
  if (command === 'smash') return { ...box, command, option };
  return { ...box, command };
}

function readTextRow(
  source: string, offset: number, mode: TextReadMode, braced: boolean,
  readInline: InlineMathReader, allowPlus = false, boxScope?: TextBoxScope,
): TextReadResult {
  const nodes: FormulaNode[] = [];
  const end = braced ? source.length : source.trimEnd().length;
  let cursor = offset;
  while (cursor < end) {
    const glyph = source[cursor];
    if (braced && glyph === '}') {
      return { row: createRow(foldTextAtoms(nodes)), end: cursor + 1 };
    }
    if ((mode !== 'literal' || boxScope) && glyph === '{') {
      const group = readTextRow(source, cursor + 1, mode, true, readInline, allowPlus, boxScope);
      nodes.push({ type: 'group', id: createNodeId('group'), body: group.row });
      cursor = group.end;
      continue;
    }
    if (glyph === '$' && boxScope === 'explicit') {
      const inline = readInline(cursor + 1, '$');
      nodes.push({ type: 'inlineMath', id: createNodeId('inlineMath'), body: inline.row });
      cursor = inline.end;
      continue;
    }
    const command = glyph === '\\' ? readTextCommand(source, cursor, mode, readInline, boxScope) : undefined;
    if (command) {
      nodes.push(command.node);
      cursor = command.end;
      continue;
    }
    const atom = glyph === '+' && allowPlus
      ? { node: createSymbol(glyph), end: cursor + 1 }
      : readTextAtom(source, cursor, mode);
    if (atom && 'diagnostic' in atom) {
      const { type, position, message } = atom.diagnostic;
      throw new ParseError(type, position, message);
    }
    if (atom) {
      nodes.push(atom.node);
      cursor = atom.end;
      continue;
    }
    if (!braced || mode === 'paste') {
      throw new ParseError('invalid-character', cursor, 'cannot paste this content in text mode');
    }
    if (glyph === '\\') {
      throw new ParseError('unsupported-command', cursor, 'unsupported command in text content');
    }
    throw new ParseError('invalid-character', cursor, 'expected a supported text character');
  }
  if (braced) {
    throw new ParseError('unclosed-group', cursor, 'expected } to close the text group');
  }
  return { row: createRow(foldTextAtoms(nodes)), end: cursor };
}

export function parseLatex(source: string): ParseLatexResult {
  return parseSource(source);
}

function parseSource(source: string, textMode?: TextReadMode, allowPlus = false, boxScope?: TextBoxScope): ParseLatexResult {
  const expansion = expandLatex(source ?? '');
  if (!expansion.ok) {
    return { ok: false, diagnostics: expansion.diagnostics };
  }
  const src = expansion.text;
  const posMap = expansion.posMap;
  const stretchMap = expansion.stretchMap;
  const sourceEnd = (source ?? '').length;
  let cursor = 0;
  const infixRows = new WeakSet<FormulaRow>();
  let inArrowLabel = false;
  let inlineMathDepth = 0;
  let cdRowDepth = 0;
  let cdLabelDelimiter: string | undefined;
  // T5-B1：未闭合 `\left` 的深度计数（KaTeX delimsizing.ts 同口径）。
  // 深度在同一闭包内天然穿透花括号组、`\frac`/矩阵实参与环境体——`\middle`
  // 在这些位置合法（§7.1 oracle），仅布局层的伸缩传递止于它们。
  let leftRightDepth = 0;

  /** 查 \begin（展开后 text 坐标）对应的 \arraystretch：经 posMap 回源坐标查 stretchMap。 */
  function readArraystretch(beginStart: number): number | undefined {
    const sourcePos = posMap[beginStart];
    return sourcePos !== undefined ? stretchMap.get(sourcePos) : undefined;
  }

  function skipWhitespace(): void {
    while (cursor < src.length && WHITESPACE.test(src[cursor])) {
      cursor += 1;
    }
  }

  function matches(end: string): boolean {
    return src.startsWith(end, cursor)
      && (!end.startsWith('\\') || !LETTER.test(end.at(-1) ?? '') || !LETTER.test(src[cursor + end.length] ?? ''));
  }

  /**
   * 解析一行内容。stops 为该层的停止记号（如 '}'、'&'、'\end'）；
   * consume=false 时不消费停止记号（环境单元格由外层判定记号类型）；
   * eofReturns=true 时到达输入末尾直接返回（未闭合环境由外层报诊断）。
   * 行分隔记号 '\\' 特殊：其后跟任意字符（含字母）都属于记号本身，
   * 不能套用 matches 对 \end 的字母护栏。
   */
  function matchStop(token: string): boolean {
    if (token === '\\\\') return src.startsWith(token, cursor);
    if (cdRowDepth > 0 && (token === '\\cr' || token === '\\end') && src.startsWith(token, cursor)
      && tokenSeam(cursor + token.length)) return true;
    return matches(token);
  }

  function tokenSeam(offset: number): boolean {
    return offset > 0 && offset < src.length && posMap[offset] !== posMap[offset - 1] + 1;
  }

  function parseRow(
    stops: readonly string[] = [],
    options: { consume?: boolean; eofReturns?: boolean; stopAtInfix?: boolean; numbering?: NumberingContext } = {},
    topLevel = false,
  ): FormulaRow {
    let children: FormulaNode[] = [];
    const completed: FormulaNode[] = [];
    const numberingControls: FormulaNode[] = [];
    let numerator: FormulaRow | undefined;
    let variant: FormulaFractionVariant | undefined;

    function finishSegment(): FormulaNode[] {
      return numerator && variant
        ? [makeFraction(variant, numerator, createRow(children)), ...numberingControls]
        : children;
    }

    function finishRow(): FormulaRow {
      const segment = finishSegment();
      const row = createRow(completed.length ? [...completed, ...segment] : segment);
      if (variant && completed.length === 0) infixRows.add(row);
      return row;
    }

    for (;;) {
      skipWhitespace();
      const stop = stops.find(matchStop);
      if (stop !== undefined) {
        if (options.consume ?? true) {
          cursor += stop.length;
        }
        return finishRow();
      }
      if (cursor === src.length) {
        if (stops.length > 0 && !options.eofReturns) {
          throw new ParseError('unclosed-group', cursor, 'expected ' + stops.join(' or ') + ' to close the group');
        }
        return finishRow();
      }
      const token = src[cursor];
      const infix = token === '\\' && FRACTION_INFIX_COMMANDS.find((name) => matches('\\' + name));
      if (infix) {
        if (options.stopAtInfix) return finishRow();
        if (variant) throw new ParseError('invalid-character', cursor, 'only one infix fraction per math row');
        cursor += infix.length + 1;
        variant = infix === 'above' ? { command: infix, length: readAboveLength(stops) } : { command: infix };
        // Numbering controls annotate the row, not the numerator or denominator.
        const body: FormulaNode[] = [];
        for (const node of children) {
          (isNumberingControl(node) ? numberingControls : body).push(node);
        }
        numerator = createRow(body);
        children = [];
        continue;
      }
      if (token === "'" || matches('\\rq')) {
        const previous = children.at(-1);
        const attach = token === "'" ? canAttachLiteralPrime(previous) : canAttachScript(previous);
        if (!attach && token !== "'") {
          throw new ParseError('missing-base', cursor, 'a prime requires a base');
        }
        if (previous?.type === 'scripts' && previous.sup) {
          throw new ParseError('duplicate-script', cursor, 'the base already has a superscript');
        }
        const sup = parsePrimeSuperscript(stops);
        if (attach && previous) {
          children[children.length - 1] = previous.type === 'scripts'
            ? { ...previous, sup }
            : { type: 'scripts', id: createNodeId('scripts'), base: previous.type === 'group' ? previous.body : createRow([previous]), sup };
        } else {
          children.push({ type: 'scripts', id: createNodeId('scripts'), base: createRow(), sup });
        }
      } else if (token === '^' || token === '_') {
        const previous = children.at(-1);
        const position = cursor++;
        const role: FormulaScriptRole = token === '^' ? 'sup' : 'sub';
        if (!canAttachScript(previous)) {
          throw new ParseError('missing-base', position, 'a script requires a base');
        }
        if (previous.type === 'scripts' && previous[role]) {
          throw new ParseError('duplicate-script', position, 'the base already has this script');
        }
        const script = parseArgument(stops);
        children[children.length - 1] = previous.type === 'scripts'
          ? { ...previous, [role]: script }
          : { type: 'scripts', id: createNodeId('scripts'), base: previous.type === 'group' ? previous.body : createRow([previous]), [role]: script };
      } else {
        const start = cursor;
        const atom = parseAtom(stops, topLevel, variant !== undefined, options.numbering);
        if (atom.type === 'multiline' && isNumberingEnv(atom.env)) {
          if (children.length > 0 || completed.length > 0 || variant) {
            throw new ParseError('invalid-character', start, 'a numbered environment must be the entire formula');
          }
          skipWhitespace();
          if (cursor < src.length) {
            throw new ParseError('invalid-character', cursor, 'a numbered environment must be the entire formula');
          }
        }
        if (atom.type === 'cr' && topLevel) {
          completed.push(...finishSegment(), atom);
          numerator = undefined;
          variant = undefined;
          children = [];
          numberingControls.length = 0;
        } else if (variant && isNumberingControl(atom)) {
          numberingControls.push(atom);
        } else {
          children.push(atom);
        }
      }
    }
  }

  function parseAtom(
    stops: readonly string[],
    topLevel = false,
    afterInfix = false,
    numbering?: NumberingContext,
  ): FormulaNode {
    const start = cursor;
    const char = src[cursor];
    // 5-I12：字面竖线 `|` 是可直接键入的定界符原子（KaTeX math textord U+2223，
    // 可作 \left/\right 实参）。渲染字形取定界符表，literal 保留源拼写供序列化。
    if (char === '|') {
      cursor += 1;
      return createTypedSymbol('|');
    }
    // T5-A：`/` `.` 按定界符表 ord 键入，literal 保源拼写（KaTeX 可挂角标）。
    if (char === '/' || char === '.') {
      cursor += 1;
      return createTypedSymbol(char);
    }
    if (char === "'") {
      throw new ParseError('invalid-character', start, 'a bare prime needs a math row');
    }
    if (isFormulaCharacter(char)) {
      cursor += 1;
      return createSymbol(char);
    }
    if (char === '{') {
      const body = parseBracedRow();
      return infixRows.has(body) ? body.children[0] : { type: 'group', id: createNodeId('group'), body };
    }
    if (char === '[' && cdRowDepth > 0 && stops.includes('}') && /^\s*}/.test(src.slice(cursor + 1))) {
      cursor += 1;
      return createSymbol(char);
    }
    if (char === '(' || char === '[') {
      cursor += 1;
      const close = closeDelimiterOf(char)!;
      const body = parseRow([close]);
      return { type: 'delimiters', id: createNodeId('delimiters'), open: char, close, stretchy: false, body };
    }
    // A brace group shields literal closing brackets from the outer optional label.
    if (char === ']' && inArrowLabel && stops.includes('}')) {
      cursor += 1;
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
    if (topLevel && src.startsWith('\\\\', cursor)) {
      cursor += 2;
      skipWhitespace();
      if (src[cursor] === '[') {
        throw new ParseError('invalid-character', cursor, 'the optional [size] argument of \\\\ is not supported yet');
      }
      return parseRootBreak(numbering);
    }
    const command = readCommandName();
    const box = getBoxCommand(command);
    if (box) {
      if (box === 'mathstrut') return { type: 'box', id: createNodeId('box'), command: box };
      if (box === 'raisebox' || boxBodyMode(box) === 'text') {
        const result = readTextBox(src, cursor, box, 'latex', readInlineMath);
        cursor = result.end;
        return result.node;
      }
      const options = readBoxOption(src, cursor, box);
      cursor = options.end;
      return makeBox(box, parseRequiredArgument(stops), 'math', options.option);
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
        if (!topLevel) {
          throw new ParseError('invalid-character', start, '\\newline is only supported at the formula root');
        }
        skipWhitespace();
        if (src[cursor] === '[') {
          throw new ParseError('invalid-character', cursor, 'the optional [size] argument is not supported at the formula root');
        }
        skipLeadingBracketShield();
        return parseRootBreak(numbering, 'newline');
      case 'tag': {
        if (numbering === undefined || numbering.hasBreak) {
          throw new ParseError('invalid-character', start, '\\tag requires a numbered environment or a single-line formula');
        }
        if (numbering.tagPosition !== undefined) {
          throw new ParseError('invalid-character', start, 'a row can only have one explicit tag');
        }
        numbering.tagPosition = start;
        skipWhitespace();
        const starred = src[cursor] === '*';
        if (starred) cursor += 1;
        return { type: 'formulaTag', id: createNodeId('formulaTag'), starred, content: parseFormulaTagContent() };
      }
      case 'nonumber':
      case 'notag':
        if (numbering?.scope !== 'environment') {
          throw new ParseError('invalid-character', start, '\\' + command + ' requires a numbered environment');
        }
        return { type: 'numberSuppression', id: createNodeId('numberSuppression'), command };
      case 'binom':
      case 'dbinom':
      case 'tbinom':
        return makeFraction({ command }, parseRequiredArgument(stops), parseRequiredArgument(stops));
      case 'cfrac': {
        const alignment = readContinuedAlignment();
        return makeFraction({ command, alignment }, parseRequiredArgument(stops), parseRequiredArgument(stops));
      }
      case 'genfrac': {
        const open = readFractionDelimiter('open');
        const close = readFractionDelimiter('close');
        const field = readFractionField();
        const length = field.text ? parseLength(field.text, field.start, field.end).length : undefined;
        const style = readFractionStyle();
        return makeFraction({ command, open, close, length, style }, parseBracedRow(true), parseBracedRow(true));
      }
      case 'over':
      case 'atop':
      case 'choose':
      case 'brace':
      case 'brack':
      case 'above':
        throw new ParseError('invalid-character', start, 'infix fraction requires a math row');
      case 'char': {
        const atom = readCharCode(src, cursor);
        if ('diagnostic' in atom) {
          const { type, position, message } = atom.diagnostic;
          throw new ParseError(type, position, message);
        }
        cursor = atom.end;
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
        skipWhitespace();
        const newGeometry = command !== 'xtwoheadleftarrow' && command !== 'xtwoheadrightarrow';
        const below = src[cursor] === '[' ? parseOptionalIndex(newGeometry) : undefined;
        skipWhitespace();
        if (cursor >= src.length) {
          throw new ParseError('unclosed-group', cursor, 'expected an upper arrow label');
        }
        return {
          type: 'stretchyArrow',
          id: createNodeId('stretchyArrow'),
          command,
          above: newGeometry ? parseRequiredArgument(stops) : parseArgument(stops),
          below,
        };
      }
      case 'rq':
        throw new ParseError('missing-base', start, 'a prime requires a base');
      case 'frac':
        return { type: 'frac', id: createNodeId('frac'), numerator: parseBracedRow(true), denominator: parseBracedRow(true) };
      case 'dfrac':
        return { type: 'frac', id: createNodeId('frac'), style: 'display', numerator: parseBracedRow(true), denominator: parseBracedRow(true) };
      case 'tfrac':
        return { type: 'frac', id: createNodeId('frac'), style: 'text', numerator: parseBracedRow(true), denominator: parseBracedRow(true) };
      case 'sqrt': {
        skipWhitespace();
        const index = src[cursor] === '[' ? parseOptionalIndex() : undefined;
        return { type: 'radical', id: createNodeId('radical'), index, body: parseArgument(stops) };
      }
      case 'left': {
        // 5-I11：左右定界符独立读取（KaTeX checkDelimiter 同口径），允许
        // `\left( … \right]` 这类不配对组合；节点显式存 close。
        const open = readDelimiterToken('\\left', true);
        // T5-B1：深度在**读完合法左定界符之后**才增（`\left` 缺参不泄漏深度，
        // 对齐 KaTeX delimsizing.ts:190-197）；`\right` 实参读完再减，
        // try/finally 保证异常路径（未闭合/坏实参）不泄漏深度。
        leftRightDepth += 1;
        try {
          const body = parseRow(['\\right']);
          // parseRow 消费 `\right` 后停在定界符实参前；EOF 已在 parseRow 报未闭合。
          const close = readDelimiterToken('\\right', true);
          return { type: 'delimiters', id: createNodeId('delimiters'), open, close, stretchy: true, body };
        } finally {
          leftRightDepth -= 1;
        }
      }
      case 'right':
        throw new ParseError('unexpected-close', start, 'unexpected \\right');
      case 'middle': {
        // T5-B1：`\middle` 只在未闭合的 `\left` 内合法（KaTeX 同口径）；
        // 裸用沿用 `unexpected-close`，位置为命令起点。
        if (leftRightDepth === 0) {
          throw new ParseError('unexpected-close', start, '\\middle without preceding \\left');
        }
        return { type: 'middle', id: createNodeId('middle'), delimiter: readDelimiterToken('\\middle', true) };
      }
      case 'begin': {
        const envName = readGroupName();
        if (envName === 'CD') {
          if (inlineMathDepth > 0) throw new ParseError('unsupported-command', start, 'CD cannot occur inside text');
          const result = parseCd(src, cursor, {
            readRow(offset, boundaries, delimiter) {
              const previousDelimiter = cdLabelDelimiter;
              cdLabelDelimiter = delimiter;
              cdRowDepth += 1;
              cursor = offset;
              try {
                const row = parseRow(boundaries, { consume: false, eofReturns: true });
                return { row, end: cursor };
              } finally {
                cdLabelDelimiter = previousDelimiter;
                cdRowDepth -= 1;
              }
            },
            readEnd(offset) {
              cursor = offset + '\\end'.length;
              const name = readGroupName();
              return { name, end: cursor };
            },
            isTokenBoundary: tokenSeam,
            fail(type, position, message) {
              throw new ParseError(type, position, message);
            },
          });
          cursor = result.end;
          return result.node;
        }
        if (isMatrixEnv(envName)) {
          return parseEnvironment(start, envName);
        }
        if (isMultilineEnv(envName)) {
          return parseMultilineEnvironment(start, envName, topLevel);
        }
        throw new ParseError('unsupported-command', start, 'unsupported LaTeX environment ' + envName);
      }
      case 'substack':
        return parseSubstack();
      case 'end':
        throw new ParseError('unexpected-close', start, 'unexpected \\end');
      case 'rule': {
        const rule = readRule(src, cursor);
        cursor = rule.end;
        return rule.node;
      }
      case 'boxed':
      case 'cancel':
      case 'bcancel':
      case 'xcancel':
      case 'phase':
        return { type: 'mathAnnotation', id: createNodeId('mathAnnotation'), command, body: parseRequiredArgument(stops) };
      case 'angl': {
        skipWhitespace();
        const char = src[cursor];
        const body = char === '{' ? readTextRow(src, cursor + 1, 'latex', true, readInlineMath, true)
          : char === '+' ? { row: createRow([createSymbol(char)]), end: cursor + 1 }
          : readTextAccentArgument(src, cursor, 'latex', readInlineMath);
        cursor = body.end;
        return { type: 'mathAnnotation', id: createNodeId('mathAnnotation'), command, body: body.row };
      }
      case 'angln':
        return { type: 'mathAnnotation', id: createNodeId('mathAnnotation'), command };
      case 'mathop':
        return parseCustomOperator(command, parseRequiredArgument(stops), stops);
      case 'mod':
        return { type: 'mod', id: createNodeId('mod'), body: parseRequiredArgument(stops) };
      case 'pmod':
      case 'pod':
        return { type: 'mod', id: createNodeId('mod'), command, body: parseRequiredArgument(stops) };
      case 'operatornamewithlimits':
      case 'operatorname': {
        // A star is a suffix of the built-in command, after macro expansion.
        const afterCommand = cursor;
        while (/[ \t\n\r\f\v]/.test(src[cursor] ?? '')) cursor += 1;
        const starred = command === 'operatorname' && src[cursor] === '*';
        cursor = starred ? cursor + 1 : afterCommand;
        // S5-B（EDITOR-005 §27 预留路径）：\operatorname{arg} → 函数原子，
        // 与 \sin 复用同一布局（正立 + op 间距）与序列化机制。
        // 名字只接受非空连续字母：空/含空格或数字等按 invalid-character 拒绝。
        const name = readGroupName();
        const contentStart = cursor - 1 - name.length;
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
      case 'verb': {
        const { node, end } = readVerbatim(src, cursor);
        cursor = end;
        return node;
      }
      case 'textcolor': {
        // 裁定 2/3：显式体为数学模式行槽（\textcolor{color}{body}）；节点按 Ord。
        const color = readColorParam();
        return { type: 'color', id: createNodeId('color'), command: 'textcolor', color, body: parseArgument(stops) };
      }
      case 'color': {
        // 裁定 2/3：隐式体到当前组边界（stops）；节点按间距类透传（见 spacing.ts）。
        // 体不消费停止记号（consume:false）——`}`/`&`/`\end`/`\\` 归外层解析器所有；
        // 到达 EOF 时返回（eofReturns:true）由外层判定未闭合组/环境。
        const color = readColorParam();
        return { type: 'color', id: createNodeId('color'), command: 'color', color, body: parseRow(implicitStops, { consume: false, eofReturns: true, stopAtInfix: true }) };
      }
      case 'colorbox': {
        // 裁定 4：体 = 文本模式行（KaTeX hbox 同口径）。
        const background = readColorParam();
        return { type: 'colorBox', id: createNodeId('colorBox'), background, body: parseTextContent() };
      }
      case 'fcolorbox': {
        // 裁定 4/5：首颜色参数为边框色，次为背景色；体 = 文本模式行。
        const border = readColorParam();
        const background = readColorParam();
        return { type: 'colorBox', id: createNodeId('colorBox'), background, border, body: parseTextContent() };
      }
      default: {
        if (isMathClassCommand(command)) {
          return { type: 'mathClass', id: createNodeId('mathClass'), command, body: parseRequiredArgument(stops) };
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
          return { type: 'pmb', id: createNodeId('pmb'), body: parseArgument(stops) };
        }
        const accent = getAccent(command);
        if (accent) {
          const base = accent.decoration ? parseRequiredArgument(stops) : parseArgument(stops);
          return { type: 'accent', id: createNodeId('accent'), command: accent.command, base };
        }
        const overUnder = getOverUnder(command);
        if (overUnder) {
          return parseOverUnder(overUnder, stops);
        }
        const text = getText(command);
        if (text && !text.textOnly) {
          let content: FormulaRow;
          if (text.bareArgument) {
            skipWhitespace();
            const result = readTextAccentArgument(src, cursor, 'latex', readInlineMath);
            cursor = result.end;
            content = result.row;
          } else {
            content = parseTextContent(true);
          }
          return { type: 'text', id: createNodeId('text'), command: text.command, content };
        }
        const horizontal = readHorizontalSpacing(src, start, 'math');
        if (horizontal) {
          if ('diagnostic' in horizontal) {
            const { type, position, message } = horizontal.diagnostic;
            throw new ParseError(type, position, message);
          }
          cursor = horizontal.end;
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
          const delimiter = readDelimiterToken('\\' + command, true);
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

  function parseRootBreak(numbering?: NumberingContext, command?: 'newline'): FormulaNode {
    if (numbering?.tagPosition !== undefined) {
      throw new ParseError('invalid-character', numbering.tagPosition, '\\tag requires a single-line formula');
    }
    if (numbering !== undefined) numbering.hasBreak = true;
    return { type: 'cr', id: createNodeId('cr'), ...(command !== undefined ? { command } : {}) };
  }

  /** 读取一个定界符实参（`\left`/`\right`/`\big*` 后）：字面字符或定界符命令。
 *  `requireSizeable` 对齐 KaTeX `checkDelimiter`：只有 `delimiters` 集合内的
 *  32 条可伸缩定界符可作为 `\left`/`\right`/`\big*` 实参。 */
  function readDelimiterToken(context: string, requireSizeable = false): FormulaDelimiter {
    skipWhitespace();
    const start = cursor;
    const token = src[cursor];
    let spelling: FormulaDelimiter | undefined;
    if (
      token === '(' ||
      token === '[' ||
      token === ')' ||
      token === ']' ||
      token === '|' ||
      token === '<' ||
      token === '>' ||
      token === '/' ||
      token === '.'
    ) {
      cursor += 1;
      spelling = token as FormulaDelimiter;
    } else if (token === '\\') {
      const name = readCommandName();
      const candidate = ('\\' + name) as FormulaDelimiter;
      if (getDelimiter(candidate)) {
        spelling = candidate;
      }
    }
    const entry = spelling === undefined ? undefined : getDelimiter(spelling);
    if (spelling === undefined || entry === undefined || (requireSizeable && !entry.sizeable)) {
      throw new ParseError('invalid-character', start, 'expected a delimiter after ' + context);
    }
    return spelling;
  }

  /** 读取 {\name} 形式的组名（环境名）。 */
  function readGroupName(): string {
    skipWhitespace();
    if (src[cursor] !== '{') {
      throw new ParseError('unclosed-group', cursor, 'expected a braced group');
    }
    cursor += 1;
    const start = cursor;
    while (cursor < src.length && src[cursor] !== '}') {
      cursor += 1;
    }
    if (cursor === src.length) {
      throw new ParseError('unclosed-group', cursor, 'expected } to close the group');
    }
    cursor += 1;
    return src.slice(start, cursor - 1);
  }

  /**
   * 读取 {\colorvalue} 形式的颜色参数并校验（parseColorGroup 同口径）。
   * 非法颜色串 → invalid-color 诊断，位置 = 颜色参数首字符（0 基 token 起点，
   * 即组内颜色串的首字符，与 F1 的字符级索引口径并存）。
   */
  function readColorParam(): string {
    const { color, end } = readColorParameter(src, cursor);
    cursor = end;
    return color;
  }

  /**
   * 解析矩阵/分段环境体：& 分列、\\/\cr 分行；\hline/\hdashline 为行界横线记号。
   * * 变体可取参 [l|c|r]；array 必选列规格 {lcr|:}；行参差时补空单元格；空环境退化
   * 为 1×1；环境名不识别按 unsupported-command 处理。
   */
  function parseEnvironment(beginStart: number, env: string): FormulaNode {
    if (!isMatrixEnv(env)) {
      throw new ParseError('unsupported-command', beginStart, 'unsupported LaTeX environment ' + env);
    }

    // * 变体可选取参 [l|c|r]（缺省 = c，显式才存——保拼写 roundtrip 不输出默认 [c]）。
    let align: MatrixAlign | undefined;
    if (isStarEnv(env)) {
      skipWhitespace();
      if (src[cursor] === '[') {
        cursor += 1;
        const char = src[cursor];
        if (char !== 'l' && char !== 'c' && char !== 'r') {
          throw new ParseError('invalid-character', cursor, 'expected l, c or r as the starred matrix alignment');
        }
        cursor += 1;
        skipWhitespace();
        if (src[cursor] !== ']') {
          throw new ParseError('invalid-character', cursor, 'expected ] to close the alignment argument');
        }
        cursor += 1;
        align = char;
      }
    }

    // array 必选列规格 {<spec>}：l/c/r 序列 + |/: 竖线；非法字符（含 @）→ invalid-character。
    let colSpec: string | undefined;
    let arrayColumns = 0;
    if (env === 'array') {
      const spec = readColSpec();
      const parsed = parseColSpec(spec.raw);
      if (!parsed.ok) {
        throw new ParseError('invalid-character', spec.innerStart + parsed.position, 'unsupported array column spec');
      }
      if (parsed.result.columns === 0) {
        throw new ParseError('invalid-character', spec.innerStart, 'array column spec needs at least one column');
      }
      colSpec = spec.raw;
      arrayColumns = parsed.result.columns;
    }

    const cellStops = ['&', '\\end', '\\\\', '\\cr', '\\hline', '\\hdashline'];
    const rows: FormulaRow[][] = [];
    const rowSeparators: MatrixRowSeparator[] = [];
    const boundaryMarks: Array<{ boundary: number; kind: MatrixHline }> = [];

    // 首行上边界横线（boundary 0）。
    collectBoundaryHlines(boundaryMarks, rows.length);
    rows.push([]);

    for (;;) {
      rows[rows.length - 1].push(parseRow(cellStops, { consume: false, eofReturns: true }));
      skipWhitespace();
      if (src[cursor] === '&') {
        // array 列数由规格钉死：本行再分列即越界（QA 参照 invalid-character@`&`）。
        if (env === 'array' && rows[rows.length - 1].length >= arrayColumns) {
          throw new ParseError('invalid-character', cursor, 'array row cell count exceeds the declared columns');
        }
        cursor += 1;
        continue;
      }
      if (src.startsWith('\\\\', cursor)) {
        cursor += 2;
        rowSeparators.push('linebreak');
        collectBoundaryHlines(boundaryMarks, rows.length);
        rows.push([]);
        continue;
      }
      if (matches('\\cr')) {
        cursor += 3;
        rowSeparators.push('cr');
        collectBoundaryHlines(boundaryMarks, rows.length);
        rows.push([]);
        continue;
      }
      if (matches('\\hline') || matches('\\hdashline')) {
        // 行级横线记号：合法仅两个位置——行界（\begin 后 / \\或\cr 后，已由
        // collectBoundaryHlines 在 parseRow 前消费）与末行下边界（此处，紧接 \end）。
        // 到达此分支即「行中横线」（cellStops 已让 parseRow 在 \hline 前停住）：
        // 收集后必须紧接 \end，否则 invalid-character 指向记号反斜杠。
        const markStart = cursor;
        collectBoundaryHlines(boundaryMarks, rows.length);
        skipWhitespace();
        if (!matches('\\end')) {
          throw cursor === src.length
            ? new ParseError('unclosed-environment', cursor, `\\begin{${env}} is not closed`)
            : new ParseError('invalid-character', markStart, 'line mark is only allowed at a row boundary');
        }
        cursor += 4;
        const closeEnv = readGroupName();
        if (closeEnv !== env) {
          throw new ParseError('mismatched-environment', cursor, `\\end{${closeEnv}} does not match \\begin{${env}}`);
        }
        break;
      }
      if (matches('\\end')) {
        const endStart = cursor;
        cursor += 4;
        const closeEnv = readGroupName();
        if (closeEnv !== env) {
          throw new ParseError('mismatched-environment', endStart, `\\end{${closeEnv}} does not match \\begin{${env}}`);
        }
        break;
      }
      if (cursor === src.length) {
        throw new ParseError('unclosed-environment', cursor, `\\begin{${env}} is not closed`);
      }
      throw new ParseError('invalid-character', cursor, 'unexpected content in environment');
    }

    // 丢弃末尾 \\/\cr 直接产生的空行（既有口径）；但若其后紧跟行级横线（纯行行，
    // boundary 恰好指向该空行上界），保留——QA 口径 a\\\hline\end 往返须保拼写。
    const trailingEmpty =
      rows.length > 1 && rows[rows.length - 1].length === 1 && rows[rows.length - 1][0].children.length === 0;
    const lastRowTop = rows.length - 1;
    const isPureLineRow = trailingEmpty && boundaryMarks.some((mark) => mark.boundary === lastRowTop);
    if (trailingEmpty && !isPureLineRow) {
      rows.pop();
      rowSeparators.pop();
    }

    const rowCount = rows.length;
    const columns = arrayColumns > 0 ? arrayColumns : Math.max(...rows.map((row) => row.length));
    const cells: FormulaRow[] = [];
    for (const row of rows) {
      for (let index = 0; index < columns; index += 1) {
        cells.push(row[index] ?? createRow());
      }
    }

    // hlines 二维（长度 rowCount+1）：boundary 钳制到 0..rowCount（丢尾空行后合并）。
    const hlines: MatrixHline[][] = Array.from({ length: rowCount + 1 }, () => []);
    for (const mark of boundaryMarks) {
      const boundary = Math.min(mark.boundary, rowCount);
      hlines[boundary].push(mark.kind);
    }
    const hasHline = boundaryMarks.length > 0;
    const arraystretch = readArraystretch(beginStart);

    return {
      type: 'matrix',
      id: createNodeId('matrix'),
      env: env as FormulaMatrixEnv,
      columns,
      cells,
      ...(align !== undefined ? { align } : {}),
      ...(colSpec !== undefined ? { colSpec } : {}),
      ...(hasHline ? { hlines } : {}),
      ...(rowSeparators.some((separator) => separator === 'cr') ? { rowSeparators } : {}),
      ...(arraystretch !== undefined ? { arraystretch } : {}),
    };
  }

  /**
   * 解析多行对齐环境体（5-P9）：`&` 切换对齐单元格、`\\` 分行。alignedat 必选取参
   * {n}（正整数列对数，裁定 2）；gather 系与 split 仅公式顶层合法（topLevel 口径，
   * 裁定 4）；gather 系单列居中（`&` 非法）；split 最多一对（2 列，越界诊断）。
   * 末尾 `\\` 直接产生的空行按矩阵既有口径丢弃；空环境退化为单空行结构（emptySingleRow）。
   */
  function parseMultilineEnvironment(beginStart: number, env: MultilineEnv, topLevel: boolean): FormulaMultilineNode {
    const isNumberedBlock = isNumberingEnv(env);
    const isEquation = isEquationEnv(env);
    if (isTopLevelOnlyEnv(env) && !topLevel) {
      throw new ParseError('unsupported-command', beginStart, `\\begin{${env}} can be used only at the top level`);
    }

    const pairArg = isPairsArgEnv(env) ? readPositiveIntegerArg(env, isNumberedBlock) : undefined;
    const cellStops = isNumberedBlock ? ['&', '\\end', '\\\\'] : ['&', '\\end', '\\\\', '\\cr'];
    const rows: FormulaRow[][] = [[]];
    const rowSeparators: MatrixRowSeparator[] = [];
    const rowGaps: Array<string | null> = [];
    let numbering: NumberingContext | undefined = isNumberedBlock ? { scope: 'environment' } : undefined;

    for (;;) {
      const row = rows[rows.length - 1];
      row.push(parseRow(cellStops, { consume: false, eofReturns: true, numbering }));
      skipWhitespace();
      if (src[cursor] === '&') {
        if (isCenteredEnv(env) || isEquation) {
          throw new ParseError('invalid-character', cursor, `no alignment tabs are allowed in ${env}`);
        }
        // 对齐环境的声明是列对上限。旧 alignedat 的列数契约仍为 2×n。
        const exceedsPairs = pairArg !== undefined
          && (isNumberedBlock ? Math.ceil((row.length + 1) / 2) > pairArg.pairs : row.length >= pairArg.pairs * 2);
        if (exceedsPairs || (env === 'split' && row.length >= 2)) {
          throw new ParseError('invalid-character', cursor, 'too many alignment tabs in this row');
        }
        cursor += 1;
        continue;
      }
      if (src.startsWith('\\\\', cursor) || (!isNumberedBlock && matches('\\cr'))) {
        if (isEquation) {
          throw new ParseError('invalid-character', cursor, `no line breaks are allowed in ${env}`);
        }
        const separator = src.startsWith('\\\\', cursor) ? 'linebreak' : 'cr';
        cursor += separator === 'linebreak' ? 2 : 3;
        rowSeparators.push(separator);
        if (isNumberedBlock) {
          const gap = readOptionalRowGap();
          if (gap === undefined) skipLeadingBracketShield();
          rowGaps.push(gap ?? null);
          numbering = { scope: 'environment' };
        }
        rows.push([]);
        continue;
      }
      if (matches('\\end')) {
        const endStart = cursor;
        cursor += 4;
        const closeEnv = readGroupName();
        if (closeEnv !== env) {
          throw new ParseError('mismatched-environment', endStart, `\\end{${closeEnv}} does not match \\begin{${env}}`);
        }
        break;
      }
      if (cursor === src.length) {
        throw new ParseError('unclosed-environment', cursor, `\\begin{${env}} is not closed`);
      }
      throw new ParseError('invalid-character', cursor, 'unexpected content in environment');
    }

    let trailingBreak: FormulaMultilineNode['trailingBreak'];
    const trailingEmpty =
      rows.length > 1 && rows[rows.length - 1].length === 1 && rows[rows.length - 1][0].children.length === 0;
    if (trailingEmpty) {
      rows.pop();
      rowSeparators.pop();
      if (isNumberedBlock) {
        const gap = rowGaps.pop();
        trailingBreak = gap == null ? {} : { gap };
      }
    }

    const arraystretch = isNumberedBlock ? undefined : readArraystretch(beginStart);
    return {
      type: 'multiline',
      id: createNodeId('multiline'),
      env,
      rows,
      ...(pairArg !== undefined ? { pairs: pairArg.pairs } : {}),
      ...(isNumberedBlock && pairArg !== undefined ? { pairsSource: pairArg.source } : {}),
      ...(rowSeparators.includes('cr') ? { rowSeparators } : {}),
      ...(rowGaps.some((gap) => gap !== null) ? { rowGaps } : {}),
      ...(trailingBreak !== undefined ? { trailingBreak } : {}),
      ...(arraystretch !== undefined ? { arraystretch } : {}),
    };
  }

  // 空组紧接方括号时只隔开正文与换行参数，不生成可编辑槽。
  function skipLeadingBracketShield(): void {
    if (!src.startsWith('{}', cursor)) return;
    const start = cursor;
    cursor += 2;
    skipWhitespace();
    if (src[cursor] !== '[') cursor = start;
  }

  function readOptionalRowGap(): string | undefined {
    skipWhitespace();
    if (src[cursor] !== '[') return undefined;
    const start = ++cursor;
    const end = src.indexOf(']', start);
    if (end === -1) {
      throw new ParseError('invalid-character', start, 'expected a closing bracket after the row gap');
    }
    const raw = src.slice(start, end);
    if (!ROW_GAP.test(raw) || !Number.isFinite(Number(raw.slice(0, -2)))) {
      throw new ParseError('invalid-character', start, 'expected a finite nonnegative row gap in em');
    }
    cursor = end + 1;
    return raw;
  }

  /** 读取列对数并保留字面量，旧 alignedat 维持原数值域。 */
  function readPositiveIntegerArg(env: MultilineEnv, limitToSafeInteger: boolean): { pairs: number; source: string } {
    skipWhitespace();
    if (src[cursor] !== '{') {
      throw new ParseError('invalid-character', cursor, `\\begin{${env}} requires a braced positive-integer argument`);
    }
    cursor += 1;
    const argStart = cursor;
    while (cursor < src.length && DIGIT.test(src[cursor])) {
      cursor += 1;
    }
    if (cursor === src.length || src[cursor] !== '}') {
      throw new ParseError('invalid-character', argStart, `\\begin{${env}} requires a positive-integer argument`);
    }
    const raw = src.slice(argStart, cursor);
    cursor += 1;
    const significant = limitToSafeInteger ? raw.replace(/^0+/, '') : raw;
    if (limitToSafeInteger && (significant.length > MAX_COLUMN_PAIRS.length
      || (significant.length === MAX_COLUMN_PAIRS.length && significant > MAX_COLUMN_PAIRS))) {
      throw new ParseError('invalid-character', argStart, `column pair count must be at most ${MAX_COLUMN_PAIRS}`);
    }
    const pairs = Number(significant);
    if (!Number.isInteger(pairs) || pairs < 1) {
      throw new ParseError('invalid-character', argStart, `\\begin{${env}} requires a positive-integer argument`);
    }
    return { pairs, source: raw };
  }

  /** 解析 \substack 体（5-P9）：单列居中行序列，`\\` 分行；末尾空行丢弃。 */
  function parseSubstack(): FormulaNode {
    skipWhitespace();
    if (src[cursor] !== '{') {
      throw new ParseError('unclosed-group', cursor, 'expected a braced group for \\substack');
    }
    cursor += 1;
    const rows: FormulaRow[] = [];
    for (;;) {
      rows.push(parseRow(['\\\\', '}'], { consume: false, eofReturns: true }));
      skipWhitespace();
      if (src.startsWith('\\\\', cursor)) {
        cursor += 2;
        continue;
      }
      if (src[cursor] === '}') {
        cursor += 1;
        break;
      }
      if (cursor === src.length) {
        throw new ParseError('unclosed-group', cursor, 'expected } to close \\substack');
      }
      throw new ParseError('invalid-character', cursor, 'expected \\\\ or } inside \\substack');
    }
    const trailingEmpty = rows.length > 1 && rows[rows.length - 1].children.length === 0;
    if (trailingEmpty) {
      rows.pop();
    }
    return { type: 'substack', id: createNodeId('substack'), rows };
  }

  /** 收集连续 \hline/\hdashline 记号（boundary 由调用方按已完成行数传入）。 */
  function collectBoundaryHlines(target: Array<{ boundary: number; kind: MatrixHline }>, boundary: number): void {
    for (;;) {
      skipWhitespace();
      if (matches('\\hline')) {
        target.push({ boundary, kind: 'hline' });
        cursor += '\\hline'.length;
      } else if (matches('\\hdashline')) {
        target.push({ boundary, kind: 'hdashline' });
        cursor += '\\hdashline'.length;
      } else {
        return;
      }
    }
  }

  /** 读取 {<spec>} 形式的 array 列规格，返回原始串与组内起点（供诊断定位）。 */
  function readColSpec(): { raw: string; innerStart: number } {
    skipWhitespace();
    if (src[cursor] !== '{') {
      throw new ParseError('invalid-character', cursor, 'array requires a braced column spec');
    }
    cursor += 1;
    const innerStart = cursor;
    while (cursor < src.length && src[cursor] !== '}') {
      cursor += 1;
    }
    if (cursor === src.length) {
      throw new ParseError('unclosed-group', cursor, 'expected } to close the array column spec');
    }
    const raw = src.slice(innerStart, cursor);
    cursor += 1;
    return { raw, innerStart };
  }

  function parseOptionalIndex(arrowLabel = false): FormulaRow {
    cursor += 1;
    const previous = inArrowLabel;
    inArrowLabel ||= arrowLabel;
    try {
      return parseRow([']']);
    } finally {
      inArrowLabel = previous;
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
    skipWhitespace();
    if (matches('\\limits')) {
      cursor += '\\limits'.length;
      node.limits = 'limits';
    } else if (matches('\\nolimits')) {
      cursor += '\\nolimits'.length;
      node.limits = 'nolimits';
    }
    for (;;) {
      skipWhitespace();
      const token = src[cursor];
      if (token === "'") {
        if (node.sup) throw new ParseError('duplicate-script', cursor, 'the operator already has an upper script');
        node.sup = parsePrimeSuperscript(stops);
        continue;
      }
      if (token !== '_' && token !== '^') return node;
      const position = cursor++;
      const role: FormulaScriptRole = token === '^' ? 'sup' : 'sub';
      if (node[role]) {
        throw new ParseError('duplicate-script', position, 'the operator already has this limit');
      }
      if (node.command === 'lim' && role === 'sup') {
        throw new ParseError('duplicate-script', position, '\\lim only supports a lower limit');
      }
      node[role] = node.type === 'customOperator' ? parseRequiredArgument(stops) : parseArgument(stops);
    }
  }

  function parsePrimeSuperscript(stops: readonly string[]): FormulaRow {
    const primes: FormulaNode[] = [];
    while (true) {
      if (src[cursor] === "'") {
        primes.push(createLiteralPrime());
        cursor += 1;
      } else if (matches('\\rq')) {
        primes.push(createCommandSymbol('\u2032', 'rq'));
        cursor += '\\rq'.length;
        const end = cursor;
        skipWhitespace();
        // Existing \rq syntax permits separation from another \rq or from the explicit script.
        if (!matches('\\rq') && src[cursor] !== '^') cursor = end;
      } else {
        break;
      }
    }
    if (src[cursor] === '^') {
      cursor += 1;
      primes.push(...parseArgument(stops).children);
    }
    return createRow(primes);
  }

  function parseRequiredArgument(stops: readonly string[]): FormulaRow {
    skipWhitespace();
    if (cursor === src.length || '})]'.includes(src[cursor]) || stops.some(matchStop)
      || matches('\\right') || matches('\\end')) {
      throw new ParseError('unclosed-group', cursor, 'expected a mathematical argument');
    }
    return parseArgument(stops);
  }

  function parseArgument(stops: readonly string[]): FormulaRow {
    skipWhitespace();
    if (src[cursor] === '{') return parseBracedRow();
    const position = cursor;
    const atom = parseAtom(stops);
    if (atom.type === 'declaration') {
      throw new ParseError('invalid-character', position, 'a declaration requires a braced argument');
    }
    return createRow([atom]);
  }

  /** 数学字族命令（font 节点）解析：开关形隐式体 / 参数形与 binrel 形显式体。 */
  function parseFont(entry: FormulaFontEntry, stops: readonly string[], implicitStops: readonly string[]): FormulaFontNode {
    const body = entry.form === 'switch'
      // 开关形（\rm 系）：隐式体到组边界——\color 机制复用（不消费停止记号、EOF 返回）。
      ? parseRow(implicitStops, { consume: false, eofReturns: true, stopAtInfix: true })
      // 参数形 + binrel 形：显式体 = parseArgument 行原样入存（A3 更正——参数括号已由
      // parseArgument 消费，不再叠 normalizeArgument；\mathrm{{+}} = Ord、\mathrm{{x}} 保持原结构）。
      : parseArgument(stops);
    return {
      type: 'font',
      id: createNodeId('font'),
      command: entry.command,
      family: entry.family,
      form: entry.form,
      body,
    };
  }

  function makeFraction(variant: FormulaFractionVariant, numerator: FormulaRow, denominator: FormulaRow): FormulaFractionNode {
    return { type: 'frac', id: createNodeId('frac'), variant, numerator, denominator };
  }

  function trimFractionField(text: string, start: number): { text: string; start: number } {
    const leading = /^[ \t\n\r\f\v]*/.exec(text)![0].length;
    return { text: text.slice(leading).replace(/[ \t\n\r\f\v]+$/, ''), start: start + leading };
  }

  function readFractionField(): { text: string; start: number; end: number } {
    skipWhitespace();
    if (src[cursor] !== '{') {
      throw new ParseError('unclosed-group', cursor, 'expected a braced fraction parameter');
    }
    const start = ++cursor;
    let depth = 1;
    while (cursor < src.length) {
      const token = src[cursor];
      if (token === '\\') {
        readCommandName();
        continue;
      }
      if (token === '{') depth += 1;
      if (token === '}' && --depth === 0) {
        const end = cursor++;
        return { ...trimFractionField(src.slice(start, end), start), end };
      }
      cursor += 1;
    }
    throw new ParseError('unclosed-group', cursor, 'expected } to close the fraction parameter');
  }

  function readContinuedAlignment(): 'l' | 'r' | 'c' | undefined {
    skipWhitespace();
    if (src[cursor] !== '[') return undefined;
    const start = ++cursor;
    const end = src.indexOf(']', start);
    if (end === -1) throw new ParseError('unclosed-group', src.length, 'expected ] to close fraction alignment');
    const field = trimFractionField(src.slice(start, end), start);
    const value = field.text[0];
    if (value !== 'l' && value !== 'r' && value !== 'c') {
      throw new ParseError('invalid-character', field.start, 'expected fraction alignment l, r or c');
    }
    if (field.text.length !== 1) throw new ParseError('invalid-character', field.start + 1, 'expected one alignment letter');
    cursor = end + 1;
    return value;
  }

  function readFractionDelimiter(side: 'open' | 'close'): FormulaDelimiter | undefined {
    const field = readFractionField();
    if (!field.text || field.text === '.') return undefined;
    const token = /^\\(?:[A-Za-z]+|[\s\S])/.exec(field.text)?.[0] ?? field.text[0];
    const entry = getDelimiter(token);
    if (!entry?.sizeable || entry.mathClass !== side) {
      throw new ParseError('invalid-character', field.start, 'expected a sizeable ' + side + ' delimiter');
    }
    const rest = trimFractionField(field.text.slice(token.length), field.start + token.length);
    if (rest.text) throw new ParseError('invalid-character', rest.start, 'expected one fraction delimiter');
    return token as FormulaDelimiter;
  }

  function readFractionStyle(): '0' | '1' | '2' | '3' | undefined {
    const field = readFractionField();
    if (!field.text) return undefined;
    const value = field.text[0];
    if (value !== '0' && value !== '1' && value !== '2' && value !== '3') {
      throw new ParseError('invalid-character', field.start, 'expected fraction style 0, 1, 2 or 3');
    }
    if (field.text.length !== 1) throw new ParseError('invalid-character', field.start + 1, 'expected one style digit');
    return value;
  }

  function parseLength(text: string, start: number, end?: number): { length: FractionLength; consumed: number } {
    const result = readFractionLength(text, end !== undefined);
    if ('error' in result) {
      const position = result.error === text.length && end !== undefined ? end : start + result.error;
      throw new ParseError('invalid-character', position, result.message);
    }
    return result;
  }

  function readAboveLength(stops: readonly string[]): FractionLength {
    skipWhitespace();
    if (cursor === src.length || stops.some(matchStop) || matchStop('\\\\')) {
      throw new ParseError('unclosed-group', cursor, 'expected a fraction length');
    }
    if (src[cursor] === '{') {
      const field = readFractionField();
      return field.text ? parseLength(field.text, field.start, field.end).length : ZERO_FRACTION_LENGTH;
    }
    const result = parseLength(src.slice(cursor), cursor);
    cursor += result.consumed;
    return result.length;
  }

  function parseBracedRow(fractionArgument = false): FormulaRow {
    skipWhitespace();
    if (src[cursor] !== '{') {
      const command = fractionArgument ? TEXT_CONTROL_WORD.exec(src.slice(cursor))?.[1] : undefined;
      if (command && getDeclaration(command)) {
        throw new ParseError('invalid-character', cursor, 'a declaration requires a braced argument');
      }
      throw new ParseError('unclosed-group', cursor, 'expected a braced group');
    }
    cursor += 1;
    return parseRow(['}']);
  }

  function readInlineMath(offset: number, closer: '\\)' | '$' = '\\)'): TextReadResult {
    const previousDepth = leftRightDepth;
    leftRightDepth = 0;
    inlineMathDepth += 1;
    cursor = offset;
    try {
      const row = parseRow([closer, '}'], { consume: false });
      if (!src.startsWith(closer, cursor)) {
        throw new ParseError('unclosed-group', cursor, 'expected an inline math closer');
      }
      return { row, end: cursor + closer.length };
    } finally {
      inlineMathDepth -= 1;
      leftRightDepth = previousDepth;
    }
  }

  function parseFormulaTagContent(): FormulaRow {
    skipWhitespace();
    if (src[cursor] !== '{') {
      throw new ParseError('unclosed-group', cursor, 'expected a braced tag');
    }
    const start = ++cursor;
    const children: FormulaNode[] = [];
    while (cursor < src.length && src[cursor] !== '}') {
      const position = cursor;
      if (src[cursor] === '\\') {
        const command = readCommandName();
        if (command === 'textbackslash' && src.startsWith('{}', cursor)) {
          children.push(createSymbol('\\'));
          cursor += 2;
        } else if (command.length === 1 && '{}%#$&_'.includes(command)) {
          children.push(createSymbol(command));
        } else {
          throw new ParseError('invalid-character', position, 'unsupported escape in a formula tag');
        }
        continue;
      }
      const ch = String.fromCodePoint(src.codePointAt(cursor)!);
      if (!isFormulaTagCharacter(ch) || '{}%#$&_'.includes(ch)) {
        throw new ParseError('invalid-character', cursor, 'expected a supported tag character');
      }
      children.push(createSymbol(ch));
      cursor += ch.length;
    }
    if (cursor === src.length) {
      throw new ParseError('unclosed-group', cursor, 'expected } to close the tag');
    }
    if (!children.some((node) => node.type === 'symbol' && node.value.trim() !== '')) {
      throw new ParseError('invalid-character', start, 'a formula tag requires text');
    }
    cursor += 1;
    return createRow(children);
  }

  function parseTextContent(allowTextCommands = false): FormulaRow {
    const { row, end } = readBracedTextRow(src, cursor, allowTextCommands ? 'latex' : 'literal', readInlineMath);
    cursor = end;
    return row;
  }

  /**
   * over/under 族解析（decoration 特记法）：
   *  - line（overline/underline）：仅 base 槽，self-delimiting。
   *  - brace（overbrace/underbrace）：base 槽 + 可选注记槽，注记按方向 ^/_ 前缀，
   *    缺省时合法（注记槽空）。
   *  - stack（overset/underset）：注记槽前置且必填，随后 base 槽。
   */
  function parseOverUnder(entry: FormulaOverUnderEntry, stops: readonly string[]): FormulaNode {
    const { command, kind } = entry;
    if (entry.decoration === 'underbar') {
      const result = readUnderbar(src, cursor, 'latex', readInlineMath);
      cursor = result.end;
      return result.node;
    }
    if (entry.decoration === 'bracket') return parseBracket(entry, stops);
    if (kind === 'line') {
      const base = entry.decoration ? parseRequiredArgument(stops) : parseArgument(stops);
      return { type: 'overunder', id: createNodeId('overunder'), command, base };
    }
    if (kind === 'brace') {
      const base = parseArgument(stops);
      skipWhitespace();
      if (src[cursor] === (entry.above ? '^' : '_')) {
        cursor += 1;
        return {
          type: 'overunder',
          id: createNodeId('overunder'),
          command,
          base,
          note: parseArgument(stops),
        };
      }
      return { type: 'overunder', id: createNodeId('overunder'), command, base };
    }
    const read = command === 'stackrel' ? parseRequiredArgument : parseArgument;
    const note = read(stops);
    const base = read(stops);
    return { type: 'overunder', id: createNodeId('overunder'), command, note, base };
  }

  function parseBracket(entry: FormulaOverUnderEntry, stops: readonly string[]): FormulaNode {
    skipWhitespace();
    if (src[cursor] === '[') {
      throw new ParseError('invalid-character', cursor, 'a bracket decoration has no optional arguments');
    }
    const base = parseRequiredArgument(stops);
    const bracket: FormulaOverUnderNode = { type: 'overunder', id: createNodeId('overunder'), command: entry.command, base };
    const noteToken = entry.above ? '^' : '_';
    let opposite: FormulaRow | undefined;
    for (;;) {
      skipWhitespace();
      const token = src[cursor];
      if (token !== '^' && token !== '_') break;
      const position = cursor++;
      const isNote = token === noteToken;
      if (isNote ? bracket.note : opposite) {
        throw new ParseError('duplicate-script', position, 'the bracket already has this script');
      }
      const script = parseRequiredArgument(stops);
      if (isNote) bracket.note = script;
      else opposite = script;
    }
    if (!opposite) return bracket;
    return {
      type: 'scripts',
      id: createNodeId('scripts'),
      base: createRow([bracket]),
      ...(entry.above ? { sub: opposite } : { sup: opposite }),
    };
  }

  function readCommandName(): string {
    cursor += 1;
    const start = cursor;
    if (cursor < src.length && !LETTER.test(src[cursor])) {
      cursor += 1;
    } else {
      while (cursor < src.length && LETTER.test(src[cursor])) {
        if (cursor > start && src[cursor] === cdLabelDelimiter && tokenSeam(cursor)) break;
        cursor += 1;
      }
    }
    return src.slice(start, cursor);
  }

  try {
    const root = textMode
      ? readTextRow(src, src.length - src.trimStart().length, textMode, false, readInlineMath, allowPlus, boxScope).row
      : parseRow([], { numbering: { scope: 'root' } }, true);
    return { ok: true, doc: { type: 'doc', id: createNodeId('doc'), root } };
  } catch (error) {
    if (error instanceof ParseError) {
      // 诊断位置在展开后 text 坐标系：经 posMap 重映射回源（EOF 越界回退源末）。
      const position = error.position < src.length ? posMap[error.position] : sourceEnd;
      return { ok: false, diagnostics: [{ type: error.type, position, message: error.message }] };
    }
    throw error;
  }
}
