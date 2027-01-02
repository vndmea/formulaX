import type { FormulaDiagnostic, FormulaLoadResult, FormulaSaveResult, FormulaSelection, FormulaStructure } from '../kernel/types';
import type { FormulaLayoutWrapOptions, FormulaMetrics, FormulaNumberingPlacement } from '../layout/types';
import type { BrowserFontOptions } from '../metrics/font-controller';

export interface FormulaEditorPluginCommands {
  insertFraction(): boolean;
  insertStructure(structure: FormulaStructure): boolean;
  focus(): void;
}

export interface FormulaEditorPluginAction {
  id: string;
  label: string;
  run: (commands: FormulaEditorPluginCommands) => void;
}

export interface FormulaEditorPlugin {
  id: string;
  actions: FormulaEditorPluginAction[];
}

export type FormulaEditorPluginSlot = 'top' | 'bottom' | HTMLElement;
export type FormulaEditorMode = 'math' | 'text' | 'colorBox' | 'operatorName' | 'formulaTag';

export interface FormulaEditorPluginState {
  readonly canUndo: boolean;
  readonly canRedo: boolean;
  readonly mode: FormulaEditorMode;
  readonly selection: 'caret' | 'range';
  readonly hasSingleMathRange: boolean;
  readonly composing: boolean;
}

export type FormulaEditorInsertResult =
  | { ok: true; changed: boolean }
  | { ok: false; reason: 'invalid'; diagnostics: readonly FormulaDiagnostic[] }
  | { ok: false; reason: 'composing' | 'disposed' };

export interface FormulaEditorMountedCommands {
  insertStructure(structure: FormulaStructure): boolean;
  /** Insert parsed LaTeX, optionally placing the caret at the end of its first editable slot. */
  insertLatex(source: string, options?: { focusFirstSlot?: boolean }): FormulaEditorInsertResult;
  undo(): boolean;
  redo(): boolean;
  focus(): void;
  getSelectedMathLatex(): string | null;
}

export interface FormulaEditorPluginReadContext {
  getLatex(): string;
  readonly font?: BrowserFontOptions;
  readonly metrics?: FormulaMetrics;
}

export interface FormulaEditorPluginContext {
  readonly editor?: FormulaEditorPluginReadContext;
  readonly container: HTMLElement;
  readonly signal: AbortSignal;
  readonly commands: FormulaEditorMountedCommands;
  getState(): FormulaEditorPluginState;
  subscribe(listener: (state: FormulaEditorPluginState) => void): () => void;
}

export interface FormulaEditorMountPlugin {
  id: string;
  slot?: FormulaEditorPluginSlot;
  mount(ctx: FormulaEditorPluginContext): () => void;
}

export interface FormulaEditorToolbarLayout {
  visible?: boolean;
  position?: 'top' | 'bottom';
}

export interface FormulaEditorLayoutOptions extends FormulaNumberingPlacement, FormulaLayoutWrapOptions {
  displayMode?: boolean;
  toolbar?: FormulaEditorToolbarLayout;
  className?: string;
}

export interface FormulaEditorOptions {
  el: HTMLElement;
  /** Expose a parallel MathML accessibility tree. Defaults to false. */
  mathml?: boolean;
  /** Add Presentation MathML to a mathematical selection's copy and cut events. */
  clipboardMathML?: boolean;
  layout?: FormulaEditorLayoutOptions;
  plugins?: (FormulaEditorPlugin | FormulaEditorMountPlugin)[];
  metrics?: FormulaMetrics;
  font?: BrowserFontOptions;
}

export type FontEditorOptions = FormulaEditorOptions;

export interface FormulaEditorHandle extends FormulaEditorPluginCommands {
  loadLatex(source: string): FormulaLoadResult;
  save(): FormulaSaveResult;
  destroy(): void;
  getLatex(): string;
  getSelection(): FormulaSelection | null;
  canUndo(): boolean;
  canRedo(): boolean;
}

export interface FormulaEditorNumberingHandle extends FormulaEditorHandle {
  setNumberingView(options: FormulaNumberingPlacement): void;
}
