export const presetPanelStyle = `
.fx-toolbar .fx-preset {
  display: grid;
  gap: 6px;
  inline-size: min(410px, 100%);
  min-inline-size: 0;
}
.fx-toolbar .fx-preset__status,
.fx-toolbar .fx-preset__error,
.fx-toolbar .fx-preset__editor p {
  margin: 0;
  overflow-wrap: anywhere;
}
.fx-toolbar .fx-preset__status:empty,
.fx-toolbar .fx-preset__error:empty,
.fx-toolbar .fx-preset__editor:empty {
  display: none;
}
.fx-toolbar .fx-preset__error { color: var(--fx-toolbar-error, #981d16); }
.fx-toolbar .fx-preset__list {
  display: grid;
  gap: 4px;
  padding: 0;
  margin: 0;
  list-style: none;
}
.fx-toolbar .fx-preset__row {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  gap: 4px;
  align-items: center;
}
.fx-toolbar .fx-preset__button {
  font: inherit;
  color: inherit;
  cursor: pointer;
  padding: 4px 6px;
  border: 1px solid var(--fx-toolbar-border, #ccc);
  border-radius: 3px;
  background: var(--fx-toolbar-button, #fff);
  overflow-wrap: anywhere;
}
.fx-toolbar .fx-preset__row-actions {
  display: grid;
  gap: 4px;
}
.fx-toolbar .fx-preset__icon-button {
  display: grid;
  place-items: center;
  inline-size: 28px;
  block-size: 28px;
  padding: 0;
}
.fx-toolbar .fx-preset__icon-button svg { inline-size: 16px; block-size: 16px; }
.fx-toolbar .fx-preset__button[aria-disabled="true"] { opacity: .56; cursor: default; }
.fx-toolbar .fx-preset__button:not([aria-disabled="true"]):hover { background: var(--fx-toolbar-hover, #edf5e7); }
.fx-toolbar .fx-preset :is(button, input, textarea):focus-visible {
  outline: 2px solid var(--fx-toolbar-focus, #367342);
  outline-offset: 1px;
}
.fx-toolbar .fx-preset__card {
  display: grid;
  gap: 4px;
  text-align: start;
  min-inline-size: 0;
}
.fx-toolbar .fx-preset__preview {
  display: block;
  min-inline-size: 0;
  overflow: auto;
}
.fx-toolbar .fx-preset__preview svg { display: block; }
.fx-toolbar .fx-preset__actions { display: flex; flex-wrap: wrap; gap: 4px; }
.fx-toolbar .fx-preset__editor {
  display: grid;
  gap: 6px;
  padding-block-start: 6px;
  border-block-start: 1px solid var(--fx-toolbar-border, #ccc);
}
.fx-toolbar .fx-preset__editor label { display: grid; gap: 2px; min-inline-size: 0; }
.fx-toolbar .fx-preset__editor :is(input, textarea) {
  inline-size: 100%;
  min-inline-size: 0;
  padding: 4px 6px;
  font: inherit;
  color: inherit;
  border: 1px solid var(--fx-toolbar-border, #ccc);
  border-radius: 3px;
  background: var(--fx-toolbar-button, #fff);
}
.fx-toolbar .fx-preset__editor textarea { resize: vertical; }
`;
