import { closeOwnedModal, openHostModalOwned, openHostNumberedModalOwned } from './modal';
import { selectRef } from './ref-picker';
import type { HostDialogs } from './types';

export {
  decodeHtml, decodeRefHtml, encodeHtml, encodeRefHtml,
  htmlViewMatchers, isValidId,
} from './html';
export type { AttributeReader as HtmlReader, FormulaHtml as HostHtml, HostRecord } from './html';
export { createHostCodec } from './codec';
export type { FormulaData, HostCodec, HostCodecOptions, HostEnvelope, HostMeta } from './codec';
export * from './ids';
export type * from './types';
export { openHostModal, openHostNumberedModal } from './modal';
export { refLabel } from './ref-picker';
export { resolveHostModalMessages, resolveToolbarLabel } from './messages';
export { ensureHostModalStyles } from './styles';

export function createHostDialogs(options: { reuse?: 'keep' } = {}): HostDialogs {
  const owner = {};
  let destroyed = false;

  function prepare(): void {
    if (options.reuse !== 'keep') closeOwnedModal(owner, false);
  }

  return {
    edit(input) {
      if (destroyed) return Promise.resolve(null);
      prepare();
      return openHostModalOwned(owner, input);
    },
    editNumbered(input) {
      if (destroyed) return Promise.resolve(null);
      prepare();
      return openHostNumberedModalOwned(owner, input, input.previewNumbering);
    },
    chooseReference(input) {
      if (destroyed) return Promise.resolve(null);
      prepare();
      return selectRef(owner, input);
    },
    destroy() {
      destroyed = true;
      closeOwnedModal(owner);
    },
  };
}
