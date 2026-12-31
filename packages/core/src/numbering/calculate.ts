import type { FormulaDoc } from '../kernel/types';
import type {
  FormulaDisplay,
  FormulaNumberContext,
  FormulaNumberingEntry,
  FormulaNumberingError,
  FormulaNumberingInput,
  FormulaNumberingLabel,
  FormulaNumberingOptions,
  FormulaNumberingSnapshot,
  FormulaNumberingSource,
  FormulaNumberingSourceRow,
} from './types';
import { inspectFormulaNumbering } from './source';
import type { NumberingSourceResult } from './parse-source';

const DEFAULT_NUMBER_FORMAT = '({n})';
const FORMULA_ID = /^[A-Za-z][A-Za-z0-9_-]{0,127}$/u;
export const EMPTY_LABELS: readonly FormulaNumberingLabel[] = Object.freeze([]);

export function isValidFormulaId(id: string): boolean {
  return typeof id === 'string' && FORMULA_ID.test(id);
}

export function reportNumberingError(
  onError: FormulaNumberingOptions['onError'],
  issue: FormulaNumberingError,
): void {
  try {
    onError?.(Object.freeze(issue));
  } catch {
    // Reporting an error must never interrupt the numbering or notification batch.
  }
}

export function formatNumber(
  number: number,
  context: FormulaNumberContext,
  options: FormulaNumberingOptions,
): string {
  let format = options.formatNumber ?? DEFAULT_NUMBER_FORMAT;
  try {
    if (typeof format === 'function') format = format(number, Object.freeze(context));
    if (typeof format === 'string' && format.trim()) return format.replaceAll('{n}', String(number));
  } catch {
    // Malformed or throwing formatters use the default below.
  }
  reportNumberingError(options.onError, { code: 'number-format', id: context.id });
  return '(' + number + ')';
}

function selectedRows(source: FormulaNumberingSource, mode: FormulaNumberContext['mode']): readonly FormulaNumberingSourceRow[] {
  if (source.suppressedByHost) return [];
  const available = source.rows.filter((row) => row.hasBody && (row.tag || (!source.starred && !row.suppressed)));
  if (mode === 'rows' && source.rowEligible) return available;
  const single = available.find((row) => row.tag) ?? available.at(-1);
  return single ? [single] : [];
}

export function computeFormulaNumberingFromDoc(
  doc: FormulaDoc,
  display: FormulaDisplay,
): readonly FormulaNumberingLabel[] {
  const result = computeWithNumberingSources(
    [{ id: 'formula', display, latex: '', numbered: true }],
    {},
    () => ({ ok: true, source: inspectFormulaNumbering(doc) }),
  );
  return result.entries[0]?.labels ?? EMPTY_LABELS;
}

type FormatAutomaticLabel = (number: number, context: FormulaNumberContext) => string;

export function computeWithNumberingSources(
  items: readonly FormulaNumberingInput[],
  options: FormulaNumberingOptions,
  sourceFor: (latex: string) => NumberingSourceResult,
  formatAutomaticLabel: FormatAutomaticLabel = (number, context) => formatNumber(number, context, options),
): FormulaNumberingSnapshot {
  let nextNumber: number | null = options.startNumber ?? 1;
  if (!Number.isSafeInteger(nextNumber) || nextNumber < 1) {
    reportNumberingError(options.onError, { code: 'invalid-start' });
    nextNumber = 1;
  }
  const mode = options.mode ?? 'formula';
  const identifierCounts = new Map<string, number>();
  for (const { id } of items) {
    if (!isValidFormulaId(id)) continue;
    identifierCounts.set(id, (identifierCounts.get(id) ?? 0) + 1);
  }
  const duplicateReports = new Set<string>();
  const entries: FormulaNumberingEntry[] = [];
  let overflowReported = false;
  for (const item of items) {
    const { id, display, latex } = item;
    if (!isValidFormulaId(id)) {
      reportNumberingError(options.onError, { code: 'invalid-id', id });
      continue;
    }
    if (identifierCounts.get(id) !== 1) {
      if (!duplicateReports.has(id)) {
        duplicateReports.add(id);
        reportNumberingError(options.onError, { code: 'duplicate-id', id });
      }
      continue;
    }
    const source = sourceFor(latex);
    const numbered = item.numbered ?? display === 'block';
    const labels: FormulaNumberingLabel[] = [];
    let consumed = 0;
    if (!source.ok) {
      reportNumberingError(options.onError, { code: 'invalid-latex', id, diagnostics: source.diagnostics });
    } else if (numbered) {
      for (const { rowIndex, tag } of selectedRows(source.source, mode)) {
        if (tag) {
          labels.push(Object.freeze({
            kind: 'tag',
            number: null,
            rowIndex,
            text: tag.starred ? tag.text : '(' + tag.text + ')',
            tagText: tag.text,
            starred: tag.starred,
          }));
        } else if (nextNumber !== null) {
          const number: number = nextNumber;
          nextNumber = number === Number.MAX_SAFE_INTEGER ? null : number + 1;
          consumed += 1;
          labels.push(Object.freeze({
            kind: 'auto',
            number,
            rowIndex,
            text: formatAutomaticLabel(number, { id, display, rowIndex, mode }),
          }));
        } else if (!overflowReported) {
          overflowReported = true;
          reportNumberingError(options.onError, { code: 'sequence-overflow', id });
        }
      }
    }
    entries.push(Object.freeze({
      id,
      display,
      numbered,
      consumed,
      labels: labels.length ? Object.freeze(labels) : EMPTY_LABELS,
      primary: labels[0] ?? null,
    }));
  }
  return Object.freeze({ entries: Object.freeze(entries), nextNumber });
}
