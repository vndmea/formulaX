import { getDelimiter } from '../../kernel/delimiters';
import type { FractionLength } from '../../kernel/fraction';
import type {
  FormulaDelimiter, FormulaFractionNode, FormulaMatrixNode, FormulaMultilineNode, FormulaRow,
} from '../../kernel/types';
import type { MathMLTree } from '../contracts';
import { element, PresentationError, type Attributes, type PresentationContext } from './tree';

export function fence(glyph: string, form: 'prefix' | 'infix' | 'postfix', stretchy: boolean): MathMLTree {
  return element('mo', [glyph], { fence: 'true', form, stretchy: String(stretchy) });
}

export function delimiter(
  spelling: FormulaDelimiter, form: 'prefix' | 'infix' | 'postfix', stretchy: boolean,
): MathMLTree[] {
  const entry = getDelimiter(spelling);
  if (!entry) throw new PresentationError('INVALID_INPUT');
  return entry.glyph ? [fence(entry.glyph, form, stretchy)] : [];
}

function ruleThickness(length: FractionLength | undefined): Attributes | undefined {
  if (!length) return undefined;
  if (!Number.isFinite(length.coefficient) || length.coefficient < 0) throw new PresentationError('INVALID_INPUT');
  return { linethickness: length.coefficient === 0 ? '0' : String(Number(length.coefficient.toFixed(6))) + 'em' };
}

export function fraction(node: FormulaFractionNode, context: PresentationContext): MathMLTree {
  const variant = node.variant;
  const left = variant?.command === 'genfrac' ? variant.open : undefined;
  const right = variant?.command === 'genfrac' ? variant.close : undefined;
  const slots = [context.row(node.numerator, { display: false }), context.row(node.denominator, { display: false })];
  switch (variant?.command) {
    case 'binom': case 'dbinom': case 'tbinom': case 'choose':
      return element('mrow', [fence('(', 'prefix', true), element('mfrac', slots, { linethickness: '0' }), fence(')', 'postfix', true)]);
    case 'brace':
      return element('mrow', [fence('{', 'prefix', true), element('mfrac', slots, { linethickness: '0' }), fence('}', 'postfix', true)]);
    case 'brack':
      return element('mrow', [fence('[', 'prefix', true), element('mfrac', slots, { linethickness: '0' }), fence(']', 'postfix', true)]);
    case 'atop':
      return element('mfrac', slots, { linethickness: '0' });
    case 'above':
      return element('mfrac', slots, ruleThickness(variant.length));
    case 'genfrac': {
      if (variant.style) context.loseStyle();
      const body = element('mfrac', slots, ruleThickness(variant.length));
      if (!left && !right) return body;
      return element('mrow', [
        ...(left ? delimiter(left, 'prefix', true) : []), body, ...(right ? delimiter(right, 'postfix', true) : []),
      ]);
    }
    case 'cfrac':
      if (variant.alignment) context.loseStyle();
      return element('mstyle', [element('mfrac', slots)], { displaystyle: 'true' });
    default: {
      const body = element('mfrac', slots);
      return node.style ? element('mstyle', [body], { displaystyle: String(node.style === 'display') }) : body;
    }
  }
}

export function table(rows: readonly (readonly MathMLTree[])[], attrs?: Attributes): MathMLTree {
  return element('mtable', rows.map(row => element('mtr', row.map(cell => element('mtd', [cell])))), attrs);
}

const matrixFences: Readonly<Partial<Record<FormulaMatrixNode['env'], readonly [string, string]>>> = {
  pmatrix: ['(', ')'], 'pmatrix*': ['(', ')'],
  bmatrix: ['[', ']'], 'bmatrix*': ['[', ']'],
  Bmatrix: ['{', '}'], 'Bmatrix*': ['{', '}'],
  vmatrix: ['|', '|'], 'vmatrix*': ['|', '|'],
  Vmatrix: ['‖', '‖'], 'Vmatrix*': ['‖', '‖'],
  cases: ['{', ''], dcases: ['{', ''], rcases: ['', '}'], drcases: ['', '}'],
};

const alignmentValues: Readonly<Record<string, string>> = { l: 'left', c: 'center', r: 'right' };

function matrixAlignment(node: FormulaMatrixNode, context: PresentationContext): Attributes | undefined {
  const align = node.align ?? (node.env.toLowerCase().endsWith('cases') ? 'l' : undefined);
  if (align) return { columnalign: alignmentValues[align] };
  if (node.colSpec) {
    if (/[^lcr]/.test(node.colSpec)) context.loseStyle();
    const alignment = [...node.colSpec].filter(char => Object.hasOwn(alignmentValues, char))
      .map(char => alignmentValues[char]);
    if (alignment.length === node.columns) return { columnalign: alignment.join(' ') };
  }
  return undefined;
}

export function matrix(node: FormulaMatrixNode, context: PresentationContext): MathMLTree {
  const { cells, columns } = node;
  if (!Number.isSafeInteger(columns) || columns <= 0 || !cells.length || cells.length % columns) {
    throw new PresentationError('INVALID_INPUT');
  }
  if (node.hlines || node.arraystretch !== undefined || node.env === 'smallmatrix') context.loseStyle();
  const rows: MathMLTree[][] = [];
  for (let index = 0; index < cells.length; index += columns) {
    rows.push(cells.slice(index, index + columns).map(cell => context.row(cell, { display: false })));
  }
  const body = table(rows, matrixAlignment(node, context));
  const delimiters = Object.hasOwn(matrixFences, node.env) ? matrixFences[node.env] : undefined;
  if (!delimiters) return body;
  const [open, close] = delimiters;
  return element('mrow', [
    ...(open ? [fence(open, 'prefix', true)] : []), body, ...(close ? [fence(close, 'postfix', true)] : []),
  ]);
}

export function multiline(node: FormulaMultilineNode, context: PresentationContext): MathMLTree {
  if (!node.rows.length || node.rows.some(row => row.length === 0)) throw new PresentationError('INVALID_INPUT');
  if (node.arraystretch !== undefined || node.rowGaps?.some(gap => gap !== null)) context.loseStyle();
  const aligned = node.env.startsWith('align') || node.env === 'split';
  const maxColumns = Math.max(...node.rows.map(row => row.length));
  const attrs = aligned
    ? { columnalign: Array.from({ length: maxColumns }, (_, column) => column % 2 === 0 ? 'right' : 'left').join(' ') }
    : undefined;
  return table(node.rows.map(row => row.map(cell => context.row(cell))), attrs);
}

export function substack(rows: FormulaRow[], context: PresentationContext): MathMLTree {
  if (!rows.length) throw new PresentationError('INVALID_INPUT');
  return table(rows.map(row => [context.row(row, { display: false })]), { columnalign: 'center' });
}
