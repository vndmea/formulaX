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

function createCategoryGallery(
  document: Document, prefix: string, name: string, onSelect: (id: string) => void,
) {
  let sections = new Map<string, { element: HTMLElement; heading: HTMLHeadingElement; items: HTMLElement }>();
  const tabs = createToolbarTabs(document, prefix, name, true, (id, pointer) => {
    onSelect(id);
    const reduce = document.defaultView?.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    scrollTo(id, pointer && !reduce);
  }, true);

  function scrollTo(id: string, smooth = false): void {
    const section = sections.get(id);
    if (!section) return;
    const top = section.element.offsetTop;
    if (smooth) tabs.body.scrollTo({ top, behavior: 'smooth' });
    else tabs.body.scrollTop = top;
  }

  tabs.body.addEventListener('scroll', () => {
    const edge = tabs.body.getBoundingClientRect().top;
    const active = Array.from(sections).find(([, { element }]) => element.getBoundingClientRect().bottom > edge + 1);
    if (!active || active[0] === tabs.selected) return;
    tabs.select(active[0]);
    onSelect(active[0]);
  });

  return {
    update<T extends { id: string; label: string }>(
      parent: HTMLElement, categories: readonly T[], preferred: string, render: (items: HTMLElement, category: T) => void,
    ): string {
      const previous = tabs.selected;
      const previousTop = sections.get(previous)?.element.offsetTop;
      tabs.update(categories, preferred);
      sections = new Map(categories.map((category) => {
        const { id, label } = category;
        let section = sections.get(id);
        if (!section) {
          const element = document.createElement('section');
          element.className = 'fx-toolbar__scroll-category';
          element.id = prefix + '-' + id + '-body';
          element.setAttribute('role', 'tabpanel');
          element.setAttribute('aria-labelledby', prefix + '-' + id);
          const heading = document.createElement('h3');
          heading.className = 'fx-toolbar__scroll-heading fx-toolbar__panel-title';
          const items = document.createElement('div');
          items.className = 'fx-toolbar__items';
          element.append(heading, items);
          section = { element, heading, items };
        }
        section.heading.textContent = label;
        render(section.items, category);
        return [id, section];
      }));
      orderChildren(tabs.body, Array.from(sections.values(), ({ element }) => element));
      orderChildren(parent, [tabs.element]);
      if (previous !== tabs.selected || previousTop !== sections.get(tabs.selected)?.element.offsetTop) {
        scrollTo(tabs.selected);
      }
      return tabs.selected;
    },
    scope: (id = tabs.selected) => sections.get(id)?.element,
    focus(id = tabs.selected) {
      if (id !== tabs.selected) {
        tabs.select(id);
        onSelect(id);
      }
      tabs.focus();
      scrollTo(id);
    },
  };
}

export function createMore({
  root, messages, presetPanel, getSnapshot, render, updatePanelStops, renderNode, renderItem, quickSymbolWindow,
}: MoreOptions) {
  const document = root.ownerDocument;
  let mountedPresets: ReturnType<NonNullable<typeof presetPanel>['mount']> | undefined;
  let moreGallery: ReturnType<typeof createCategoryGallery> | undefined;
  let symbolGallery: ReturnType<typeof createCategoryGallery> | undefined;
  let inlineSymbolTabs: ToolbarTabs | undefined;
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

  function renderSymbolContent(
    parent: HTMLElement, snapshot: ToolbarViewSnapshot, itemById: ReadonlyMap<string, ToolbarViewItem>, seen: Set<string>,
  ): void {
    symbolGallery ??= createCategoryGallery(document, root.id + '-symbol', messages.symbols, (id) => {
      symbolSelection = id;
      updatePanelStops();
    });
    symbolSelection = symbolGallery.update(parent, snapshot.symbolPicker?.tabs ?? [], symbolSelection, (items, tab) => {
      orderChildren(items, symbolButtons(tab.ids, itemById, seen, 'symbol:' + tab.id));
    });
  }

  function renderFoldedSymbols(
    parent: HTMLElement, snapshot: ToolbarViewSnapshot, itemById: ReadonlyMap<string, ToolbarViewItem>, seen: Set<string>,
  ): void {
    const tabs = snapshot.symbolPicker?.tabs ?? [];
    const view = inlineSymbolTabs ??= createToolbarTabs(document, root.id + '-symbol', messages.symbols, false, (id) => {
      symbolSelection = id;
      render(getSnapshot());
    });
    view.update(tabs, symbolSelection);
    symbolSelection = view.selected;
    view.body.classList.add('fx-toolbar__items');
    const tab = tabs.find(({ id }) => id === view.selected);
    orderChildren(view.body, symbolButtons(tab?.ids ?? [], itemById, seen, 'symbol'));
    const quick = quickSymbolWindow(snapshot, itemById, seen);
    orderChildren(parent, [quick, view.element]);
  }

  function renderMoreContent(
    panel: Panel, snapshot: ToolbarViewSnapshot, itemById: ReadonlyMap<string, ToolbarViewItem>,
    seen: Set<string>, overflow: readonly RibbonUnit[],
  ): void {
    if (!overflow.some(({ kind }) => kind === 'presets') && mountedPresets) {
      mountedPresets.dispose();
      mountedPresets = undefined;
    }
    if (!overflow.some(({ kind }) => kind === 'symbols')) inlineSymbolTabs = undefined;
    moreGallery ??= createCategoryGallery(document, root.id + '-overflow', messages.more, (id) => {
      moreSelection = id;
      updatePanelStops();
    });
    const categories = overflow.map((unit) => ({ id: unit.key, label: unit.label, unit }));
    moreSelection = moreGallery.update(panel.items, categories, moreSelection, (items, { unit }) => {
      if (unit.kind === 'presets') renderPresetContent(items);
      else if (unit.kind === 'symbols') renderFoldedSymbols(items, snapshot, itemById, seen);
      else if (unit.node) {
        const nodes = 'type' in unit.node ? unit.node.children : [unit.node];
        orderChildren(items, nodes.map((node) => renderNode(node, 'more:' + unit.key, seen)));
      }
    });
  }

  function close(): void {
    mountedPresets?.dispose();
    mountedPresets = undefined;
    moreGallery = undefined;
    symbolGallery = undefined;
    inlineSymbolTabs = undefined;
  }

  function scope(panel: Panel | undefined): HTMLElement | undefined {
    if (panel?.special === 'more') return moreGallery?.scope();
    if (panel?.special === 'symbols') return symbolGallery?.scope();
    return panel?.element;
  }

  function focus(panel: Panel): void {
    if (panel.special === 'more') moreGallery?.focus();
    else if (panel.special === 'symbols') symbolGallery?.focus();
    else if (panel.special === 'presets') mountedPresets?.focus();
  }

  function handleEscape(panel: Panel, target: EventTarget | null): boolean {
    const node = target as Node;
    if (panel.special === 'presets') return mountedPresets?.escape() ?? false;
    if (panel.special !== 'more' || !moreGallery) return false;
    const nested = ['presets', 'symbols'].find((id) => moreGallery?.scope(id)?.contains(node));
    if (nested) {
      if (nested === 'presets' && mountedPresets?.escape()) return true;
      moreGallery.focus(nested);
      return true;
    }
    return false;
  }

  return {
    close, focus, handleEscape, renderMoreContent, renderPresetContent, renderSymbolContent, scope,
    getSelection: () => moreSelection,
    setSelection: (key: string) => { moreSelection = key; },
  };
}
