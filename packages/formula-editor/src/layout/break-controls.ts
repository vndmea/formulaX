import { isNumberingControl } from '../kernel/multiline-env';
import type { FormulaNode } from '../kernel/types';

export function isRowTransparent(node: FormulaNode): boolean {
  return node.type === 'declaration' || node.type === 'breakControl' || isNumberingControl(node);
}

export function rowBreakControls(nodes: readonly FormulaNode[]): {
  permitted: ReadonlySet<number>;
  connected: ReadonlyMap<number, number>;
} {
  const permitted = new Set<number>();
  const connected = new Map<number, number>();
  if (!nodes.some((node) => node.type === 'breakControl')) return { permitted, connected };
  let left = -1;
  let requested = false;
  let forbidden = false;
  let nonBreakingSpace = false;
  for (const [index, node] of nodes.entries()) {
    if (isNumberingControl(node)) continue;
    switch (node.type) {
      case 'breakControl':
        requested ||= node.command === 'allowbreak';
        forbidden ||= node.command === 'nobreak';
        continue;
      case 'spacing':
        nonBreakingSpace ||= node.command === 'nobreakspace';
        continue;
      case 'declaration':
        continue;
      case 'cr':
        left = -1;
        break;
      default:
        if (left >= 0) {
          if (forbidden) connected.set(left, index);
          else if (requested && !nonBreakingSpace) permitted.add(index);
        }
        left = index;
        break;
    }
    requested = false;
    forbidden = false;
    nonBreakingSpace = false;
  }
  return { permitted, connected };
}
