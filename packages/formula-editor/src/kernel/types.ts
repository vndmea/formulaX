export type FormulaNodeId = string;

export interface FormulaDoc {
  type: 'doc';
  id: FormulaNodeId;
  root: FormulaRow;
}

export interface FormulaRow {
  type: 'row';
  id: FormulaNodeId;
  children: FormulaNode[];
}

export interface FormulaSymbolNode {
  type: 'symbol';
  id: FormulaNodeId;
  value: string;
}

export interface FormulaFractionNode {
  type: 'frac';
  id: FormulaNodeId;
  numerator: FormulaRow;
  denominator: FormulaRow;
}

export type FormulaNode = FormulaSymbolNode | FormulaFractionNode;

export type FormulaRowRole = 'root' | 'numerator' | 'denominator';

export interface FormulaCaretSelection {
  rowId: FormulaNodeId;
  offset: number;
}

export type FormulaDiagnosticType =
  | 'unclosed-group'
  | 'unexpected-close'
  | 'unsupported-command'
  | 'invalid-character';

export interface FormulaDiagnostic {
  type: FormulaDiagnosticType;
  position: number;
  message: string;
}

export type FormulaLoadResult =
  | { ok: true }
  | { ok: false; diagnostics: FormulaDiagnostic[] };

export type FormulaSaveResult =
  | { ok: true; latex: string }
  | { ok: false; reason: 'empty' }
  | { ok: false; reason: 'incomplete'; target: FormulaCaretSelection };

export type FormulaHistoryReason = 'insert' | 'structure' | 'delete';

export interface FormulaHistorySnapshot {
  doc: FormulaDoc;
  selection: FormulaCaretSelection;
}

export interface FormulaHistoryEntry {
  before: FormulaHistorySnapshot;
  after: FormulaHistorySnapshot;
  reason: FormulaHistoryReason;
  timestamp: number;
}

export interface FormulaCommandResult {
  doc: FormulaDoc;
  selection: FormulaCaretSelection;
  changed: boolean;
}
