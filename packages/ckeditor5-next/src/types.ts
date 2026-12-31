import type { BrowserFontOptions } from '@formulaxjs/formula-editor/browser';
import type { FormulaNumberingPlacement, FormulaSoftWrap } from '@formulaxjs/formula-editor/layout';
import type { FormulaDisplay } from '@formulaxjs/formula-editor/numbering/core';
import type { FormulaNumberingCoordinatorOptions, FormulaRefOptions } from '@formulaxjs/formula-editor/numbering';
import type { ToolbarOptions } from '@formulaxjs/formula-editor/toolbar';

/**
 * CKEditor 5 host adapter types for the FormulaX next editor kernel.
 *
 * The adapter follows EDITOR-007: the host owns the modal, confirmation and
 * cancellation flows, focus restoration and persistence; the kernel owns
 * editing, serialization and readonly rendering. LaTeX is the only persisted
 * value (ADR-0002).
 */

/**
 * Text measurement contract used by the kernel layout.
 *
 * Structurally identical to the kernel-internal FormulaMetrics interface
 * (measureText(text, style) -> {width, height}); declared here because the
 * frozen @formulaxjs/formula-editor entries do not re-export that type name.
 */
export interface FormulaHostMetrics {
  measureText(
    text: string,
    style: { fontSize: number; fontFamily?: string; fontStyle?: 'italic' | 'normal' },
  ): { width: number; height: number };
}

/**
 * Modal editor pass-through options (EDITOR-007 adapter contract).
 *
 * There is no maxWidth option: createFormulaEditor derives the wrap width
 * from the container element's clientWidth, so the modal controls wrapping
 * through its own container sizing (EDITOR-007, 2026-12-09 correction).
 */
export interface FormulaHostModalEditorOptions {
  /** Injected text metrics; defaults to a canvas-based measurer in browser contexts. */
  metrics?: FormulaHostMetrics;
  /** Optional font configuration shared by the editing modal and inline widgets. */
  font?: BrowserFontOptions;
  /** Optional soft-wrap policy for the modal editor surface. */
  wrap?: FormulaSoftWrap;
  /** Formula editing toolbar. Defaults to the standard preset in the modal locale. */
  toolbar?: false | ToolbarOptions;
}

/** Host modal chrome options (EDITOR-007 adapter contract). */
export interface FormulaHostModalChromeOptions {
  /** Default: 「公式编辑器」 (zh_CN) / "Formula Editor" (en). */
  title?: string;
  /** Default: 「确认」 / "Confirm". */
  confirmText?: string;
  /** Default: 「取消」 / "Cancel". */
  cancelText?: string;
  /** Close when the dialog backdrop is clicked. Default: true. */
  closeOnBackdrop?: boolean;
  /** Builtin copy language. Default: 'zh_CN'. */
  locale?: 'zh_CN' | 'en';
}

/** Input of openFormulaHostModal (EDITOR-007 adapter contract). */
export interface FormulaHostModalInput {
  /** Current host value when re-editing; empty starts a fresh formula. */
  initialLatex?: string;
  /** Focus return target; defaults to document.activeElement at open time. */
  trigger?: HTMLElement;
  /** Editor pass-through options (the modal controls width). */
  editor?: FormulaHostModalEditorOptions;
  /** Modal chrome options. */
  modal?: FormulaHostModalChromeOptions;
}

export interface FormulaHostNumberedModalInput extends FormulaHostModalInput {
  readonly display: FormulaDisplay;
  readonly initialNumbered?: boolean;
  readonly numberedLabel?: string;
}

export interface FormulaHostNumberedModalResult extends FormulaNextPayload {
  readonly numbered: boolean;
}

export interface FormulaNextExecuteOptions {
  readonly display?: FormulaDisplay;
}

export interface FormulaNextReferenceExecuteOptions {
  readonly targetId?: string;
}

export type FormulaHostNumberingOptions = FormulaNumberingCoordinatorOptions & FormulaRefOptions & {
  readonly referenceButtonName?: string;
  readonly defaultDisplay?: FormulaDisplay;
};

export interface FormulaHostWrapOptions {
  readonly block?: FormulaSoftWrap;
  readonly inline?: FormulaSoftWrap;
}

/** Package-internal preview policy derived from the current document snapshot. */
export type FormulaModalNumberingPreview = (latex: string, numbered: boolean) => FormulaNumberingPlacement;

/**
 * The only value the adapter persists (ADR-0002): a LaTeX string.
 *
 * Mirrors the old package's FormulaXPayload, minus the retired output/image
 * forms; kept as the public type for hosts that store formulas as objects.
 */
export interface FormulaNextPayload {
  latex: string;
}

/** CKEditor 5 plugin configuration accepted via editor.config.get('formulaNext'). */
export interface FormulaNextCKEditor5Options {
  /** Toolbar button name (also the command name). Default: 'formulaNext'. */
  buttonName?: string;
  /** Toolbar label. Default: '公式' (zh_CN) / 'Formula' (en) — resolved from locale. */
  toolbarText?: string;
  /** Button tooltip. */
  tooltip?: string;
  /** Inline SVG icon markup for the toolbar button. */
  buttonIcon?: string;
  /** Set false to disable numbering controls and keep references as static text. */
  numbering?: false | FormulaHostNumberingOptions;
  /** Override soft wrap by formula display mode. */
  wrap?: FormulaHostWrapOptions;
  /** Widget readonly render font size in CSS pixels. Default: 20. */
  widgetFontSize?: number;
  /** Editor pass-through options for the modal. */
  editor?: FormulaHostModalEditorOptions;
  /** Modal chrome options. */
  modal?: FormulaHostModalChromeOptions;
}

/** Resolved plugin options (internal; modal texts keep their modal-layer defaults). */
export interface RequiredFormulaNextConfig {
  buttonName: string;
  toolbarText: string;
  tooltip: string;
  buttonIcon: string;
  numbering: false | FormulaHostNumberingOptions;
  wrap: FormulaHostWrapOptions;
  widgetFontSize: number;
  editor: FormulaHostModalEditorOptions;
  modal: FormulaHostModalChromeOptions;
}
