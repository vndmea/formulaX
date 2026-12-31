import { fitToolbar } from '../fit';
import type { ToolbarFit } from '../fit';
import type { ToolbarRendererContext, ToolbarViewGroup, ToolbarViewItem, ToolbarViewSnapshot } from '../types';
import { orderChildren } from './controls';
import { resetIcon } from './icons';
import type { createMore } from './more';
import type { createPalette } from './palette';
import type { Buttons, Messages, Panel, RibbonUnit, ToolbarSection, ViewNode } from './types';

interface RibbonOptions {
  readonly root: HTMLElement;
  readonly strip: HTMLElement;
  readonly measurement: HTMLElement;
  readonly measurementRail: HTMLElement;
  readonly status: HTMLElement;
  readonly tooltip: HTMLElement;
  readonly layoutNodes: Map<string, HTMLElement>;
  readonly messages: Messages;
  readonly buttons: Buttons;
  readonly palette: ReturnType<typeof createPalette>;
  readonly panelContent: ReturnType<typeof createMore>;
  readonly hasPresets: boolean;
  getOpenPanel(): Panel | undefined;
  closePanel(restore: boolean): void;
  getSnapshot: ToolbarRendererContext['getSnapshot'];
  resetFrequent: ToolbarRendererContext['resetFrequent'];
  render(snapshot: ToolbarViewSnapshot): void;
  isDisposed(): boolean;
}

export function createRibbon({
  root, strip, measurement, measurementRail, status, tooltip, layoutNodes, messages,
  buttons, palette, panelContent, hasPresets, getOpenPanel, closePanel, getSnapshot,
  resetFrequent, render, isDisposed,
}: RibbonOptions) {
  const document = root.ownerDocument;
  const win = document.defaultView;
  const { buttonFor, updateButton, renderItem } = buttons;
  const { renderPanel, specialPanel, quickSymbolWindow } = palette;
  let units: RibbonUnit[] = [];
  let overflow: RibbonUnit[] = [];
  let fit: ToolbarFit = { count: 0, presets: false, history: false, symbols: 'more', more: true };
  let measureFrame: number | undefined;
  let measurementsKey: string | undefined;

  function renderGroup(group: ToolbarViewGroup, key: string, seen: Set<string>): HTMLElement {
    let holder = layoutNodes.get(key);
    if (!holder) {
      holder = document.createElement('div');
      holder.className = 'fx-toolbar__group';
      holder.dataset.fxToolbarGroup = group.id;
      holder.setAttribute('role', 'group');
      const label = document.createElement('div');
      label.className = 'fx-toolbar__group-label';
      label.setAttribute('aria-hidden', 'true');
      const items = document.createElement('div');
      items.className = 'fx-toolbar__group-items';
      holder.append(label, items);
      layoutNodes.set(key, holder);
    }
    const [label, items] = Array.from(holder.children) as HTMLElement[];
    holder.setAttribute('aria-label', group.label ?? group.id);
    label.hidden = !group.label;
    label.textContent = group.label ?? '';
    orderChildren(items, group.children.map((node) => renderNode(node, key, seen)));
    return holder;
  }

  function renderNode(node: ViewNode, parentKey: string, seen: Set<string>): HTMLElement {
    const kind = 'type' in node ? node.type : 'item';
    const key = parentKey + '/' + kind + ':' + node.id;
    seen.add(key);
    if (!('type' in node)) return renderItem(node, key);
    return node.type === 'palette' ? renderPanel(node, key, seen) : renderGroup(node, key, seen);
  }

  function renderSection(section: ToolbarSection, seen: Set<string>): HTMLElement {
    const key = section.id;
    seen.add(key);
    let holder = layoutNodes.get(key);
    if (!holder) {
      holder = document.createElement('section');
      holder.className = 'fx-toolbar__section';
      holder.dataset.fxToolbarSection = section.id;
      holder.setAttribute('role', 'group');
      const heading = document.createElement('div');
      heading.className = 'fx-toolbar__heading';
      heading.setAttribute('aria-hidden', 'true');
      const items = document.createElement('div');
      items.className = 'fx-toolbar__items';
      holder.append(heading, items);
      layoutNodes.set(key, holder);
    }
    const [heading, items] = Array.from(holder.children) as HTMLElement[];
    holder.setAttribute('aria-label', section.label);
    heading.textContent = section.label;
    const rendered = section.children.map((child) => renderNode(child, key, seen));
    if (section.id === 'frequent') {
      const resetKey = key + '/reset';
      seen.add(resetKey);
      const reset = buttonFor(resetKey, () => () => resetFrequent());
      reset.button.classList.add('fx-toolbar__button--reset');
      updateButton(reset, messages.reset, messages.reset, resetIcon);
      if (reset.button.parentElement !== holder) holder.append(reset.button);
    }
    orderChildren(items, rendered);
    return holder;
  }

  function ribbonUnit(key: string, kind: RibbonUnit['kind'], label: string, seen: Set<string>, node?: ViewNode): RibbonUnit {
    const address = 'unit:' + key;
    seen.add(address);
    let element = layoutNodes.get(address);
    if (!element) {
      element = document.createElement('div');
      element.className = 'fx-toolbar__unit';
      element.dataset.fxToolbarUnit = key;
      element.dataset.fxToolbarSection = kind;
      layoutNodes.set(address, element);
    }
    return { key, kind, label, element, node };
  }

  function measure(): void {
    measureFrame = undefined;
    if (isDisposed() || !strip.isConnected) return;
    const width = strip.getBoundingClientRect().width;
    if (!width) return;
    const scale = win?.devicePixelRatio || 1;
    const pixels = (value: string | undefined) => Number.parseFloat(value ?? '') || 0;
    const gap = Math.ceil(pixels(win?.getComputedStyle(strip).columnGap) * scale);
    const sizes = new Map(Array.from(measurementRail.children, (cell) => {
      const style = win?.getComputedStyle(cell);
      const margins = pixels(style?.marginInlineStart) + pixels(style?.marginInlineEnd);
      return [(cell as HTMLElement).dataset.measure, Math.ceil((cell.getBoundingClientRect().width + margins) * scale)];
    }));
    const widths = units.filter(({ key, node }) => node && key !== 'g.history').map(({ key }) => sizes.get(key) ?? 0);
    const measured = fitToolbar(
      Math.floor(width * scale), gap, sizes.get('presets') ?? 0, sizes.get('g.history') ?? 0, sizes.get('symbols') ?? 0,
      sizes.get('symbol-button') ?? 0, sizes.get('more') ?? 0, widths,
    );
    if (measured.count === fit.count && measured.presets === fit.presets && measured.history === fit.history &&
      measured.symbols === fit.symbols &&
      measured.more === fit.more) return;
    fit = measured;
    render(getSnapshot());
  }

  function scheduleMeasure(): void {
    if (isDisposed() || measureFrame !== undefined) return;
    if (win?.requestAnimationFrame) measureFrame = win.requestAnimationFrame(measure);
    else measure();
  }

  function measureClone(source: HTMLElement, key: string): HTMLElement {
    const clone = source.cloneNode(true) as HTMLElement;
    clone.dataset.measure = key;
    for (const panel of Array.from(clone.querySelectorAll('.fx-toolbar__panel'))) panel.remove();
    for (const node of [clone, ...Array.from(clone.querySelectorAll('*'))]) {
      node.removeAttribute('id');
      node.removeAttribute('data-fx-toolbar-item');
      node.removeAttribute('data-fx-toolbar-palette');
      node.removeAttribute('data-fx-toolbar-section');
      node.removeAttribute('data-fx-toolbar-special');
      node.removeAttribute('aria-controls');
      node.removeAttribute('aria-describedby');
      node.removeAttribute('aria-expanded');
    }
    return clone;
  }

  function renderRibbon(snapshot: ToolbarViewSnapshot, seen: Set<string>): void {
    const itemById = new Map<string, ToolbarViewItem>();
    function collect(node: ViewNode): void {
      if ('type' in node) node.children.forEach(collect);
      else itemById.set(node.id, node);
    }
    snapshot.sections.forEach(({ children }) => children.forEach(collect));
    const templates = snapshot.sections.find(({ id }) => id === 'templates')?.children ?? [];
    const tools = snapshot.sections.find(({ id }) => id === 'tools')?.children ?? [];
    const hasSymbols = !!snapshot.symbolPicker?.tabs.length;
    const focused = document.activeElement;
    const openPanel = getOpenPanel();
    const moreSelection = panelContent.getSelection();
    const focusInPanel = !!openPanel?.element.contains(focused) ||
      openPanel?.trigger.button === focused;
    const previousMoreIndex = overflow.findIndex(({ key }) => key === moreSelection);
    const mainFocused = units.find(({ element }) => element.contains(focused));
    const preset = hasPresets ? specialPanel('presets', seen) : undefined;
    const symbols = hasSymbols ? specialPanel('symbols', seen) : undefined;
    const more = specialPanel('more', seen);
    units = [];
    if (preset) {
      const unit = ribbonUnit('presets', 'presets', messages.presets, seen);
      orderChildren(unit.element, [preset.trigger.button]);
      units.push(unit);
    }
    function addNodes(nodes: readonly ViewNode[], kind: 'templates' | 'tools'): void {
      for (const node of nodes) {
        const unit = ribbonUnit(node.id, kind, node.label ?? node.id, seen, node);
        orderChildren(unit.element, [renderNode(node, 'strip', seen)]);
        units.push(unit);
      }
    }
    const history = tools.find(({ id }) => id === 'g.history');
    if (history) addNodes([history], 'tools');
    let symbolUnit: RibbonUnit | undefined;
    if (symbols) {
      symbolUnit = ribbonUnit('symbols', 'symbols', messages.symbols, seen);
      symbols.trigger.button.classList.toggle('fx-toolbar__special--compact', fit.symbols === 'grid');
      const content = fit.symbols === 'grid'
        ? quickSymbolWindow(snapshot, itemById, seen, symbols.trigger.button)
        : symbols.trigger.button;
      orderChildren(symbolUnit.element, [content]);
      units.push(symbolUnit);
    }
    addNodes(templates, 'templates');
    addNodes(tools.filter((node) => node !== history), 'tools');
    const nextMeasurementsKey = units.map(({ key, label }) => key + ':' + label).join('|');
    if (measurementsKey !== nextMeasurementsKey) {
      measurementsKey = nextMeasurementsKey;
      const cells = units.map((unit) => {
        if (unit !== symbolUnit || !symbols || fit.symbols === 'grid') return measureClone(unit.element, unit.key);
        const wrapper = document.createElement('div');
        wrapper.className = unit.element.className;
        const quick = measureClone(quickSymbolWindow(snapshot, itemById, seen), '');
        const trigger = measureClone(symbols.trigger.button, '');
        trigger.classList.add('fx-toolbar__special--compact');
        quick.querySelector('.fx-toolbar__quick-controls')!.append(trigger);
        wrapper.append(quick);
        return measureClone(wrapper, unit.key);
      });
      if (symbols) {
        const wrapper = document.createElement('div');
        wrapper.className = symbolUnit!.element.className;
        const compact = measureClone(symbols.trigger.button, '');
        compact.classList.remove('fx-toolbar__special--compact');
        wrapper.append(compact);
        cells.push(measureClone(wrapper, 'symbol-button'));
      }
      cells.push(measureClone(more.trigger.button, 'more'));
      measurementRail.replaceChildren(...cells);
      scheduleMeasure();
    }
    let count = 0;
    const visibleUnits = units.filter(({ key, node }) => {
      if (key === 'g.history') return fit.history;
      if (node) return count++ < fit.count;
      return key === 'presets' ? fit.presets : fit.symbols !== 'more';
    });
    const visibleKeys = new Set(visibleUnits.map(({ key }) => key));
    overflow = units.filter(({ key }) => !visibleKeys.has(key));
    const showMore = overflow.length > 0;
    more.trigger.button.classList.toggle('fx-toolbar__special--compact', visibleUnits.length === 0);
    const activeMoved = openPanel === more && !overflow.some(({ key }) => key === moreSelection);
    const restored = activeMoved ? visibleUnits.find(({ key }) => key === moreSelection) : undefined;
    let transfer: HTMLElement | undefined;
    let focusMoreTab = false;
    if (openPanel === more && (!showMore || restored)) {
      closePanel(false);
      if (focusInPanel) transfer = restored?.element ?? visibleUnits.at(-1)?.element;
    } else if (openPanel === more && activeMoved && overflow.length) {
      panelContent.setSelection(overflow[Math.min(Math.max(previousMoreIndex, 0), overflow.length - 1)].key);
      focusMoreTab = focusInPanel;
      panelContent.clearMoreContent();
    } else if (openPanel && openPanel !== more &&
      !visibleUnits.some(({ element }) => element.contains(openPanel!.trigger.button))) {
      closePanel(false);
      if (focusInPanel && showMore) transfer = more.trigger.button;
    }
    if (mainFocused && !visibleKeys.has(mainFocused.key) && showMore) transfer = more.trigger.button;

    // Keep the focusable strip controls and their popup targets in the same dialog.
    orderChildren(root, [strip, measurement, ...(preset ? [preset.element] : []),
      ...(symbols ? [symbols.element] : []), more.element, status, tooltip]);
    orderChildren(strip, [...visibleUnits.map(({ element }) => element), ...(showMore ? [more.trigger.button] : [])]);
    root.hidden = units.length === 0;
    const shown = getOpenPanel();
    if (shown === more) panelContent.renderMoreContent(more, snapshot, itemById, seen, overflow);
    else if (preset && shown === preset) panelContent.renderPresetContent(preset.items);
    else if (symbols && shown === symbols) panelContent.renderSymbolContent(symbols.items, snapshot, itemById, seen);
    if (focusMoreTab) panelContent.focus(more);
    if (transfer) {
      const target = transfer.matches('button') ? transfer : transfer.querySelector<HTMLElement>('button');
      target?.focus({ preventScroll: true });
    }
  }

  return {
    renderNode, renderRibbon, renderSection, scheduleMeasure,
    dispose: () => { if (measureFrame !== undefined) win?.cancelAnimationFrame(measureFrame); },
  };
}
