/**
 * Default element and button names for the FormulaNext CKEditor 5 adapter.
 *
 * DEFAULT_MODEL_NAME is the CKEditor 5 schema element name whose `latex`
 * attribute stores the formula. DEFAULT_BUTTON_NAME doubles as the toolbar
 * button name and the command name (EDITOR-007, old-package convention).
 */
export const DEFAULT_BUTTON_NAME = 'formulaNext';

/** Model element name registered on the CKEditor 5 schema. */
export const DEFAULT_MODEL_NAME = 'formulaNext';
export const DEFAULT_BLOCK_MODEL_NAME = 'formulaNextBlock';
export const DEFAULT_REFERENCE_MODEL_NAME = 'formulaNextReference';
export const DEFAULT_REFERENCE_BUTTON_NAME = 'formulaNextReference';

/** View attribute flagging formula widgets for upcast/downcast matching. */
export const FORMULA_NEXT_WIDGET_FLAG_ATTRIBUTE = 'data-formula-next';
export const FORMULA_DISPLAY_ATTRIBUTE = 'data-fx-display';
export const FORMULA_ID_ATTRIBUTE = 'data-fx-id';
export const FORMULA_NUMBERED_ATTRIBUTE = 'data-fx-numbered';
export const FORMULA_REFERENCE_TYPE_ATTRIBUTE = 'data-fx-type';
export const FORMULA_REFERENCE_TARGET_ATTRIBUTE = 'data-fx-target';
