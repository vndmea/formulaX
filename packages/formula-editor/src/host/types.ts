import type { BrowserFontOptions } from '../browser';
import type { FormulaMetrics, FormulaNumberingPlacement, FormulaSoftWrap } from '../layout';
import type { FormulaDisplay } from '../numbering/core';
import type { FormulaNumberingCoordinatorOptions, FormulaRefFormatter } from '../numbering';
import type { ToolbarOptions } from '../toolbar';

export type FormulaHostMetrics = FormulaMetrics;

export interface FormulaHostNumberingOptions extends FormulaNumberingCoordinatorOptions {
  readonly defaultDisplay?: FormulaDisplay;
  readonly referenceButtonName?: string;
  readonly formatRef?: FormulaRefFormatter;
}

export interface FormulaHostWrapOptions {
  readonly block?: FormulaSoftWrap;
  readonly inline?: FormulaSoftWrap;
}

export interface FormulaHostModalEditorOptions {
  readonly metrics?: FormulaHostMetrics;
  readonly font?: BrowserFontOptions;
  readonly wrap?: FormulaSoftWrap;
  readonly toolbar?: false | ToolbarOptions;
}

export interface FormulaHostModalChromeOptions {
  readonly locale?: 'zh_CN' | 'en';
  readonly title?: string;
  readonly confirmText?: string;
  readonly cancelText?: string;
  readonly closeOnBackdrop?: boolean;
}

export interface FormulaHostOptions {
  readonly numbering?: false | FormulaHostNumberingOptions;
  readonly wrap?: FormulaHostWrapOptions;
  readonly widgetFontSize?: number;
  readonly editor?: FormulaHostModalEditorOptions;
  readonly modal?: FormulaHostModalChromeOptions;
}

export interface FormulaXPayload {
  readonly latex: string;
}

export interface FormulaXExecuteOptions {
  readonly display?: FormulaDisplay;
}

export interface FormulaXReferenceExecuteOptions {
  readonly targetId?: string;
}

export interface FormulaHostModalInput {
  readonly document?: Document;
  readonly initialLatex?: string;
  readonly trigger?: HTMLElement;
  readonly editor?: FormulaHostModalEditorOptions;
  readonly modal?: FormulaHostModalChromeOptions;
  /** Existing objects with empty source may still be deleted on confirm. */
  readonly allowEmpty?: boolean;
}

export type FormulaModalNumberingPreview = (latex: string, numbered: boolean) => FormulaNumberingPlacement;

export interface FormulaHostNumberedModalInput extends FormulaHostModalInput {
  readonly display: FormulaDisplay;
  readonly initialNumbered?: boolean;
  readonly numberedLabel?: string;
  readonly previewNumbering?: FormulaModalNumberingPreview;
}

export interface FormulaHostNumberedModalResult extends FormulaXPayload {
  readonly numbered: boolean;
}

export interface FormulaReferenceChoice extends FormulaXPayload {
  readonly id: string;
  readonly label: string;
}

export interface FormulaReferencePickerInput {
  readonly document: Document;
  readonly trigger?: HTMLElement;
  readonly options?: FormulaHostOptions;
  readonly choices: () => readonly FormulaReferenceChoice[];
  readonly subscribe: (refresh: () => void) => () => void;
  readonly canChoose: (id: string) => boolean;
}

export interface FormulaHostDialogs {
  edit(input: FormulaHostModalInput): Promise<string | null>;
  editNumbered(input: FormulaHostNumberedModalInput): Promise<FormulaHostNumberedModalResult | null>;
  chooseReference(input: FormulaReferencePickerInput): Promise<string | null>;
  destroy(): void;
}
