import type {
  HostModalEditorOptions, HostOptions,
} from '@formulaxjs/formula-editor/host';

export type {
  HostNumberingOptions, EditCommandOptions, RefCommandOptions,
} from '@formulaxjs/formula-editor/host';

/** Options read from the CKEditor 5 `formulaX` configuration key. */
export interface CKEditorOptions extends HostOptions {
  readonly buttonName?: string;
  readonly toolbarText?: string;
  readonly tooltip?: string;
  readonly buttonIcon?: string;
}

export interface ResolvedCKEditorOptions extends Required<Omit<CKEditorOptions, 'codec' | 'generateId'>>,
  Pick<CKEditorOptions, 'codec' | 'generateId'> {
  editor: HostModalEditorOptions;
}
