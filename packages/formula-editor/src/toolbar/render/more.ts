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
  renderNode(node: ViewNode, parentKey: string, seen: Set<string>): HTMLElement;
  renderItem(item: ToolbarViewItem, key: string): HTMLButtonElement;
  quickSymbolWindow(
    snapshot: ToolbarViewSnapshot, itemById: ReadonlyMap<string, ToolbarViewItem>, seen: Set<string>,
  ): HTMLElement;
}

export function createMore({
  root, messages, presetPanel, getSnapshot, render, renderNode, renderItem, quickSymbolWindow,
}: MoreOptions) {
  const document = root.ownerDocument;
  let mountedPresets: ReturnType<NonNullable<typeof presetPanel>['mount']> | undefined;
  let moreTabs: ToolbarTabs | undefined;
  let symbolTabs: ToolbarTabs | undefined;
  let moreSelection = '';
  let symbolSelection = '';

  function renderPresetContent(parent: HTMLElement): void {
    if (!presetPanel) return;
    mountedPresets ??= presetPanel.mount();
    orderChildren(parent, [mountedPresets.element]);
  }

  function renderSymbolContent(
    parent: HTMLElement, snapshot: ToolbarViewSnapshot, itemById: ReadonlyMap<string, ToolbarViewItem>,
    seen: Set<string>, includeQuick = false,
  ): void {
    const tabs = snapshot.symbolPicker?.tabs ?? [];
    const view = symbolTabs ??= createToolbarTabs(document, root.id + '-symbol', messages.symbols, false, (id) => {
      symbolSelection = id;
      render(getSnapshot());
    });
    view.update(tabs, symbolSelection);
    symbolSelection = view.selected;
    view.body.classList.add('fx-toolbar__items');
    const tab = tabs.find(({ id }) => id === view.selected);
    const buttons = (tab?.ids ?? []).flatMap((id) => {
      const item = itemById.get(id);
      if (!item) return [];
      const key = 'symbol:' + id;
      seen.add(key);
      return [renderItem(item, key)];
    });
    orderChildren(view.body, buttons);
    const quick = includeQuick ? quickSymbolWindow(snapshot, itemById, seen) : undefined;
    orderChildren(parent, quick ? [quick, view.element] : [view.element]);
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
  }

  function scope(panel: Panel | undefined): HTMLElement | undefined {
    if (panel?.special === 'more') return moreTabs?.body;
    if (panel?.special === 'symbols') return symbolTabs?.body;
    return panel?.element;
  }

  function focus(panel: Panel): void {
    if (panel.special === 'more') moreTabs?.focus();
    else if (panel.special === 'symbols') symbolTabs?.focus();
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
