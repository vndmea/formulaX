import type {
  FormulaHostModalEditorOptions, FormulaHostOptions,
} from '@formulaxjs/formula-editor/host';

export type {
  FormulaHostNumberingOptions, FormulaXExecuteOptions, FormulaXReferenceExecuteOptions,
} from '@formulaxjs/formula-editor/host';

/** Options read from the CKEditor 5 `formulaX` configuration key. */
export interface FormulaXCKEditor5Options extends FormulaHostOptions {
  readonly buttonName?: string;
  readonly toolbarText?: string;
  readonly tooltip?: string;
  readonly buttonIcon?: string;
}

export interface ResolvedFormulaXCKEditor5Options extends Required<FormulaXCKEditor5Options> {
  editor: FormulaHostModalEditorOptions;
}
