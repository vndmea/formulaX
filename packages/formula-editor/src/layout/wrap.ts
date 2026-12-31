import { getDelimiter } from '../kernel/delimiters';
import type { FormulaNode } from '../kernel/types';
import { isRowTransparent } from './break-controls';
import { leftMathClassOfNode, onlyMathAtom, rightMathClassOfNode } from './spacing';

const delimiters = new Map<string, string>([
  ['(', ')'], ['[', ']'], ['{', '}'], ['\u27e8', '\u27e9'], ['\u230a', '\u230b'], ['\u2308', '\u2309'],
  ['\u27e6', '\u27e7'], ['\u2983', '\u2984'], ['\u27ee', '\u27ef'], ['\u250c', '\u2510'], ['\u2514', '\u2518'],
  ['\u23b0', '\u23b1'], ['\u2223', '\u2223'], ['\u2225', '\u2225'],
]);
const symmetric = new Set(['\u2223', '\u2225']);

function delimiter(node: FormulaNode): string | undefined {
  const atom = node.type === 'scripts' ? onlyMathAtom(node.base) : node;
  if (atom?.type === 'delimiterSize') return getDelimiter(atom.delimiter)?.glyph;
  if (atom?.type !== 'symbol') return undefined;
  const key = atom.literal ?? (atom.command ? '\\' + atom.command : atom.value);
  return getDelimiter(key)?.glyph;
}

export function smartRowBoundaries(nodes: readonly FormulaNode[], demoted: ReadonlySet<number>) {
  const preferred = new Set<number>();
  const connected = new Map<number, number>();
  const stack: { index: number; close: string }[] = [];
  let previous = -1;
  for (const [index, node] of nodes.entries()) {
    if (node.type === 'spacing' || isRowTransparent(node)) continue;
    if (node.type === 'cr') {
      previous = -1;
      stack.length = 0;
      continue;
    }
    const glyph = delimiter(node);
    const top = stack.at(-1);
    if (glyph && top?.close === glyph && leftMathClassOfNode(node) !== 'open') {
      connected.set(top.index, index);
      stack.pop();
    } else if (glyph && delimiters.has(glyph)) {
      const close = delimiters.get(glyph)!;
      if (!symmetric.has(glyph) || leftMathClassOfNode(node) !== 'close') stack.push({ index, close });
    }
    if (previous >= 0) {
      const left = nodes[previous];
      const after = rightMathClassOfNode(left);
      const before = leftMathClassOfNode(node);
      // An operator owns its following operand and punctuation owns its preceding atom.
      if (after === 'bin' || after === 'rel' || before === 'punct') {
        connected.set(previous, Math.max(connected.get(previous) ?? previous, index));
      } else if (before === 'rel' || (before === 'bin' && !demoted.has(index)
        && (after === 'ord' || after === 'close' || after === 'inner')) || after === 'punct') {
        preferred.add(index);
      }
    }
    previous = index;
  }
  return { preferred, connected };
}

export function validLayoutWidth(width: number | undefined): number {
  return width !== undefined && Number.isFinite(width) && width > 0 ? width : Infinity;
}
