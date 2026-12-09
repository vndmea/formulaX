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

/** View attribute flagging formula widgets for upcast/downcast matching. */
export const FORMULA_NEXT_WIDGET_FLAG_ATTRIBUTE = 'data-formula-next';
