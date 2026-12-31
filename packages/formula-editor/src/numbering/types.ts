import type { FormulaDiagnostic } from '../kernel/types';

export type FormulaDisplay = 'inline' | 'block';
export type FormulaNumberMode = 'formula' | 'rows';
export type FormulaNumberFormatter = string | ((n: number, ctx?: FormulaNumberContext) => string);
export type FormulaLeader = 'none' | 'dots' | 'dashed' | {
  readonly char?: string;
  readonly gap?: number;
  readonly color?: string;
};

export interface FormulaNumberContext {
  readonly id: string;
  readonly display: FormulaDisplay;
  readonly rowIndex: number;
  readonly mode: FormulaNumberMode;
}

export interface FormulaNumberingError {
  readonly code: 'invalid-start' | 'sequence-overflow' | 'invalid-id' | 'duplicate-id'
    | 'invalid-latex' | 'number-format' | 'ref-format' | 'callback';
  readonly id?: string;
  readonly diagnostics?: readonly FormulaDiagnostic[];
}

export interface FormulaNumberingOptions {
  readonly startNumber?: number;
  readonly mode?: FormulaNumberMode;
  readonly formatNumber?: FormulaNumberFormatter;
  readonly leader?: FormulaLeader;
  readonly onError?: (issue: FormulaNumberingError) => void;
}

export interface FormulaNumberingInput {
  readonly id: string;
  readonly latex: string;
  readonly display: FormulaDisplay;
  readonly numbered?: boolean;
}

export interface FormulaNumberingLabelBase {
  readonly rowIndex: number;
  readonly text: string;
}

export type FormulaNumberingLabel =
  | (FormulaNumberingLabelBase & { readonly kind: 'auto'; readonly number: number })
  | (FormulaNumberingLabelBase & {
    readonly kind: 'tag';
    readonly number: null;
    readonly tagText: string;
    readonly starred: boolean;
  });

export interface FormulaNumberingEntry {
  readonly id: string;
  readonly display: FormulaDisplay;
  readonly numbered: boolean;
  readonly consumed: number;
  readonly labels: readonly FormulaNumberingLabel[];
  readonly primary: FormulaNumberingLabel | null;
}

export interface FormulaNumberingSnapshot {
  readonly entries: readonly FormulaNumberingEntry[];
  readonly nextNumber: number | null;
}

export interface FormulaNumberingSourceRow {
  readonly rowIndex: number;
  readonly hasBody: boolean;
  readonly suppressed: boolean;
  readonly tag?: { readonly text: string; readonly starred: boolean };
}

export interface FormulaNumberingSource {
  readonly suppressedByHost: boolean;
  readonly rowEligible: boolean;
  readonly starred: boolean;
  readonly rows: readonly FormulaNumberingSourceRow[];
}
