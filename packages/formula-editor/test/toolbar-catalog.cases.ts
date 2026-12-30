import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { serializeFormulaDoc, parseLatex } from '../src';
import { fullLayout, presetLayout, symbolTabs } from '../src/toolbar/catalog';
import type { ToolbarSection } from '../src/toolbar/types';

export type LedgerRow =
  | [status: 'shown' | 'structure', id: string, source: string]
  | [status: 'alias', id: string, source: string, reason: string]
  | [status: 'compatibility', id: string | null, reason: string]
  | [status: 'excluded', reason: string];

const ledgerPath = resolve(dirname(fileURLToPath(import.meta.url)), '../../../docs/refactor/dispatch/T10-katex-catalog-ledger.json');
const ledger = JSON.parse(readFileSync(ledgerPath, 'utf8')) as {
  baseline: string;
  keys: Record<string, LedgerRow>;
  variants: Record<string, [id: string, source: string][]>;
};
export const catalogRows = Object.entries(ledger.keys);
export const catalogVariants = Object.entries(ledger.variants);

export function canonicalLatex(source: string): string {
  const parsed = parseLatex(source);
  if (!parsed.ok) throw new Error(JSON.stringify({ source, diagnostics: parsed.diagnostics }));
  return serializeFormulaDoc(parsed.doc);
}

export function projectedIds(sections: readonly ToolbarSection[]): string[] {
  return sections.flatMap((section) => section.id === 'frequent' ? [] :
    (section.children ?? []).flatMap((node) => node.type === 'item' ? [node.id] :
      node.children.flatMap((child) => child.type === 'item' ? [child.id] : child.children.map(({ id }) => id))));
}

export interface CatalogCase {
  id: string;
  expected: string;
}

const newActions = new Map<string, string>();
const legacyIds = new Set(projectedIds(presetLayout('full', 'en')));
for (const [, row] of catalogRows) {
  if ((row[0] === 'shown' || row[0] === 'structure') && !legacyIds.has(row[1]) && !newActions.has(row[1])) {
    newActions.set(row[1], row[2]);
  }
}

for (const [, variants] of catalogVariants) {
  for (const [id, source] of variants) newActions.set(id, source);
}

const templates = fullLayout('en').find(({ id }) => id === 'templates');
export const catalogCaseGroups = [
  ...(templates?.id === 'templates' ? (templates.children ?? []).map((node) => ({
    id: node.id,
    kind: 'template' as const,
    actions: node.type === 'palette' ? projectedIds([{ id: 'templates', children: [node] }]) : [],
  })) : []),
  ...symbolTabs('en').map(({ id, ids }) => ({ id, kind: 'symbol' as const, actions: ids })),
].map((group) => ({
  ...group,
  cases: group.actions.flatMap((id): CatalogCase[] => {
    const source = newActions.get(id);
    return source ? [{ id, expected: canonicalLatex(source) }] : [];
  }),
})).filter(({ cases }) => cases.length > 0);
