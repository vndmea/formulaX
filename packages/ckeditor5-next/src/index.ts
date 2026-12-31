/**
 * Public entry of @formulaxjs/ckeditor5-next (EDITOR-007 host adapter).
 *
 * The export surface is pinned (coordinator 2026-12-09): the demo page and CI
 * depend on exactly these names, mirroring the old @formulaxjs/ckeditor5
 * conventions (FormulaX/FormulaXCommand/... -> next equivalents).
 */
export { openFormulaHostModal, openFormulaHostNumberedModal } from './modal';
export type {
  FormulaHostModalInput, FormulaHostNumberedModalInput, FormulaHostNumberedModalResult,
  FormulaHostNumberingOptions, FormulaHostWrapOptions, FormulaNextExecuteOptions, FormulaNextReferenceExecuteOptions,
} from './types';
export { DEFAULT_BLOCK_MODEL_NAME, DEFAULT_REFERENCE_BUTTON_NAME } from './names';
export {
  FormulaNext,
  FormulaNextCommand,
  resolveOptions,
  DEFAULT_MODEL_NAME,
  DEFAULT_BUTTON_NAME,
} from './plugin';
export { FormulaNext as default } from './plugin';
export type { FormulaNextCKEditor5Options, FormulaNextPayload } from './types';
