import type { createPresetPanel } from '../preset-panel';
import { createToolbarTabs } from '../tabs';
import type { ToolbarTabs } from '../tabs';
import type { ToolbarRendererContext, ToolbarViewItem, ToolbarViewSnapshot } from '../types';
import { orderChildren } from './controls';
import type { Messages, Panel, RibbonUnit, ViewNode } from './types';

interface MoreOptions {
  readonly root: HTMLElement;
  readonly messages: Messages;
  readonly presetPanel: ReturnType<typeof createPresetPanel> | undefined;
  getSnapshot: ToolbarRendererContext['getSnapshot'];
  render(snapshot: ToolbarViewSnapshot): void;
  updatePanelStops(): void;
  renderNode(node: ViewNode, parentKey: string, seen: Set<string>): HTMLElement;
  renderItem(item: ToolbarViewItem, key: string): HTMLButtonElement;
  quickSymbolWindow(
    snapshot: ToolbarViewSnapshot, itemById: ReadonlyMap<string, ToolbarViewItem>, seen: Set<string>,
  ): HTMLElement;
}

export function createMore({
  root, messages, presetPanel, getSnapshot, render, updatePanelStops, renderNode, renderItem, quickSymbolWindow,
}: MoreOptions) {
  const document = root.ownerDocument;
  let mountedPresets: ReturnType<NonNullable<typeof presetPanel>['mount']> | undefined;
  let moreTabs: ToolbarTabs | undefined;
  let symbolTabs: ToolbarTabs | undefined;
  let symbolSections = new Map<string, { element: HTMLElement; heading: HTMLHeadingElement; items: HTMLElement }>();
  let moreSelection = '';
  let symbolSelection = '';

  function renderPresetContent(parent: HTMLElement): void {
    if (!presetPanel) return;
    mountedPresets ??= presetPanel.mount();
    orderChildren(parent, [mountedPresets.element]);
  }

  function symbolButtons(
    ids: readonly string[], itemById: ReadonlyMap<string, ToolbarViewItem>, seen: Set<string>, prefix: string,
  ): HTMLButtonElement[] {
    return ids.flatMap((id) => {
      const item = itemById.get(id);
      if (!item) return [];
      const key = prefix + ':' + id;
      seen.add(key);
      return [renderItem(item, key)];
    });
  }

  function scrollToSymbols(id: string, smooth: boolean): void {
    const section = symbolSections.get(id);
    const scroller = symbolTabs?.body;
    if (!section || !scroller) return;
    const top = section.element.offsetTop;
    if (smooth && scroller.scrollTo) scroller.scrollTo({ top, behavior: 'smooth' });
    else scroller.scrollTop = top;
  }

  function renderScrollingSymbols(
    parent: HTMLElement, snapshot: ToolbarViewSnapshot, itemById: ReadonlyMap<string, ToolbarViewItem>, seen: Set<string>,
  ): void {
    const prefix = root.id + '-symbol';
    if (!symbolTabs) {
      const view = createToolbarTabs(document, prefix, messages.symbols, true, (id, pointer) => {
        symbolSelection = id;
        updatePanelStops();
        const reducedMotion = document.defaultView?.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
        scrollToSymbols(id, pointer && !reducedMotion);
      }, true);
      symbolTabs = view;
      view.body.addEventListener('scroll', () => {
        if (symbolTabs !== view) return;
        const top = view.body.getBoundingClientRect().top;
        const active = Array.from(symbolSections).find(([, { element }]) =>
          element.getBoundingClientRect().bottom > top + 1);
        if (!active || active[0] === view.selected) return;
        view.select(active[0]);
        symbolSelection = view.selected;
        updatePanelStops();
      });
    }
    const view = symbolTabs;
    const tabs = snapshot.symbolPicker?.tabs ?? [];
    view.update(tabs, symbolSelection);
    symbolSelection = view.selected;
    symbolSections = new Map(tabs.map(({ id, label, ids }) => {
      let section = symbolSections.get(id);
      if (!section) {
        const element = document.createElement('section');
        element.className = 'fx-toolbar__symbol-category';
        element.id = prefix + '-' + id + '-body';
        element.setAttribute('role', 'tabpanel');
        element.setAttribute('aria-labelledby', prefix + '-' + id);
        const heading = document.createElement('h3');
        heading.className = 'fx-toolbar__symbol-heading fx-toolbar__panel-title';
        const items = document.createElement('div');
        items.className = 'fx-toolbar__items';
        element.append(heading, items);
        section = { element, heading, items };
      }
      section.heading.textContent = label;
      orderChildren(section.items, symbolButtons(ids, itemById, seen, 'symbol:' + id));
      return [id, section];
    }));
    orderChildren(view.body, Array.from(symbolSections.values(), ({ element }) => element));
    orderChildren(parent, [view.element]);
  }

  function renderSymbolContent(
    parent: HTMLElement, snapshot: ToolbarViewSnapshot, itemById: ReadonlyMap<string, ToolbarViewItem>,
    seen: Set<string>, includeQuick = false,
  ): void {
    if (!includeQuick) {
      renderScrollingSymbols(parent, snapshot, itemById, seen);
      return;
    }
    const tabs = snapshot.symbolPicker?.tabs ?? [];
    const view = symbolTabs ??= createToolbarTabs(document, root.id + '-symbol', messages.symbols, false, (id) => {
      symbolSelection = id;
      render(getSnapshot());
    });
    view.update(tabs, symbolSelection);
    symbolSelection = view.selected;
    view.body.classList.add('fx-toolbar__items');
    const tab = tabs.find(({ id }) => id === view.selected);
    orderChildren(view.body, symbolButtons(tab?.ids ?? [], itemById, seen, 'symbol'));
    orderChildren(parent, [quickSymbolWindow(snapshot, itemById, seen), view.element]);
  }

  function renderMoreContent(
    panel: Panel, snapshot: ToolbarViewSnapshot, itemById: ReadonlyMap<string, ToolbarViewItem>,
    seen: Set<string>, overflow: readonly RibbonUnit[],
  ): void {
    const view = moreTabs ??= createToolbarTabs(document, root.id + '-overflow', messages.more, true, (id) => {
      clearMoreContent();
      moreSelection = id;
      render(getSnapshot());
    });
    view.update(overflow.map(({ key, label }) => ({ id: key, label })), moreSelection);
    moreSelection = view.selected;
    orderChildren(panel.items, [view.element]);
    view.body.classList.add('fx-toolbar__items');
    const unit = overflow.find(({ key }) => key === view.selected);
    if (!unit) return;
    if (unit.kind === 'presets') renderPresetContent(view.body);
    else if (unit.kind === 'symbols') renderSymbolContent(view.body, snapshot, itemById, seen, true);
    else if (unit.node) {
      const nodes = 'type' in unit.node ? unit.node.children : [unit.node];
      orderChildren(view.body, nodes.map((node) => renderNode(node, 'more:' + unit.key, seen)));
    }
  }

  function clearMoreContent(): void {
    mountedPresets?.dispose();
    mountedPresets = undefined;
    symbolTabs = undefined;
  }

  function close(): void {
    mountedPresets?.dispose();
    mountedPresets = undefined;
    moreTabs = undefined;
    symbolTabs = undefined;
    symbolSections.clear();
  }

  function scope(panel: Panel | undefined): HTMLElement | undefined {
    if (panel?.special === 'more') return moreTabs?.body;
    if (panel?.special === 'symbols') return symbolSections.get(symbolSelection)?.element;
    return panel?.element;
  }

  function focus(panel: Panel): void {
    if (panel.special === 'more') moreTabs?.focus();
    else if (panel.special === 'symbols') {
      symbolTabs?.focus();
      scrollToSymbols(symbolSelection, false);
    }
    else if (panel.special === 'presets') mountedPresets?.focus();
  }

  function handleEscape(panel: Panel, target: EventTarget | null): boolean {
    if (mountedPresets?.escape()) return true;
    if (panel.special === 'more' && moreTabs &&
      ['presets', 'symbols'].includes(moreTabs.selected) && moreTabs.body.contains(target as Node)) {
      moreTabs.focus();
      return true;
    }
    return false;
  }

  return {
    clearMoreContent, close, focus, handleEscape, renderMoreContent, renderPresetContent, renderSymbolContent, scope,
    getSelection: () => moreSelection,
    setSelection: (key: string) => { moreSelection = key; },
  };
}
