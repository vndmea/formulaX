export const TOOLBAR_CSS = `
.fx-toolbar {
  box-sizing: border-box;
  display: flex;
  flex-wrap: wrap;
  align-items: flex-start;
  gap: 7px 10px;
  min-inline-size: 0;
  max-inline-size: 100%;
  padding: 8px 10px;
  border: 1px solid var(--fx-toolbar-border, #d7e0eb);
  border-radius: 8px;
  background: var(--fx-toolbar-background, #f8fafc);
  color: var(--fx-toolbar-text, #25354b);
  font: 13px/1.35 system-ui, sans-serif;
}
.fx-toolbar *, .fx-toolbar *::before, .fx-toolbar *::after { box-sizing: border-box; }
.fx-toolbar[hidden], .fx-toolbar [hidden] { display: none !important; }
.fx-toolbar__section { min-inline-size: 0; max-inline-size: 100%; }
.fx-toolbar__heading { margin-block-end: 4px; color: var(--fx-toolbar-muted, #586a81); font-size: 11px; font-weight: 650; }
.fx-toolbar__items, .fx-toolbar__group-items { display: flex; flex-wrap: wrap; gap: 4px; }
.fx-toolbar__group { min-inline-size: 0; max-inline-size: 100%; }
.fx-toolbar__group-label { margin: 5px 2px; font-size: 11px; font-weight: 650; color: var(--fx-toolbar-muted, #586a81); }
.fx-toolbar__button {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 4px;
  min-inline-size: 32px;
  min-block-size: 32px;
  max-inline-size: 100%;
  padding: 3px 7px;
  border: 1px solid var(--fx-toolbar-border, #d7e0eb);
  border-radius: 5px;
  background: var(--fx-toolbar-surface, #fff);
  color: var(--fx-toolbar-text, #25354b);
  font: inherit;
  overflow-wrap: anywhere;
  cursor: pointer;
}
.fx-toolbar__button:hover, .fx-toolbar__button[aria-expanded="true"] { background: var(--fx-toolbar-hover, #e9f0fc); }
.fx-toolbar__button:focus-visible { outline: 2px solid var(--fx-toolbar-focus, #2459b0); outline-offset: 1px; }
.fx-toolbar__button[aria-disabled="true"] { opacity: .48; cursor: default; }
.fx-toolbar__button svg { display: block; inline-size: 22px; block-size: 22px; flex: none; }
.fx-toolbar__button svg.fx-toolbar__chevron { inline-size: 12px; block-size: 12px; }
.fx-toolbar__panel {
  position: fixed;
  z-index: 2;
  inset: auto;
  min-inline-size: 0;
  margin: 0;
  padding: 9px;
  border: 1px solid var(--fx-toolbar-border, #d7e0eb);
  border-radius: 7px;
  overflow: auto;
  overscroll-behavior: contain;
  background: var(--fx-toolbar-surface, #fff);
  color: var(--fx-toolbar-text, #25354b);
  box-shadow: 0 8px 21px #22364c2e;
}
.fx-toolbar__panel .fx-toolbar__items { align-items: start; }
.fx-toolbar__panel .fx-toolbar__group { flex: 1 1 100%; }
.fx-toolbar__panel .fx-toolbar__button { min-inline-size: 36px; min-block-size: 36px; }
.fx-toolbar__tooltip {
  position: fixed;
  z-index: 3;
  inset: auto;
  min-inline-size: 0;
  margin: 0;
  padding: 4px 7px;
  border: none;
  border-radius: 4px;
  background: var(--fx-toolbar-text, #25354b);
  color: var(--fx-toolbar-surface, #fff);
  font: inherit;
  font-size: 11px;
  pointer-events: none;
  overflow-wrap: anywhere;
}
.fx-toolbar__status:empty {
  position: absolute;
  inline-size: 1px;
  block-size: 1px;
  overflow: hidden;
  clip-path: inset(50%);
}
.fx-toolbar__status:not(:empty) { flex-basis: 100%; color: #9b2626; }
@media (pointer: coarse) {
  .fx-toolbar__button, .fx-toolbar__panel .fx-toolbar__button { min-inline-size: 40px; min-block-size: 40px; }
}
`;
