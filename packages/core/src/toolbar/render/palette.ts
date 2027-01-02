import type { ToolbarRendererContext, ToolbarViewItem, ToolbarViewPalette, ToolbarViewSnapshot } from '../types';
import { orderChildren } from './controls';
import { expandSymbolsIcon, moreIcon, nextSymbolsIcon, presetsIcon, previousSymbolsIcon } from './icons';
import type { Buttons, Control, Messages, Panel, ViewNode } from './types';

const QUICK_PAGE_SIZE = 12;
const QUICK_COLUMNS = 6;
const PALETTE_CAPTIONS = new Map([
  ['Fractions and roots', 'Frac.'],
  ['Delimiters', 'Fences'],
  ['Large operators', 'Large ops'],
  ['Functions', 'Funcs.'],
  ['Matrices and cases', 'Matrix'],
  ['Multiline', 'Lines'],
  ['Accents and annotations', 'Accents'],
  ['Stretch arrows', 'Arrows'],
  ['Spacing, boxes and rules', 'Spacing'],
  ['Text and letterforms', 'Fonts'],
  ['修饰与注记', '修饰'],
  ['拉伸箭头', '箭头'],
  ['空白、盒与规则', '空白'],
  ['文本与数学字形', '字形'],
  ['Lowercase Greek', 'Greek α'],
  ['Greek variants', 'Alt. Greek'],
  ['Uppercase Greek', 'Greek Δ'],
  ['Arithmetic', 'Math ops'],
  ['Relations', 'Rel.'],
  ['Logic and sets', 'Sets'],
  ['Multiline editing', 'Edit rows'],
  ['分式与根号', '分式'],
  ['矩阵与分段', '矩阵'],
  ['小写希腊字母', '希腊 α'],
  ['希腊字母变体', '希腊变体'],
  ['大写希腊字母', '希腊 Δ'],
  ['逻辑与集合', '集合'],
]);

interface PaletteOptions {
  readonly root: HTMLElement;
  readonly messages: Messages;
  readonly buttons: Buttons;
  readonly panels: Map<string, Panel>;
  readonly layoutNodes: Map<string, HTMLElement>;
  getSnapshot: ToolbarRendererContext['getSnapshot'];
  getOpenPanel(): Panel | undefined;
  togglePanel(panel: Panel): void;
  closePanel(restore: boolean): void;
  render(snapshot: ToolbarViewSnapshot): void;
  renderNode(node: ViewNode, parentKey: string, seen: Set<string>): HTMLElement;
  focusControl(control?: Control): void;
  controlAt(target: EventTarget | null): Control | undefined;
}

export function createPalette({
  root, messages, buttons, panels, layoutNodes, getSnapshot, getOpenPanel,
  togglePanel, closePanel, render, renderNode, focusControl, controlAt,
}: PaletteOptions) {
  const document = root.ownerDocument;
  const { buttonFor, updateButton, renderItem } = buttons;
  let nextId = 0;
  let quickPage = 0;

  function renderPanel(palette: ToolbarViewPalette, key: string, seen: Set<string>): HTMLElement {
    let panel = panels.get(key);
    if (!panel) {
      const element = document.createElement('div');
      element.id = root.id + '-panel-' + (++nextId);
      element.className = 'fx-toolbar__panel';
      element.setAttribute('role', 'region');
      element.hidden = true;
      const heading = document.createElement('div');
      heading.className = 'fx-toolbar__panel-title';
      heading.setAttribute('aria-hidden', 'true');
      const items = document.createElement('div');
      items.className = 'fx-toolbar__items';
      element.append(heading, items);
      const trigger = buttonFor(key, () => () => togglePanel(panels.get(key)!));
      trigger.button.classList.add('fx-toolbar__button--palette');
      trigger.button.id = element.id + '-trigger';
      trigger.button.dataset.fxToolbarPalette = palette.id;
      trigger.button.setAttribute('aria-controls', element.id);
      trigger.button.setAttribute('aria-expanded', 'false');
      element.setAttribute('aria-labelledby', trigger.button.id);
      panel = { element, heading, items, trigger };
      panels.set(key, panel);
      const holder = document.createElement('div');
      holder.className = 'fx-toolbar__group fx-toolbar__palette';
      holder.append(trigger.button, element);
      layoutNodes.set(key, holder);
    }
    panel.heading.textContent = palette.label;
    updateButton(panel.trigger, palette.label, palette.tooltip ?? palette.label, palette.icon,
      PALETTE_CAPTIONS.get(palette.label) ?? palette.label);
    if (getOpenPanel() === panel) {
      orderChildren(panel.items, palette.children.map((node) => renderNode(node, key, seen)));
    }
    return layoutNodes.get(key)!;
  }

  function specialPanel(kind: NonNullable<Panel['special']>, seen: Set<string>): Panel {
    const key = 'special:' + kind;
    seen.add(key);
    const existing = panels.get(key);
    if (existing) return existing;
    const element = document.createElement('div');
    element.id = root.id + '-' + kind;
    element.className = 'fx-toolbar__panel fx-toolbar__panel--' + kind;
    element.hidden = true;
    element.setAttribute('role', kind === 'presets' || kind === 'more' ? 'dialog' : 'region');
    const trigger = buttonFor(key, () => () => togglePanel(panels.get(key)!));
    trigger.button.dataset.fxToolbarSpecial = kind;
    trigger.button.classList.add('fx-toolbar__special', 'fx-toolbar__special--' + kind);
    trigger.button.setAttribute('aria-expanded', 'false');
    trigger.button.setAttribute('aria-controls', element.id);
    if (kind !== 'symbols') trigger.button.setAttribute('aria-haspopup', 'dialog');
    trigger.button.id = element.id + '-trigger';
    element.setAttribute('aria-labelledby', trigger.button.id);
    const heading = document.createElement('div');
    heading.hidden = true;
    const items = document.createElement('div');
    element.append(heading, items);
    if (kind !== 'symbols') trigger.button.classList.add('fx-toolbar__button--palette');
    const icon = kind === 'presets' ? presetsIcon : kind === 'symbols' ? expandSymbolsIcon : moreIcon;
    updateButton(trigger, messages[kind], messages[kind], icon,
      kind === 'presets' ? messages.presetsCaption : messages[kind]);
    const panel = { element, trigger, heading, items, special: kind };
    panels.set(key, panel);
    return panel;
  }

  function lastQuickPage(snapshot: ToolbarViewSnapshot): number {
    return Math.max(0, Math.ceil((snapshot.symbolPicker?.quickIds.length ?? 0) / QUICK_PAGE_SIZE) - 1);
  }

  function pageQuickSymbols(delta: number, source: Control): void {
    const snapshot = getSnapshot();
    const next = Math.min(lastQuickPage(snapshot), Math.max(0, quickPage + delta));
    if (quickPage === next) return;
    const openPanel = getOpenPanel();
    if (openPanel && !openPanel.element.contains(source.button)) closePanel(false);
    const wasFocused = document.activeElement === source.button;
    quickPage = next;
    render(snapshot);
    if (wasFocused && source.button.disabled) {
      const nextButton = source.button.nextElementSibling ?? source.button.previousElementSibling;
      focusControl(controlAt(nextButton));
    }
  }

  function symbolGrid(snapshot: ToolbarViewSnapshot, itemById: ReadonlyMap<string, ToolbarViewItem>, seen: Set<string>): HTMLElement {
    const key = 'ribbon:quick';
    seen.add(key);
    let grid = layoutNodes.get(key);
    if (!grid) {
      grid = document.createElement('div');
      grid.className = 'fx-toolbar__quick';
      grid.id = root.id + '-quick-symbols';
      grid.setAttribute('role', 'group');
      grid.setAttribute('aria-label', messages.symbols);
      layoutNodes.set(key, grid);
    }
    quickPage = Math.min(quickPage, lastQuickPage(snapshot));
    const start = quickPage * QUICK_PAGE_SIZE;
    const ids = snapshot.symbolPicker?.quickIds.slice(start, start + QUICK_PAGE_SIZE) ?? [];
    const buttons = ids.flatMap((id, index) => {
      const item = id ? itemById.get(id) : undefined;
      if (!item) return [];
      const address = key + '/' + id;
      seen.add(address);
      const button = renderItem(item, address);
      button.style.gridColumn = String(index % QUICK_COLUMNS + 1);
      button.style.gridRow = String(Math.floor(index / QUICK_COLUMNS) + 1);
      return [button];
    });
    orderChildren(grid, buttons);
    return grid;
  }

  function quickSymbolWindow(
    snapshot: ToolbarViewSnapshot, itemById: ReadonlyMap<string, ToolbarViewItem>,
    seen: Set<string>, expand?: HTMLButtonElement,
  ): HTMLElement {
    const key = 'ribbon:quick-window';
    seen.add(key);
    let box = layoutNodes.get(key);
    if (!box) {
      box = document.createElement('div');
      box.className = 'fx-toolbar__quick-window';
      layoutNodes.set(key, box);
    }
    const grid = symbolGrid(snapshot, itemById, seen);
    const controlsKey = key + '/controls';
    seen.add(controlsKey);
    let pager = layoutNodes.get(controlsKey);
    if (!pager) {
      pager = document.createElement('div');
      pager.className = 'fx-toolbar__quick-controls';
      layoutNodes.set(controlsKey, pager);
    }
    const buttons = ([-1, 1] as const).map((direction) => {
      const address = controlsKey + '/' + direction;
      const previous = direction < 0;
      const label = previous ? messages.previousSymbols : messages.nextSymbols;
      seen.add(address);
      const control = buttonFor(address, (source) => () => pageQuickSymbols(direction, source));
      if (!control.label) {
        updateButton(control, label, '', previous ? previousSymbolsIcon : nextSymbolsIcon);
        control.button.setAttribute('aria-controls', grid.id);
        control.button.title = label;
      }
      control.available = previous ? quickPage > 0 : quickPage < lastQuickPage(snapshot);
      control.button.disabled = !control.available;
      control.button.setAttribute('aria-disabled', String(!control.available));
      return control.button;
    });
    if (expand) buttons.push(expand);
    orderChildren(pager, buttons);
    orderChildren(box, [grid, pager]);
    return box;
  }

  return { renderPanel, specialPanel, quickSymbolWindow, pageQuickSymbols };
}
