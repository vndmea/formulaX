import { closeOwnedModal, openFormulaHostModalOwned, openFormulaHostNumberedModalOwned } from './modal';
import { selectFormulaReference } from './reference-picker';
import type { FormulaHostDialogs } from './types';

export * from './html';
export * from './ids';
export type * from './types';
export { openFormulaHostModal, openFormulaHostNumberedModal } from './modal';
export { referenceLabel } from './reference-picker';
export { resolveHostModalMessages, resolveToolbarLabel } from './messages';
export { ensureHostModalStyles } from './styles';

export function createFormulaHostDialogs(options: { reuse?: 'keep' } = {}): FormulaHostDialogs {
  const owner = {};
  let destroyed = false;

  function prepare(): void {
    if (options.reuse !== 'keep') closeOwnedModal(owner, false);
  }

  return {
    edit(input) {
      if (destroyed) return Promise.resolve(null);
      prepare();
      return openFormulaHostModalOwned(owner, input);
    },
    editNumbered(input) {
      if (destroyed) return Promise.resolve(null);
      prepare();
      return openFormulaHostNumberedModalOwned(owner, input, input.previewNumbering);
    },
    chooseReference(input) {
      if (destroyed) return Promise.resolve(null);
      prepare();
      return selectFormulaReference(owner, input);
    },
    destroy() {
      destroyed = true;
      closeOwnedModal(owner);
    },
  };
}
