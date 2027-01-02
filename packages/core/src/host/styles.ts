const STYLE_ELEMENT_ID = 'fx-host-modal-styles';

/**
 * Injects the host modal styles once per document. Idempotent: a second call
 * is a no-op while the injected <style> node remains connected.
 */
export function ensureHostModalStyles(document: Document): void {
  const existing = document.getElementById(STYLE_ELEMENT_ID);
  if (existing && existing.isConnected) {
    return;
  }
  const style = document.createElement('style');
  style.id = STYLE_ELEMENT_ID;
  style.textContent = HOST_MODAL_CSS;
  document.head.appendChild(style);
}

const HOST_MODAL_CSS = `
dialog.fx-host-modal {
  border: 1px solid #d1d5db;
  border-radius: 10px;
  box-shadow: 0 20px 50px rgba(15, 23, 42, 0.25);
  padding: 0;
  box-sizing: border-box;
  width: min(640px, 92vw);
  max-width: 100%;
  max-height: 92dvh;
  background: #ffffff;
  color: #111827;
  font-family: system-ui, -apple-system, "Segoe UI", sans-serif;
}
dialog.fx-host-modal::backdrop {
  background: rgba(15, 23, 42, 0.4);
}
dialog.fx-host-modal:has(.fx-toolbar:not([hidden])) {
  width: min(1040px, 98vw);
}
.fx-host-modal__header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 12px 16px;
  border-bottom: 1px solid #e5e7eb;
}
.fx-host-modal__title {
  margin: 0;
  font-size: 15px;
  font-weight: 600;
}
.fx-host-modal__close {
  border: none;
  background: transparent;
  font-size: 18px;
  line-height: 1;
  padding: 4px 8px;
  border-radius: 6px;
  cursor: pointer;
  color: #374151;
}
.fx-host-modal__close:hover {
  background: #f3f4f6;
}
.fx-host-modal__body {
  padding: 12px 16px;
}
.fx-host-modal__body:has(.formula-editor__plugin:first-child > .fx-toolbar:not([hidden])) {
  padding-block-start: 0;
  padding-inline: 0;
}
.fx-host-modal__editor-host {
  display: block;
  min-height: 120px;
}
.fx-host-modal__error {
  min-height: 20px;
  margin: 8px 0 0;
  padding: 0 16px 0;
  font-size: 13px;
  color: #b91c1c;
}
.fx-host-modal__error:empty {
  display: none;
}
.fx-host-modal__footer {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
  padding: 12px 16px;
  border-top: 1px solid #e5e7eb;
}
.fx-host-modal__numbered {
  margin-inline-end: auto;
  align-self: center;
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font-size: 13px;
}
.fx-host-modal__button {
  font-size: 13px;
  line-height: 1.4;
  padding: 6px 16px;
  border: 1px solid #d1d5db;
  border-radius: 6px;
  background: #f9fafb;
  color: #111827;
  cursor: pointer;
}
.fx-host-modal__button:hover {
  background: #f3f4f6;
}
.fx-host-modal__button--primary {
  background: #1d4ed8;
  border-color: #1d4ed8;
  color: #ffffff;
}
.fx-host-modal__button--primary:hover {
  background: #1e40af;
}
[data-fx-display="block"][data-fx-type="formula"],
[data-fx-display="block"] > .fx-formula__content {
  display: block;
  min-inline-size: 0;
  max-inline-size: 100%;
}
.fx-reference__content[role="link"] {
  color: #1557a9;
  cursor: pointer;
  text-decoration: underline;
}
.fx-reference__content.fx-ref--broken { color: #9b3535; }
.fx-host-reference__list {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 8px;
}
.fx-host-reference__choice {
  display: flex;
  align-items: center;
  text-align: start;
  gap: 14px;
}
.fx-host-reference__preview {
  display: block;
  flex: 1;
  min-inline-size: 0;
}
.fx-host-reference button:focus-visible,
.fx-reference__content:focus-visible {
  outline: 2px solid #2563eb;
  outline-offset: 2px;
}
`;
