import { presetPanelStyle } from '../preset-panel-style';

export const TOOLBAR_CSS = `
.fx-toolbar {
  box-sizing: border-box;
  display: flex;
  flex-wrap: wrap;
  align-items: flex-start;
  gap: 5px 4px;
  container: fx-toolbar / inline-size;
  min-inline-size: 0;
  max-inline-size: 100%;
  padding: 4px 6px 5px;
  border-block-end: 1px solid var(--fx-toolbar-border, #ccc);
  background: var(--fx-toolbar-background, #f6f5ee);
  color: var(--fx-toolbar-text, #000);
  box-shadow: var(--fx-toolbar-shadow, 1px 1px 1px rgba(0, 0, 0, .1));
  font: 12px/1.35 Helvetica, Arial, "Microsoft YaHei", sans-serif;
}
.fx-toolbar *, .fx-toolbar *::before, .fx-toolbar *::after { box-sizing: border-box; }
.fx-toolbar[hidden], .fx-toolbar [hidden] { display: none !important; }
.fx-toolbar__section {
  --fx-ribbon-card-width: 42px;
  --fx-ribbon-tile-size: 30px;
  position: relative;
  min-inline-size: 0;
  max-inline-size: 100%;
  padding-inline: 4px;
}
.fx-toolbar__section + .fx-toolbar__section::before {
  content: "";
  position: absolute;
  inset-block: 6px 4px;
  inset-inline-start: 0;
  inline-size: 1px;
  background: var(--fx-toolbar-divider, linear-gradient(transparent, #c7c5b9));
}
.fx-toolbar__heading {
  margin: 0 2px 3px;
  min-block-size: 16px;
  color: var(--fx-toolbar-muted, #666);
  font-size: 11px;
  overflow-wrap: anywhere;
}
.fx-toolbar__items, .fx-toolbar__group-items { display: flex; flex-wrap: wrap; gap: 2px; }
.fx-toolbar__group { min-inline-size: 0; max-inline-size: 100%; }
.fx-toolbar__group-label {
  margin: 0 2px 3px;
  color: var(--fx-toolbar-muted, #666);
  font-size: 11px;
  overflow-wrap: anywhere;
}
.fx-toolbar__button {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 4px;
  min-inline-size: var(--fx-ribbon-tile-size);
  min-block-size: var(--fx-ribbon-tile-size);
  max-inline-size: 100%;
  padding: 2px 5px;
  border: 1px solid var(--fx-toolbar-cell-border, #e0dfd5);
  border-radius: 3px;
  background: var(--fx-toolbar-surface, #fff);
  color: var(--fx-toolbar-text, #000);
  font: inherit;
  overflow-wrap: anywhere;
  cursor: pointer;
}
.fx-toolbar__button:is(.fx-toolbar__panel *, .fx-toolbar__quick *):not([aria-disabled="true"], [aria-expanded="true"]):hover {
  border-color: var(--fx-toolbar-hover-border, #a9d9ab);
  background: var(--fx-toolbar-hover, #ebf7e6);
}
.fx-toolbar__button[aria-expanded="true"] {
  border-color: var(--fx-toolbar-active-border, #8fcc91);
  background: var(--fx-toolbar-active, #e0f0dd);
}
.fx-toolbar__button:focus-visible { outline: 2px solid var(--fx-toolbar-focus, #286a38); outline-offset: -2px; }
.fx-toolbar__button[aria-disabled="true"] { opacity: .48; cursor: default; }
.fx-toolbar__button > svg { display: block; inline-size: 24px; block-size: 24px; flex: none; }
.fx-toolbar__button-label { min-inline-size: 0; }
.fx-toolbar__button--palette {
  display: grid;
  grid-template-rows: 30px minmax(24px, auto) 5px;
  justify-items: center;
  align-content: center;
  gap: 2px;
  inline-size: var(--fx-ribbon-card-width);
  min-block-size: 72px;
  padding: 4px 1px;
  border-color: transparent;
  background: transparent;
}
.fx-toolbar__button--palette > svg { grid-row: 1; inline-size: 30px; block-size: 30px; }
.fx-toolbar__button--palette > .fx-toolbar__button-label {
  grid-row: 2;
  display: -webkit-box;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
  overflow: hidden;
  color: var(--fx-toolbar-muted, #666);
  text-align: center;
  line-height: 12px;
}
.fx-toolbar__chevron {
  grid-row: 3;
  inline-size: 0;
  block-size: 0;
  border-inline: 4px solid transparent;
  border-block-start: 4px solid var(--fx-toolbar-indicator, #2d2d2d);
}
.fx-toolbar__section[data-fx-toolbar-section="frequent"] { inline-size: calc(4 * var(--fx-ribbon-tile-size) + 16px); }
.fx-toolbar__section[data-fx-toolbar-section="frequent"] > .fx-toolbar__heading { padding-inline-end: 21px; }
.fx-toolbar__section[data-fx-toolbar-section="frequent"] > .fx-toolbar__items,
.fx-toolbar__section[data-fx-toolbar-section="symbols"] > .fx-toolbar__items:not(:has(.fx-toolbar__palette)) {
  min-block-size: 72px;
  padding: 3px;
  border: 1px solid var(--fx-toolbar-grid-border, #e0dfd5);
  border-radius: 4px;
  background: var(--fx-toolbar-surface, #fff);
}
.fx-toolbar__section[data-fx-toolbar-section="frequent"] > .fx-toolbar__items {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  grid-auto-rows: minmax(var(--fx-ribbon-tile-size), auto);
  align-content: start;
  gap: 1px;
}
.fx-toolbar__section[data-fx-toolbar-section="frequent"] .fx-toolbar__items > .fx-toolbar__button {
  min-inline-size: 0;
  padding: 1px;
}
.fx-toolbar__section[data-fx-toolbar-section="frequent"] .fx-toolbar__button > svg + .fx-toolbar__button-label {
  display: none;
}
.fx-toolbar__button--reset {
  position: absolute;
  inset-block-start: -2px;
  inset-inline-end: 5px;
  min-inline-size: 19px;
  min-block-size: 19px;
  padding: 1px;
  border-color: transparent;
  background: transparent;
  color: var(--fx-toolbar-muted, #666);
}
.fx-toolbar__button--reset > svg { inline-size: 15px; block-size: 15px; }
.fx-toolbar__group[data-fx-toolbar-group="g.history"] > .fx-toolbar__group-label {
  position: absolute;
  inline-size: 1px;
  block-size: 1px;
  overflow: hidden;
  clip-path: inset(50%);
}
.fx-toolbar__group[data-fx-toolbar-group="g.history"] > .fx-toolbar__group-items {
  display: grid;
  min-block-size: 72px;
  align-content: center;
}
.fx-toolbar__panel {
  position: fixed;
  z-index: 2;
  inset: auto;
  min-inline-size: 0;
  margin: 0;
  padding: 0;
  border: 1px solid var(--fx-toolbar-panel-border, #b3aead);
  border-radius: 3px;
  overflow: auto;
  overscroll-behavior: contain;
  background: var(--fx-toolbar-surface, #fff);
  color: var(--fx-toolbar-text, #000);
  box-shadow: var(--fx-toolbar-panel-shadow, 0 0 4px rgba(0, 0, 0, .11));
}
[data-fx-toolbar-section="symbols"] .fx-toolbar__panel { border-color: var(--fx-toolbar-symbol-panel-border, #61b864); }
.fx-toolbar__panel-title, .fx-toolbar__panel .fx-toolbar__group-label {
  margin: 0;
  padding: 4px 12px;
  border-block: 1px solid var(--fx-toolbar-panel-heading-border, #ebeae4);
  background: var(--fx-toolbar-panel-heading, #f7f6f0);
  color: var(--fx-toolbar-panel-heading-text, #333);
  font-size: 12px;
  overflow-wrap: anywhere;
}
.fx-toolbar__panel > .fx-toolbar__items,
.fx-toolbar__panel .fx-toolbar__group-items { align-items: start; gap: 5px; padding: 7px 9px; }
.fx-toolbar__panel .fx-toolbar__group:not(.fx-toolbar__palette) { flex: 1 1 100%; }
.fx-toolbar__panel .fx-toolbar__button { min-inline-size: 34px; min-block-size: 34px; }
.fx-toolbar__panel .fx-toolbar__button:not([aria-disabled="true"]):hover {
  border-color: var(--fx-toolbar-cell-hover-border, #6eb864);
  box-shadow: 0 0 0 2px var(--fx-toolbar-cell-hover-ring, #dff3df);
}
.fx-toolbar__tooltip {
  position: fixed;
  z-index: 3;
  inset: auto;
  min-inline-size: 0;
  margin: 0;
  padding: 4px;
  border: 1px solid var(--fx-toolbar-cell-border, #e0dfd5);
  border-radius: 4px;
  background: #fff;
  color: #111827;
  box-shadow: 0 2px 8px rgb(0 0 0 / .14);
  pointer-events: none;
  overflow: visible;
}
.fx-toolbar__preview-icon { display: block; overflow: visible; }
.fx-toolbar__status:empty {
  position: absolute;
  inline-size: 1px;
  block-size: 1px;
  overflow: hidden;
  clip-path: inset(50%);
}
.fx-toolbar__status:not(:empty) { flex-basis: 100%; color: var(--fx-toolbar-error, #9b2626); }
@container fx-toolbar (max-width: 920px) {
  .fx-toolbar__section { --fx-ribbon-card-width: 31px; --fx-ribbon-tile-size: 29px; padding-inline-end: 0; }
  .fx-toolbar__section > .fx-toolbar__items { gap: 0; }
  .fx-toolbar__button--palette { padding-inline: 0; }
  .fx-toolbar__button--palette > svg { inline-size: 28px; block-size: 28px; }
  .fx-toolbar__section[data-fx-toolbar-section="frequent"] { inline-size: calc(4 * var(--fx-ribbon-tile-size) + 15px); }
}
@media (pointer: coarse) {
  .fx-toolbar__section { --fx-ribbon-card-width: 44px; --fx-ribbon-tile-size: 40px; }
  .fx-toolbar__panel .fx-toolbar__button { min-inline-size: 40px; min-block-size: 40px; }
}

.fx-toolbar--adaptive {
  position: relative;
  flex-direction: column;
  flex-wrap: nowrap;
  align-items: stretch;
  gap: 0;
}
.fx-toolbar__strip {
  display: flex;
  align-items: stretch;
  flex-wrap: nowrap;
  gap: 3px;
  min-inline-size: 0;
  min-block-size: 54px;
}
.fx-toolbar__unit {
  display: flex;
  flex: none;
  align-items: center;
  gap: 0;
  padding-inline: 2px;
  border-inline-end: 1px solid var(--fx-toolbar-cell-border, #e0dfd5);
  --fx-ribbon-card-width: 50px;
  --fx-ribbon-tile-size: 22px;
}
.fx-toolbar__unit .fx-toolbar__button--palette {
  min-block-size: 54px;
  grid-template-rows: 22px 15px 4px;
  padding: 3px 1px;
}
.fx-toolbar__unit .fx-toolbar__button--palette > svg { inline-size: 22px; block-size: 22px; }
.fx-toolbar__unit .fx-toolbar__button--palette > .fx-toolbar__button-label {
  white-space: nowrap;
  text-overflow: ellipsis;
  display: block;
  max-inline-size: 100%;
}
.fx-toolbar__unit .fx-toolbar__group[data-fx-toolbar-group="g.history"] > .fx-toolbar__group-items {
  min-block-size: 0;
}
.fx-toolbar__unit .fx-toolbar__group-items { flex-wrap: nowrap; }
.fx-toolbar__unit [data-fx-toolbar-group="g.history"] .fx-toolbar__button { padding-inline: 2px; }
.fx-toolbar__unit .fx-toolbar__group-items > .fx-toolbar__button > svg { inline-size: 19px; block-size: 19px; }
.fx-toolbar__measurement {
  position: absolute;
  inset: 0 auto auto 0;
  inline-size: 0;
  block-size: 0;
  overflow: hidden;
  visibility: hidden;
  pointer-events: none;
}
.fx-toolbar__measurement > .fx-toolbar__strip { inline-size: max-content; }
.fx-toolbar__special {
  flex: none;
  align-self: center;
  white-space: nowrap;
  max-inline-size: 100%;
  min-inline-size: 0;
  min-block-size: 29px;
  padding-inline: 4px;
}
.fx-toolbar__special > svg { inline-size: 17px; block-size: 17px; }
.fx-toolbar__special--symbols > .fx-toolbar__chevron { display: none; }
.fx-toolbar__special--presets {
  inline-size: var(--fx-ribbon-card-width, 50px);
  padding-inline: 1px;
}
.fx-toolbar__special--presets > svg { inline-size: 20px; block-size: 20px; }
.fx-toolbar__special--more {
  align-self: stretch;
  inline-size: 36px;
  min-block-size: 54px;
  grid-template-rows: 22px 15px;
  margin-inline-start: auto;
  padding: 3px 1px;
}
.fx-toolbar__special--more > svg { inline-size: 22px; block-size: 22px; }
.fx-toolbar__special--compact > .fx-toolbar__button-label { display: none; }
.fx-toolbar__quick {
  display: grid;
  grid-template-columns: repeat(6, 21px);
  grid-template-rows: repeat(2, 22px);
  gap: 1px;
  align-self: center;
  padding: 1px;
  border: 1px solid var(--fx-toolbar-grid-border, #e0dfd5);
  border-radius: 3px;
  background: var(--fx-toolbar-surface, #fff);
}
.fx-toolbar__quick > .fx-toolbar__button { min-inline-size: 0; min-block-size: 0; padding: 0; }
.fx-toolbar__quick > .fx-toolbar__button > svg { inline-size: 18px; block-size: 18px; }
.fx-toolbar__quick-window {
  display: flex;
  align-items: center;
  gap: 2px;
  max-inline-size: 100%;
  min-inline-size: 0;
}
.fx-toolbar__quick-controls {
  display: grid;
  gap: 1px;
  flex: none;
}
.fx-toolbar__quick-controls > .fx-toolbar__button {
  inline-size: 20px;
  min-inline-size: 0;
  block-size: 16px;
  min-block-size: 0;
  padding: 0;
}
.fx-toolbar__quick-controls > .fx-toolbar__button:disabled {
  color: #686862;
  opacity: .5;
  cursor: default;
}
.fx-toolbar__quick-controls > .fx-toolbar__button > svg {
  inline-size: 12px;
  block-size: 12px;
}
@container fx-toolbar (max-width: 310px) {
  .fx-toolbar__unit .fx-toolbar__special--presets { inline-size: 44px; }
  .fx-toolbar__strip .fx-toolbar__quick { grid-template-columns: repeat(6, 17px); }
  .fx-toolbar__strip .fx-toolbar__quick > .fx-toolbar__button > svg { inline-size: 16px; }
  .fx-toolbar__strip .fx-toolbar__quick-controls > .fx-toolbar__button { inline-size: 16px; }
}
.fx-toolbar__panel--symbols { border-color: var(--fx-toolbar-symbol-panel-border, #61b864); }
.fx-toolbar__tabs { min-inline-size: 0; }
.fx-toolbar__tabs--vertical {
  display: grid;
  grid-template-columns: minmax(0, 33%) minmax(0, 1fr);
  align-items: start;
}
.fx-toolbar__tab-list {
  display: flex;
  gap: 2px;
  overflow: auto;
  padding: 3px;
  background: var(--fx-toolbar-panel-heading, #f7f6f0);
}
.fx-toolbar__tabs--vertical > .fx-toolbar__tab-list {
  flex-direction: column;
  align-self: stretch;
  max-block-size: inherit;
  border-inline-end: 1px solid var(--fx-toolbar-cell-border, #e0dfd5);
}
.fx-toolbar__tab {
  flex: none;
  padding: 4px 5px;
  border: 1px solid transparent;
  border-radius: 3px;
  background: transparent;
  color: inherit;
  font: inherit;
  cursor: pointer;
}
.fx-toolbar__tab-list[aria-orientation="vertical"] > .fx-toolbar__tab {
  text-align: start;
  overflow-wrap: anywhere;
}
.fx-toolbar__tab[aria-selected="true"] {
  border-color: var(--fx-toolbar-active-border, #8fcc91);
  background: var(--fx-toolbar-active, #e0f0dd);
}
.fx-toolbar__tab:focus-visible { outline: 2px solid var(--fx-toolbar-focus, #286a38); outline-offset: -2px; }
.fx-toolbar__tab-body {
  min-inline-size: 0;
  gap: 4px;
  padding: 6px;
}
.fx-toolbar__tab-body > .fx-toolbar__tabs { flex: 1 1 100%; }
.fx-toolbar__tab-body > .fx-toolbar__group { flex: 1 1 100%; }
.fx-toolbar__panel--more > div:not([hidden]), .fx-toolbar__panel--more .fx-toolbar__tabs--vertical {
  max-block-size: inherit;
}
.fx-toolbar__tabs--vertical > .fx-toolbar__tab-body { max-block-size: inherit; overflow: auto; }
.fx-toolbar__panel:is(.fx-toolbar__panel--symbols, .fx-toolbar__panel--more) { overflow: hidden; }
.fx-toolbar__tabs--scroll {
  grid-template-columns: minmax(0, min(34%, 8.5rem)) minmax(0, 1fr);
  align-items: stretch;
  block-size: min(25rem, var(--fx-toolbar-gallery-height, 25rem));
}
.fx-toolbar__tabs--scroll > .fx-toolbar__tab-body {
  padding: 0;
  position: relative;
  overscroll-behavior: contain;
  scroll-behavior: auto;
  scroll-padding-block-start: 29px;
}
.fx-toolbar__scroll-category:last-child { min-block-size: 100%; }
.fx-toolbar__scroll-heading {
  position: sticky;
  inset-block-start: 0;
  z-index: 1;
}
.fx-toolbar__scroll-category > .fx-toolbar__items { padding: 5px 6px; }
.fx-toolbar__scroll-category > .fx-toolbar__items > .fx-preset { flex: 1 1 100%; }
.fx-toolbar__panel--more .fx-toolbar__quick {
  grid-template-columns: repeat(6, minmax(0, 21px));
  min-inline-size: 0;
  max-inline-size: 100%;
}
.fx-toolbar--adaptive > .fx-toolbar__status:not(:empty) {
  flex-basis: auto;
  padding: 2px 0;
  overflow-wrap: anywhere;
}
${presetPanelStyle}
`;
