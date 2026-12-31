import type { HostCodecOptions } from './codec';
import type { GenerateId } from './ids';
import type { BrowserFontOptions } from '../browser';
import type { FormulaMetrics, FormulaNumberingPlacement, FormulaSoftWrap } from '../layout';
import type { FormulaDisplay } from '../numbering/core';
import type { NumberingCoordinatorOptions, RefFormatter } from '../numbering';
import type { ToolbarOptions } from '../toolbar';

export type HostMetrics = FormulaMetrics;

export interface HostNumberingOptions extends NumberingCoordinatorOptions {
  readonly defaultDisplay?: FormulaDisplay;
  readonly referenceButtonName?: string;
  readonly formatRef?: RefFormatter;
}

export interface HostWrapOptions {
  readonly block?: FormulaSoftWrap;
  readonly inline?: FormulaSoftWrap;
}

export interface HostModalEditorOptions {
  readonly metrics?: HostMetrics;
  readonly font?: BrowserFontOptions;
  readonly wrap?: FormulaSoftWrap;
  readonly toolbar?: false | ToolbarOptions;
}

export interface HostModalChromeOptions {
  readonly locale?: 'zh_CN' | 'en';
  readonly title?: string;
  readonly confirmText?: string;
  readonly cancelText?: string;
  readonly closeOnBackdrop?: boolean;
}

export interface HostOptions {
  readonly generateId?: GenerateId;
  readonly codec?: HostCodecOptions;
  readonly numbering?: false | HostNumberingOptions;
  readonly wrap?: HostWrapOptions;
  readonly widgetFontSize?: number;
  readonly editor?: HostModalEditorOptions;
  readonly modal?: HostModalChromeOptions;
}

export interface LatexPayload {
  readonly latex: string;
}

export interface EditCommandOptions {
  readonly display?: FormulaDisplay;
}

export interface RefCommandOptions {
  readonly targetId?: string;
}

export interface HostModalInput {
  readonly document?: Document;
  readonly initialLatex?: string;
  readonly trigger?: HTMLElement;
  readonly editor?: HostModalEditorOptions;
  readonly modal?: HostModalChromeOptions;
  /** Existing objects with empty source may still be deleted on confirm. */
  readonly allowEmpty?: boolean;
}

export type ModalNumberingPreview = (latex: string, numbered: boolean) => FormulaNumberingPlacement;

export interface HostNumberedModalInput extends HostModalInput {
  readonly display: FormulaDisplay;
  readonly initialNumbered?: boolean;
  readonly numberedLabel?: string;
  readonly previewNumbering?: ModalNumberingPreview;
}

export interface HostNumberedModalResult extends LatexPayload {
  readonly numbered: boolean;
}

export interface RefChoice extends LatexPayload {
  readonly id: string;
  readonly label: string;
}

export interface RefPickerInput {
  readonly document: Document;
  readonly trigger?: HTMLElement;
  readonly options?: HostOptions;
  readonly choices: () => readonly RefChoice[];
  readonly subscribe: (refresh: () => void) => () => void;
  readonly canChoose: (id: string) => boolean;
}

export interface HostDialogs {
  edit(input: HostModalInput): Promise<string | null>;
  editNumbered(input: HostNumberedModalInput): Promise<HostNumberedModalResult | null>;
  chooseReference(input: RefPickerInput): Promise<string | null>;
  destroy(): void;
}
