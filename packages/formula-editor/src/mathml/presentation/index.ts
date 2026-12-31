import { getDelimiter, getSizeCommand } from '../../kernel/delimiters';
import { getSymbol } from '../../kernel/symbols';
import type { FormulaNode, FormulaRow, FormulaSymbolNode, FormulaTextNode } from '../../kernel/types';
import { cleanXmlText, hasInvalidXmlCharacters } from '../../xml/encoding';
import type { MathMLTree } from '../contracts';
import { accent, operator, overUnder, scriptNode, stretchyArrow } from './decorations';
import { delimiter, fraction, matrix, multiline, substack, table } from './structures';
import { mathColor, mathFont, spacing } from './styles';
import { element, PresentationError, type Attributes, type PresentationContext, type PresentationOptions } from './tree';

function safeText(value: string, context: PresentationContext): string {
  if (hasInvalidXmlCharacters(value)) context.loseStyle();
  return cleanXmlText(value);
}

function symbol(node: FormulaSymbolNode, context: PresentationContext): MathMLTree {
  const value = safeText(node.value, context);
  const glyph = mathFont(value, context);
  const entry = node.command ? getSymbol(node.command) ?? getDelimiter('\\' + node.command) : undefined;
  if (context.text) return element('mtext', [value]);
  if (/^\d+$/.test(value)) return element('mn', [glyph.glyph]);
  if ((!entry || entry.mathClass === 'ord') && /^[\p{L}\p{M}]+$/u.test(value)) {
    return element('mi', [glyph.glyph], glyph.attrs);
  }
  return element('mo', [glyph.glyph]);
}

const textVariants: Readonly<Partial<Record<FormulaTextNode['command'], string>>> = {
  textbf: 'bold', textit: 'italic', emph: 'italic', texttt: 'monospace', textnormal: 'normal',
  textrm: 'normal', textmd: 'normal', textup: 'normal', textsf: 'sans-serif',
};

function styledText(node: FormulaTextNode, context: PresentationContext): MathMLTree {
  const body = context.row(node.content, { text: true, font: undefined });
  if (node.command === 'text') return body;
  if (node.command === 'fbox') return element('menclose', [body], { notation: 'box' });
  if (node.command === 'textcircled' || node.command === 'sout') {
    context.loseStyle();
    return body;
  }
  const variant = Object.hasOwn(textVariants, node.command) ? textVariants[node.command] : undefined;
  if (!variant) return body;
  context.loseStyle();
  return element('mstyle', [body], { mathvariant: variant });
}

function present(node: FormulaNode, context: PresentationContext): MathMLTree {
  switch (node.type) {
    case 'symbol': return symbol(node, context);
    case 'function': return element('mi', [safeText(node.name, context)], { mathvariant: 'normal' });
    case 'frac': return fraction(node, context);
    case 'radical': return node.index
      ? element('mroot', [context.row(node.body), context.row(node.index, { display: false })])
      : element('msqrt', [context.row(node.body)]);
    case 'scripts': return scriptNode(node, context);
    case 'operator': case 'customOperator': return operator(node, context);
    case 'delimiters': return element('mrow', [
      ...delimiter(node.open, 'prefix', node.stretchy),
      context.row(node.body),
      ...delimiter(node.close, 'postfix', node.stretchy),
    ]);
    case 'delimiterSize': {
      const role = getSizeCommand(node.command)?.mathClass;
      context.loseStyle();
      return element('mrow', delimiter(node.delimiter, role === 'open' ? 'prefix' : role === 'close' ? 'postfix' : 'infix', false));
    }
    case 'middle': return element('mrow', delimiter(node.delimiter, 'infix', true));
    case 'group': return context.row(node.body);
    case 'mathClass':
      context.loseStyle();
      return context.row(node.body);
    case 'mod': {
      const body = context.row(node.body);
      const label = node.command === 'pod' ? [] : [element('mo', ['mod'])];
      return element('mrow', node.command
        ? [...delimiter('(', 'prefix', false), ...label, body, ...delimiter(')', 'postfix', false)]
        : [...label, body]);
    }
    case 'accent': return accent(node, context);
    case 'overunder': return overUnder(node, context);
    case 'stretchyArrow': return stretchyArrow(node, context);
    case 'matrix': return matrix(node, context);
    case 'multiline': return multiline(node, context);
    case 'substack': return substack(node.rows, context);
    case 'text': return styledText(node, context);
    case 'inlineMath': return context.row(node.body, { text: false, display: false });
    case 'verbatim':
      if (node.starred) context.loseStyle();
      return element('mtext', [safeText(node.value, context)]);
    case 'font': return context.row(node.body, { font: node.family });
    case 'color': {
      const color = mathColor(node.color, context);
      const body = context.row(node.body, { text: context.text || node.textBody });
      return color ? element('mstyle', [body], { mathcolor: color }) : body;
    }
    case 'colorBox': {
      const color = mathColor(node.background, context);
      const body = context.row(node.body, { text: true });
      if (node.border) context.loseStyle();
      return color ? element('mstyle', [body], { mathbackground: color }) : body;
    }
    case 'mathAnnotation': {
      if (node.command === 'angln' || node.command === 'angl' || node.command === 'phase') {
        throw new PresentationError('UNSUPPORTED_STRUCTURE');
      }
      const notation = {
        boxed: 'box', cancel: 'updiagonalstrike', bcancel: 'downdiagonalstrike',
        xcancel: 'updiagonalstrike downdiagonalstrike',
      }[node.command];
      return element('menclose', [context.row(node.body)], { notation });
    }
    case 'spacing': return spacing(node, context);
    case 'pmb':
      context.loseStyle();
      return context.row(node.body, { font: 'boldsymbol' });
    case 'box':
      context.loseStyle();
      if (node.command === 'mathstrut') return element('mrow');
      if (node.command === 'phantom' || node.command === 'hphantom' || node.command === 'vphantom') return element('mrow');
      return context.row(node.body, { text: node.bodyMode === 'text' });
    case 'rule':
      context.loseStyle();
      return element('mrow');
    case 'formulaTag': case 'numberSuppression': case 'breakControl': case 'declaration': case 'cr':
      return element('mrow');
    case 'cd':
      throw new PresentationError('UNSUPPORTED_STRUCTURE');
  }
}

const styleSwitches: Readonly<Partial<Record<string, Attributes>>> = {
  displaystyle: { displaystyle: 'true', scriptlevel: '0' },
  textstyle: { displaystyle: 'false', scriptlevel: '0' },
  scriptstyle: { displaystyle: 'false', scriptlevel: '1' },
  scriptscriptstyle: { displaystyle: 'false', scriptlevel: '2' },
};

function readsAsArgument(node: FormulaNode | undefined): boolean {
  if (!node) return false;
  switch (node.type) {
    case 'symbol': return /^[\p{L}\p{N}]$/u.test(node.value);
    case 'group': case 'delimiters': case 'frac': case 'radical': case 'scripts':
    case 'operator': case 'function': case 'font':
      return true;
    default:
      return false;
  }
}

function appliesFunction(node: FormulaNode): boolean {
  return node.type === 'function'
    || (node.type === 'scripts' && node.base.children.length === 1 && node.base.children[0]?.type === 'function');
}

function digit(node: FormulaNode | undefined): node is FormulaSymbolNode {
  return node?.type === 'symbol' && /^[0-9]$/.test(node.value);
}

function dot(node: FormulaNode | undefined): node is FormulaSymbolNode {
  return node?.type === 'symbol' && node.value === '.';
}

/** Read left-to-right so a second decimal mark is emitted as punctuation, not joined to the same number. */
function readNumber(nodes: FormulaNode[], start: number): { value: string; end: number } | undefined {
  const first = nodes[start];
  if (!digit(first) && !(dot(first) && !digit(nodes[start - 1]) && digit(nodes[start + 1]))) return undefined;
  let end = start;
  while (digit(nodes[end])) end++;
  if (dot(nodes[end]) && digit(nodes[end + 1])) {
    end++;
    while (digit(nodes[end])) end++;
  }
  return { value: nodes.slice(start, end).map(node => (node as FormulaSymbolNode).value).join(''), end };
}

function inlineRow(nodes: FormulaNode[], base: PresentationContext): MathMLTree {
  let context = base;
  let style: Attributes | undefined;
  let collected: MathMLTree[] = [];
  const chunks: MathMLTree[] = [];
  function flush(): void {
    if (style && collected.length) chunks.push(element('mstyle', [element('mrow', collected)], style));
    else for (const child of collected) chunks.push(child);
    collected = [];
  }
  let index = 0;
  while (index < nodes.length) {
    const node = nodes[index];
    if (node.type === 'declaration') {
      if (Object.hasOwn(styleSwitches, node.command)) {
        flush();
        style = styleSwitches[node.command];
        context = { ...base, display: node.command === 'displaystyle' };
      } else context.loseStyle();
      index++;
      continue;
    }
    if (context.text && node.type === 'symbol') {
      let end = index + 1;
      const parts = [node.value];
      while (end < nodes.length) {
        const next = nodes[end];
        if (next.type !== 'symbol') break;
        parts.push(next.value);
        end++;
      }
      collected.push(element('mtext', [safeText(parts.join(''), context)]));
      index = end;
      continue;
    }
    const number = !context.text && readNumber(nodes, index);
    if (number) {
      collected.push(element('mn', [mathFont(number.value, context).glyph]));
      index = number.end;
      continue;
    }
    if (node.type !== 'formulaTag' && node.type !== 'numberSuppression' && node.type !== 'breakControl') {
      collected.push(present(node, context));
    }
    if (appliesFunction(node) && readsAsArgument(nodes[index + 1])) collected.push(element('mo', ['\u2061']));
    index++;
  }
  flush();
  return element('mrow', chunks);
}

export function presentation(row: FormulaRow, options: PresentationOptions, loseStyle: () => void): MathMLTree {
  const context: PresentationContext = {
    ...options,
    loseStyle,
    row(child, updates) {
      return presentation(child, {
        display: updates?.display ?? this.display,
        text: updates?.text ?? this.text,
        font: updates && Object.hasOwn(updates, 'font') ? updates.font : this.font,
      }, loseStyle);
    },
  };
  const children = row.children;
  const breaks = children.flatMap((node, index) => node.type === 'cr' ? [index] : []);
  if (!breaks.length) return inlineRow(children, context);
  let start = 0;
  const rows: MathMLTree[][] = [];
  for (const end of [...breaks, children.length]) {
    rows.push([inlineRow(children.slice(start, end), context)]);
    start = end + 1;
  }
  return table(rows);
}
