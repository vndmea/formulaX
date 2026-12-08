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

export interface FormulaRadicalNode {
  type: 'radical';
  id: FormulaNodeId;
  index?: FormulaRow;
  body: FormulaRow;
}

export type FormulaScriptRole = 'sub' | 'sup';
export type FormulaDelimiter = '(' | '[';

export interface FormulaScriptsNode {
  type: 'scripts';
  id: FormulaNodeId;
  base: FormulaRow;
  sub?: FormulaRow;
  sup?: FormulaRow;
}

export interface FormulaDelimitersNode {
  type: 'delimiters';
  id: FormulaNodeId;
  open: FormulaDelimiter;
  stretchy: boolean;
  body: FormulaRow;
}

export interface FormulaGroupNode {
  type: 'group';
  id: FormulaNodeId;
  body: FormulaRow;
}

export type FormulaNode =
  | FormulaSymbolNode
  | FormulaFractionNode
  | FormulaRadicalNode
  | FormulaScriptsNode
  | FormulaDelimitersNode
  | FormulaGroupNode;

export type FormulaRowRole = 'root' | 'numerator' | 'denominator' | 'base' | FormulaScriptRole | 'body' | 'index';

export type FormulaStructure =
  | { type: 'frac' }
  | { type: 'radical'; indexed?: boolean }
  | { type: 'scripts'; role: FormulaScriptRole }
  | { type: 'delimiters'; open: FormulaDelimiter; stretchy?: boolean };

export interface FormulaCaretSelection {
  rowId: FormulaNodeId;
  offset: number;
}

export interface FormulaSelection extends FormulaCaretSelection {
  anchor?: FormulaCaretSelection;
}

export type FormulaDiagnosticType =
  | 'unclosed-group'
  | 'unexpected-close'
  | 'unsupported-command'
  | 'invalid-character'
  | 'missing-base'
  | 'duplicate-script';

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
  selection: FormulaSelection;
}

export interface FormulaHistoryEntry {
  before: FormulaHistorySnapshot;
  after: FormulaHistorySnapshot;
  reason: FormulaHistoryReason;
  timestamp: number;
}

export interface FormulaCommandResult {
  doc: FormulaDoc;
  selection: FormulaSelection;
  changed: boolean;
}
