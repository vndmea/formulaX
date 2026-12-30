import type { FormulaEditorPluginReadContext } from '../browser';
import { fitToolbar } from './fit';
import type { ToolbarFit } from './fit';
import { createPresetPanel } from './preset-panel';
import { TOOLBAR_CSS } from './renderer-style';
import { createToolbarTabs } from './tabs';
import type { ToolbarTabs } from './tabs';
import type {
  ToolbarLocale,
  ToolbarRenderer,
  ToolbarRendererContext,
  ToolbarViewGroup,
  ToolbarViewItem,
  ToolbarViewPalette,
  ToolbarViewSnapshot,
} from './types';

const MESSAGES = {
  en: {
    name: 'Formula tools',
    reset: 'Reset frequent items',
    presets: 'Formula presets',
    presetsCaption: 'Presets',
    symbols: 'Symbols',
    previousSymbols: 'Previous symbols',
    nextSymbols: 'Next symbols',
    more: 'More',
    rejected: 'This action cannot be applied here.',
    failed: 'The formula action failed.',
  },
  zh_CN: {
    name: '公式工具栏',
    reset: '重置常用项',
    presets: '预设公式',
    presetsCaption: '预设',
    symbols: '符号',
    previousSymbols: '上一页符号',
    nextSymbols: '下一页符号',
    more: '更多',
    rejected: '当前选区无法执行此操作。',
    failed: '公式操作失败。',
  },
};

const QUICK_PAGE_SIZE = 12;
const QUICK_COLUMNS = 6;
const SVG_NS = 'http://www.w3.org/2000/svg';

function toolbarGlyph(document: Document, viewBox: string, pathData: string): SVGSVGElement {
  const svg = document.createElementNS(SVG_NS, 'svg');
  const path = document.createElementNS(SVG_NS, 'path');
  svg.setAttribute('viewBox', viewBox);
  path.setAttribute('d', pathData);
  path.setAttribute('fill', 'currentColor');
  svg.append(path);
  return svg;
}

const presetsIcon = (document: Document) => toolbarGlyph(document, '0 0 22 23',
  'M13.4 4.8c-.4-1-1.1-1.5-2-1.4-1.6.2-2.4 2.1-3 4.4L8 9.4h3.2l-.3 1H7.7L6 17c-.7 2.7-1.7 4-3.6 4.1' +
  '-.8 0-1.5-.4-1.5-1.1 0-.5.4-.9.9-.9.6 0 1 .4 1 1 .8-.3 1.2-1.2 1.7-3.3l1.6-6.4H3.8l.3-1h2.2l.4-1.4' +
  'c.9-3.6 2.5-5.6 5-5.6 1.3 0 2.5.6 2.6 1.4 0 .5-.4 1-.9 1Z' +
  'M11.6 12.1c.2-.5.8-.9 1.4-.9 1.2 0 1.8 1.6 2.3 3.4 1.2-2 2.5-3.5 4-3.5.8 0 1.3.5 1.2 1.2' +
  '-.1.5-.5.8-1 .8-.4 0-.8-.2-1-.6-.9.2-1.8 1.3-2.8 3l.4 1.6c.3 1.2.7 1.8 1.3 1.8.6 0 1.1-.5 1.5-1.1' +
  'l.6.4c-.7 1.1-1.7 1.9-2.7 1.9-1.1 0-1.8-.9-2.1-2.2l-.2-.9c-1 1.5-2.4 3.1-3.7 3.1' +
  '-.8 0-1.3-.5-1.2-1.1.1-.5.5-.8 1-.8.5 0 .8.2 1 .6.9-.4 1.8-1.5 2.5-2.8l-.4-1.6' +
  'c-.3-1.2-.6-1.7-1.2-1.7-.4 0-.7.3-1 .7l-.6-.3Z');
const previousSymbolsIcon = (document: Document) => toolbarGlyph(document, '0 0 12 12', 'M2 9 6 3l4 6Z');
const nextSymbolsIcon = (document: Document) => toolbarGlyph(document, '0 0 12 12', 'M2 3h8l-4 6Z');
const expandSymbolsIcon = (document: Document) => toolbarGlyph(document, '0 0 12 12',
  'M2 3h8v1.25H2Z M2.5 5.25h7L6 9Z');

const instanceCounts = new WeakMap<Document, number>();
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

type ViewNode = ToolbarViewItem | ToolbarViewGroup | ToolbarViewPalette;
type ToolbarSection = ToolbarViewSnapshot['sections'][number];

interface Control {
  button: HTMLButtonElement;
  panel?: Panel;
  available: boolean;
  label?: string;
  tooltip?: string;
  caption?: string;
  icon?: ToolbarViewItem['icon'];
  activate(): void;
}

interface Panel {
  element: HTMLDivElement;
  heading: HTMLDivElement;
  items: HTMLDivElement;
  trigger: Control;
  special?: 'presets' | 'symbols' | 'more';
}

interface RibbonUnit {
  key: string;
  label: string;
  element: HTMLElement;
  kind: 'templates' | 'tools' | 'presets' | 'symbols';
  node?: ViewNode;
}

interface Frame {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

function instanceId(document: Document): string {
  let next = instanceCounts.get(document) ?? 0;
  do {
    next += 1;
  } while (document.getElementById('fx-toolbar-' + next));
  instanceCounts.set(document, next);
  return 'fx-toolbar-' + next;
}

function orderChildren(parent: HTMLElement, expected: readonly HTMLElement[]): void {
  const kept = new Set(expected);
  for (const child of Array.from(parent.children)) {
    if (!kept.has(child as HTMLElement)) child.remove();
  }
  expected.forEach((child, index) => {
    if (parent.children[index] !== child) parent.insertBefore(child, parent.children[index] ?? null);
  });
}

function visible(control: Control): boolean {
  return !control.button.closest('[hidden]');
}

function point(control: Control): { x: number; y: number } {
  const bounds = control.button.getBoundingClientRect();
  return { x: bounds.left + bounds.width / 2, y: bounds.top + bounds.height / 2 };
}

function nextControl(controls: readonly Control[], current: Control, key: string): Control | undefined {
  if (!controls.length) return undefined;
  switch (key) {
    case 'Home': return controls[0];
    case 'End': return controls[controls.length - 1];
    case 'ArrowLeft':
    case 'ArrowRight': {
      const direction = key === 'ArrowLeft' ? -1 : 1;
      const index = controls.indexOf(current);
      if (index < 0) return direction < 0 ? controls[controls.length - 1] : controls[0];
      return controls[(index + direction + controls.length) % controls.length];
    }
    case 'ArrowUp':
    case 'ArrowDown': {
      const direction = key === 'ArrowUp' ? -1 : 1;
      const origin = point(current);
      const positions = controls.map((control) => ({ control, ...point(control) }));
      const side = positions.filter(({ y }) => (y - origin.y) * direction > 8);
      const nearestRow = direction > 0 ? Math.min : Math.max;
      const candidates = side.length ? side : positions;
      const row = nearestRow(...candidates.map(({ y }) => y));
      return candidates.filter(({ y }) => Math.abs(y - row) <= 8)
        .sort((left, right) => Math.abs(left.x - origin.x) - Math.abs(right.x - origin.x))[0]?.control;
    }
    default: return undefined;
  }
}

function frameFor(anchor: HTMLElement): Frame {
  const { ownerDocument } = anchor;
  const win = ownerDocument.defaultView;
  const viewport = win?.visualViewport;
  const left = viewport?.offsetLeft ?? 0;
  const top = viewport?.offsetTop ?? 0;
  const frame = {
    left,
    top,
    right: left + (viewport?.width ?? win?.innerWidth ?? ownerDocument.documentElement.clientWidth),
    bottom: top + (viewport?.height ?? win?.innerHeight ?? ownerDocument.documentElement.clientHeight),
  };
  const bounds = anchor.closest('dialog[open]')?.getBoundingClientRect();
  if (bounds && bounds.width && bounds.height) {
    frame.left = Math.max(frame.left, bounds.left);
    frame.top = Math.max(frame.top, bounds.top);
    frame.right = Math.min(frame.right, bounds.right);
    frame.bottom = Math.min(frame.bottom, bounds.bottom);
  }
  return frame;
}

function placeLayer(layer: HTMLElement, anchor: HTMLElement, widths: { ideal: number; maximum: boolean }): void {
  const frame = frameFor(anchor);
  const bounds = anchor.getBoundingClientRect();
  const margin = 6;
  const width = Math.max(0, Math.min(widths.ideal, frame.right - frame.left - margin * 2));
  layer.style.maxWidth = width + 'px';
  if (widths.maximum) layer.style.width = width + 'px';
  const layerBounds = layer.getBoundingClientRect();
  const naturalHeight = widths.maximum
    ? layer.scrollHeight + layer.offsetHeight - layer.clientHeight
    : Math.ceil(layerBounds.height);
  const fittedWidth = Math.ceil(layerBounds.width);
  const below = Math.max(0, frame.bottom - bounds.bottom - margin * 2);
  const above = Math.max(0, bounds.top - frame.top - margin * 2);
  const opensAbove = naturalHeight > below && above > below;
  const available = opensAbove ? above : below;
  if (widths.maximum) layer.style.maxHeight = available + 'px';
  const height = widths.maximum ? Math.min(naturalHeight, available) : naturalHeight;
  const latestLeft = Math.max(frame.left + margin, frame.right - fittedWidth - margin);
  layer.style.left = Math.min(Math.max(bounds.left, frame.left + margin), latestLeft) + 'px';
  layer.style.top = Math.max(frame.top + margin, opensAbove ? bounds.top - height - margin : bounds.bottom + margin) + 'px';
}

function reveal(layer: HTMLElement): void {
  layer.hidden = false;
  if (!layer.showPopover) return;
  layer.setAttribute('popover', 'manual');
  try {
    layer.showPopover();
  } catch {
    layer.removeAttribute('popover');
  }
}

function conceal(layer: HTMLElement): void {
  if (layer.hasAttribute('popover')) {
    if (layer.isConnected && layer.matches(':popover-open')) layer.hidePopover();
    layer.removeAttribute('popover');
  }
  layer.hidden = true;
}

export function createDefaultToolbarRenderer(
  locale: ToolbarLocale, adaptive: boolean, read?: FormulaEditorPluginReadContext,
): ToolbarRenderer {
  return (context) => renderToolbar(context, locale, adaptive, read);
}

function renderToolbar(
  context: ToolbarRendererContext,
  locale: ToolbarLocale,
  adaptive: boolean,
  read?: FormulaEditorPluginReadContext,
): () => void {
  const messages = MESSAGES[locale];
  const { container, signal } = context;
  const document = container.ownerDocument;
  const win = document.defaultView;
  const localLifecycle = new (win?.AbortController ?? AbortController)();
  const listenerOptions = { signal: localLifecycle.signal };
  const style = document.createElement('style');
  style.textContent = TOOLBAR_CSS;
  const root = document.createElement('div');
  root.className = 'fx-toolbar';
  if (adaptive) root.classList.add('fx-toolbar--adaptive');
  root.id = instanceId(document);
  root.setAttribute('role', 'toolbar');
  root.setAttribute('aria-label', messages.name);

  const status = document.createElement('div');
  status.className = 'fx-toolbar__status';
  status.setAttribute('role', 'status');
  status.setAttribute('aria-live', 'polite');
  status.setAttribute('aria-atomic', 'true');

  const tooltip = document.createElement('div');
  tooltip.className = 'fx-toolbar__tooltip';
  tooltip.id = root.id + '-hint';
  tooltip.setAttribute('role', 'tooltip');
  tooltip.hidden = true;

  const strip = document.createElement('div');
  strip.className = 'fx-toolbar__strip';
  const measurement = document.createElement('div');
  measurement.className = 'fx-toolbar__measurement';
  measurement.inert = true;
  measurement.setAttribute('aria-hidden', 'true');
  const measurementRail = document.createElement('div');
  measurementRail.className = 'fx-toolbar__strip';
  measurement.append(measurementRail);
  const presetPanel = context.presets ? createPresetPanel(
    document, context.presets, locale, read,
    () => { closePanel(false); context.focusEditor(); },
  ) : undefined;
  let mountedPresets: ReturnType<NonNullable<typeof presetPanel>['mount']> | undefined;
  let moreTabs: ToolbarTabs | undefined;
  let symbolTabs: ToolbarTabs | undefined;
  let moreSelection = '';
  let symbolSelection = '';
  let quickPage = 0;
  let units: RibbonUnit[] = [];
  let overflow: RibbonUnit[] = [];
  let fit: ToolbarFit = { count: 0, presets: false, history: false, symbols: 'more', more: true };
  let measureFrame: number | undefined;
  let measurementsKey: string | undefined;
  let resizeObserver: ResizeObserver | undefined;
  const layoutNodes = new Map<string, HTMLElement>();
  const controls = new Map<string, Control>();
  const byButton = new WeakMap<Element, Control>();
  const panels = new Map<string, Panel>();
  let nextId = 0;
  let mainStop: Control | undefined;
  let panelStop: Control | undefined;
  let openPanel: Panel | undefined;
  let tooltipFor: Control | undefined;
  let composingTarget: Node | null = null;
  let frameId: number | undefined;
  let focusTimer: number | undefined;
  let unsubscribe = () => {};
  let disposed = false;

  function controlAt(target: EventTarget | null): Control | undefined {
    const button = (target as Element | null)?.closest?.('button');
    return button ? byButton.get(button) : undefined;
  }

  function controlsIn(element: HTMLElement): Control[] {
    return Array.from(element.querySelectorAll('button'), (button) => byButton.get(button))
      .filter((control): control is Control => !!control && visible(control));
  }

  function mainControls(): Control[] {
    return controlsIn(adaptive ? strip : root).filter(({ button }) => !button.closest('.fx-toolbar__panel'));
  }

  function updateStops(): void {
    const eligible = mainControls().filter((control) => control.available);
    if (!mainStop || !eligible.includes(mainStop)) mainStop = eligible[0];
    const scope = panelScope();
    const inside = scope ? controlsIn(scope).filter((control) => control.available) : [];
    if (!panelStop || !inside.includes(panelStop)) panelStop = inside[0];
    for (const control of controls.values()) {
      const inline = !openPanel || openPanel.special !== undefined;
      control.button.tabIndex = control === panelStop || (inline && control === mainStop) ? 0 : -1;
    }
  }

  function panelScope(): HTMLElement | undefined {
    if (openPanel?.special === 'more') return moreTabs?.body;
    if (openPanel?.special === 'symbols') return symbolTabs?.body;
    return openPanel?.element;
  }

  function focusControl(control?: Control): void {
    if (!control) return;
    control.button.focus({ preventScroll: true });
    const panel = openPanel?.element;
    if (panel?.contains(control.button)) {
      const item = control.button.getBoundingClientRect();
      const frame = panel.getBoundingClientRect();
      if (item.bottom > frame.bottom - 3) panel.scrollTop += item.bottom - frame.bottom + 3;
      if (item.top < frame.top + 3) panel.scrollTop -= frame.top - item.top + 3;
    }
  }

  function hideTooltip(): void {
    if (!tooltipFor) return;
    tooltipFor.button.removeAttribute('aria-describedby');
    tooltipFor = undefined;
    conceal(tooltip);
  }

  function showTooltip(control: Control): void {
    if (tooltipFor === control) return;
    hideTooltip();
    if (!control.tooltip || !visible(control)) return;
    tooltipFor = control;
    control.button.setAttribute('aria-describedby', tooltip.id);
    tooltip.textContent = control.tooltip;
    reveal(tooltip);
    placeLayer(tooltip, control.button, { ideal: 230, maximum: false });
  }

  function reposition(): void {
    frameId = undefined;
    if (openPanel) {
      const width = openPanel.special === 'more' ? 510 : openPanel.special ? 425 : 328;
      placeLayer(openPanel.element, openPanel.trigger.button, { ideal: width, maximum: true });
    }
    if (tooltipFor) placeLayer(tooltip, tooltipFor.button, { ideal: 230, maximum: false });
  }

  function schedulePosition(): void {
    if (!openPanel && !tooltipFor) return;
    if (frameId !== undefined) return;
    if (win?.requestAnimationFrame) frameId = win.requestAnimationFrame(reposition);
    else reposition();
  }

  function closePanel(restore: boolean): void {
    const panel = openPanel;
    if (!panel) return;
    hideTooltip();
    openPanel = undefined;
    panelStop = undefined;
    panel.trigger.button.setAttribute('aria-expanded', 'false');
    conceal(panel.element);
    if (panel.special) {
      mountedPresets?.dispose();
      mountedPresets = undefined;
      moreTabs = undefined;
      symbolTabs = undefined;
    }
    panel.items.replaceChildren();
    if (restore) mainStop = panel.trigger;
    updateStops();
    if (restore) focusControl(panel.trigger);
  }

  function togglePanel(panel: Panel): void {
    if (openPanel === panel) {
      closePanel(true);
      return;
    }
    closePanel(false);
    hideTooltip();
    openPanel = panel;
    mainStop = panel.trigger;
    panel.trigger.button.setAttribute('aria-expanded', 'true');
    render(context.getSnapshot());
    reveal(panel.element);
    reposition();
    updateStops();
    if (panel.special === 'more') moreTabs?.focus();
    else if (panel.special === 'symbols') symbolTabs?.focus();
    else if (panel.special === 'presets') mountedPresets?.focus();
    else focusControl(panelStop ?? panel.trigger);
  }

  function runItem(id: string, control: Control): void {
    if (!control.available) return;
    const actionPanel = openPanel;
    status.textContent = '';
    void context.invoke(id).then((result) => {
      if (signal.aborted || disposed) return;
      if (result.status === 'applied') {
        if (openPanel === actionPanel) closePanel(false);
        context.focusEditor();
      } else if (result.status === 'rejected') {
        status.textContent = result.diagnostics?.[0]?.message ?? messages.rejected;
      } else if (result.status === 'failed' || result.status === 'noop' || result.status === 'unavailable') {
        status.textContent = messages.failed;
      }
    }).catch(() => {
      if (!signal.aborted && !disposed) status.textContent = messages.failed;
    });
  }

  function buttonFor(key: string, makeAction: (control: Control) => (() => void)): Control {
    const existing = controls.get(key);
    if (existing) return existing;
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'fx-toolbar__button';
    button.tabIndex = -1;
    const control: Control = { button, available: true, activate: () => {} };
    control.activate = makeAction(control);
    controls.set(key, control);
    byButton.set(button, control);

    return control;
  }

  function updateButton(
    control: Control,
    label: string,
    hint: string,
    icon: ToolbarViewItem['icon'],
    caption?: string,
  ): void {
    if (control.label === label && control.tooltip === hint && control.icon === icon && control.caption === caption) return;
    control.caption = caption;
    control.label = label;
    control.tooltip = hint;
    control.icon = icon;
    control.button.setAttribute('aria-label', label);
    const children: Node[] = [];
    if (icon) {
      const image = icon(document);
      image.setAttribute('aria-hidden', 'true');
      image.setAttribute('focusable', 'false');
      children.push(image);
    }
    const colorItem = control.button.dataset.fxToolbarItem?.startsWith('u.') &&
      ['black', 'red', 'blue', 'green', 'orange', 'purple'].includes(control.button.dataset.fxToolbarItem.slice(2));
    if (!icon || colorItem || caption !== undefined) {
      const text = document.createElement('span');
      text.className = 'fx-toolbar__button-label';
      text.textContent = caption ?? label;
      children.push(text);
    }
    if (caption !== undefined) {
      const chevron = document.createElement('span');
      chevron.setAttribute('aria-hidden', 'true');
      chevron.className = 'fx-toolbar__chevron';
      children.push(chevron);
    }
    control.button.replaceChildren(...children);
  }

  function renderItem(item: ToolbarViewItem, key: string): HTMLButtonElement {
    const control = buttonFor(key, (record) => () => runItem(item.id, record));
    control.button.dataset.fxToolbarItem = item.id;
    control.available = !item.disabled && !item.busy;
    control.button.setAttribute('aria-disabled', String(!control.available));
    control.button.setAttribute('aria-busy', String(item.busy));
    updateButton(control, item.label, item.tooltip ?? item.label, item.icon);
    return control.button;
  }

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
    if (openPanel === panel) {
      orderChildren(panel.items, palette.children.map((node) => renderNode(node, key, seen)));
    }
    return layoutNodes.get(key)!;
  }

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
      const reset = buttonFor(resetKey, () => () => context.resetFrequent());
      reset.button.classList.add('fx-toolbar__button--reset');
      updateButton(reset, messages.reset, messages.reset, resetIcon);
      if (reset.button.parentElement !== holder) holder.append(reset.button);
    }
    orderChildren(items, rendered);
    return holder;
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
    if (kind === 'presets') trigger.button.classList.add('fx-toolbar__button--palette');
    const icon = kind === 'presets' ? presetsIcon : kind === 'symbols' ? expandSymbolsIcon : undefined;
    updateButton(trigger, messages[kind], messages[kind], icon,
      kind === 'presets' ? messages.presetsCaption : messages[kind]);
    const panel = { element, trigger, heading, items, special: kind };
    panels.set(key, panel);
    return panel;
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

  function lastQuickPage(snapshot: ToolbarViewSnapshot): number {
    return Math.max(0, Math.ceil((snapshot.symbolPicker?.quickIds.length ?? 0) / QUICK_PAGE_SIZE) - 1);
  }

  function pageQuickSymbols(delta: number, source: Control): void {
    const snapshot = context.getSnapshot();
    const next = Math.min(lastQuickPage(snapshot), Math.max(0, quickPage + delta));
    if (quickPage === next) return;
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
      render(context.getSnapshot());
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
    panel: Panel, snapshot: ToolbarViewSnapshot, itemById: ReadonlyMap<string, ToolbarViewItem>, seen: Set<string>,
  ): void {
    const view = moreTabs ??= createToolbarTabs(document, root.id + '-overflow', messages.more, true, (id) => {
      mountedPresets?.dispose();
      mountedPresets = undefined;
      symbolTabs = undefined;
      moreSelection = id;
      render(context.getSnapshot());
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

  function measure(): void {
    measureFrame = undefined;
    if (disposed || !strip.isConnected) return;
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
    render(context.getSnapshot());
  }

  function scheduleMeasure(): void {
    if (disposed || measureFrame !== undefined) return;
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
    const focusInPanel = !!openPanel?.element.contains(focused) ||
      openPanel?.trigger.button === focused;
    const previousMoreIndex = overflow.findIndex(({ key }) => key === moreSelection);
    const mainFocused = units.find(({ element }) => element.contains(focused));
    const preset = presetPanel ? specialPanel('presets', seen) : undefined;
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
      moreSelection = overflow[Math.min(Math.max(previousMoreIndex, 0), overflow.length - 1)].key;
      focusMoreTab = focusInPanel;
      mountedPresets?.dispose();
      mountedPresets = undefined;
      symbolTabs = undefined;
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
    if (openPanel === more) renderMoreContent(more, snapshot, itemById, seen);
    else if (preset && openPanel === preset) renderPresetContent(preset.items);
    else if (symbols && openPanel === symbols) renderSymbolContent(symbols.items, snapshot, itemById, seen);
    if (focusMoreTab) moreTabs?.focus();
    if (transfer) {
      const target = transfer.matches('button') ? transfer : transfer.querySelector<HTMLElement>('button');
      target?.focus({ preventScroll: true });
    }
  }

  function render(snapshot: ToolbarViewSnapshot): void {
    const previouslyFocused = controlAt(document.activeElement);
    const previousOrder = controlsIn(root);
    const previousIndex = previouslyFocused ? previousOrder.indexOf(previouslyFocused) : -1;
    const seen = new Set<string>();
    if (adaptive) renderRibbon(snapshot, seen);
    else {
      const sections = snapshot.sections.map((section) => renderSection(section, seen));
      const presets = presetPanel ? specialPanel('presets', seen).trigger.button : undefined;
      const presetElement = presets ? panels.get('special:presets')?.element : undefined;
      orderChildren(root, [...(presets && presetElement ? [presets, presetElement] : []), ...sections, status, tooltip]);
      if (openPanel?.special === 'presets') renderPresetContent(openPanel.items);
      root.hidden = !presets && sections.length === 0;
    }
    for (const [key, control] of controls) {
      if (!seen.has(key)) {
        if (openPanel && control === openPanel.trigger) closePanel(false);
        controls.delete(key);
        byButton.delete(control.button);
      }
    }
    for (const key of layoutNodes.keys()) {
      if (!seen.has(key)) {
        layoutNodes.delete(key);
        panels.delete(key);
      }
    }
    updateStops();

    if (previouslyFocused && previousIndex !== -1 &&
      (document.activeElement === previouslyFocused.button || document.activeElement === document.body)) {
      if (root.contains(previouslyFocused.button) && visible(previouslyFocused) && !previouslyFocused.button.disabled) {
        if (previouslyFocused.button !== document.activeElement) focusControl(previouslyFocused);
      } else {
        const current = controlsIn(root);
        const nearest = current
          .map((control, index) => ({ control, distance: Math.abs(index - previousIndex) }))
          .filter(({ control }) => control.available).sort((first, second) => first.distance - second.distance)[0]?.control;
        if (nearest) focusControl(nearest);
        else context.focusEditor();
      }
    }
    schedulePosition();
  }

  function belongsToToolbar(target: EventTarget | null): boolean {
    const node = target as Node | null;
    const owner = container.closest('dialog') ?? container.closest('.formula-editor') ?? root;
    return !!node && owner.contains(node);
  }

  function destroy(): void {
    if (disposed) return;
    disposed = true;
    signal.removeEventListener('abort', destroy);
    localLifecycle.abort();
    unsubscribe();
    if (frameId !== undefined) win?.cancelAnimationFrame(frameId);
    if (measureFrame !== undefined) win?.cancelAnimationFrame(measureFrame);
    resizeObserver?.disconnect();
    if (focusTimer !== undefined) win?.clearTimeout(focusTimer);
    closePanel(false);
    hideTooltip();
    root.remove();
    style.remove();
    controls.clear();
    panels.clear();
    layoutNodes.clear();
  }

  try {
    container.append(style, root);
    render(context.getSnapshot());
    unsubscribe = context.subscribe(render);
    if (adaptive) {
      if (win?.ResizeObserver) {
        resizeObserver = new win.ResizeObserver(scheduleMeasure);
        resizeObserver.observe(strip);
        resizeObserver.observe(measurementRail);
      }
      win?.addEventListener('resize', scheduleMeasure, listenerOptions);
      document.fonts?.addEventListener('loadingdone', scheduleMeasure, listenerOptions);
      document.fonts?.addEventListener('loadingerror', scheduleMeasure, listenerOptions);
      void document.fonts?.ready.then(scheduleMeasure);
      scheduleMeasure();
    }
    root.addEventListener('click', (event) => {
      const control = controlAt(event.target);
      if (control?.available) control.activate();
    }, listenerOptions);
    root.addEventListener('pointerdown', (event) => {
      const control = controlAt(event.target);
      if (control && !control.available) event.preventDefault();
    }, listenerOptions);
    signal.addEventListener('abort', destroy, { once: true });
    if (signal.aborted) {
      destroy();
      return destroy;
    }

    root.addEventListener('focusin', (event) => {
      const control = controlAt(event.target);
      if (!control) return;
      if (control.available) {
        if (openPanel?.element.contains(control.button)) panelStop = control;
        else mainStop = control;
      }
      updateStops();
      if (control.button.matches(':focus-visible')) showTooltip(control);
    }, listenerOptions);

    root.addEventListener('focusout', (event) => {
      if (tooltipFor && controlAt(event.relatedTarget) !== tooltipFor &&
        !tooltipFor.button.matches(':hover')) hideTooltip();
      if (event.relatedTarget || focusTimer !== undefined) return;
      // Native pointer focus moves through body between focusout and focusin.
      // Check an unknown destination only after the browser finishes moving focus.
      focusTimer = win?.setTimeout(() => {
        focusTimer = undefined;
        if (!root.contains(document.activeElement)) closePanel(false);
      }, 0);
    }, listenerOptions);

    root.addEventListener('pointerover', (event) => {
      const control = controlAt(event.target);
      if (control && event.pointerType !== 'touch') showTooltip(control);
    }, listenerOptions);

    root.addEventListener('pointerout', (event) => {
      const control = controlAt(event.target);
      if (control && control === tooltipFor && controlAt(event.relatedTarget) !== control &&
        !control.button.matches(':focus-visible')) hideTooltip();
    }, listenerOptions);

    root.addEventListener('keydown', (event) => {
      if (event.isComposing || event.altKey || event.ctrlKey || event.metaKey) return;
      const control = controlAt(event.target);
      if (!control) return;
      const inPanel = openPanel && openPanel.element.contains(control.button);
      const grid = control.button.closest<HTMLElement>('.fx-toolbar__quick');
      const vertical = event.key === 'ArrowUp' || event.key === 'ArrowDown';
      if (grid && (event.key === 'PageUp' || event.key === 'PageDown')) {
        event.preventDefault();
        const { gridColumn, gridRow } = control.button.style;
        pageQuickSymbols(event.key === 'PageUp' ? -1 : 1, control);
        const available = controlsIn(grid).filter((entry) => entry.available);
        const sameSlot = available.find(({ button }) =>
          button.style.gridColumn === gridColumn && button.style.gridRow === gridRow);
        focusControl(sameSlot ?? available[0]);
        return;
      }
      const pager = control.button.closest<HTMLElement>('.fx-toolbar__quick-controls');
      if (pager && vertical) {
        const buttons = controlsIn(pager);
        const remaining = event.key === 'ArrowUp'
          ? buttons.slice(0, buttons.indexOf(control)).reverse()
          : buttons.slice(buttons.indexOf(control) + 1);
        event.preventDefault();
        focusControl(remaining.find((entry) => entry.available));
        return;
      }
      if (grid && vertical) {
        event.preventDefault();
        const column = Number(control.button.style.gridColumn);
        const row = control.button.style.gridRow === '1' ? '2' : '1';
        const nearest = controlsIn(grid).filter((entry) => entry.available && entry.button.style.gridRow === row)
          .sort((first, second) => Math.abs(Number(first.button.style.gridColumn) - column) -
            Math.abs(Number(second.button.style.gridColumn) - column))[0];
        focusControl(nearest);
        return;
      }
      const candidates = (inPanel ? controlsIn(panelScope() ?? openPanel!.element) : mainControls())
        .filter((entry) => entry.available);
      const next = nextControl(candidates, control, event.key);
      if (next) {
        event.preventDefault();
        focusControl(next);
      }
    }, listenerOptions);

    const capture = { ...listenerOptions, capture: true };
    document.addEventListener('pointerdown', (event) => {
      if (!root.contains(event.target as Node)) {
        closePanel(false);
        hideTooltip();
      }
    }, capture);

    document.addEventListener('focusin', (event) => {
      if (!root.contains(event.target as Node)) closePanel(false);
    }, capture);

    document.addEventListener('compositionstart', (event) => {
      composingTarget = event.target as Node | null;
    }, capture);

    document.addEventListener('compositionend', () => {
      composingTarget = null;
    }, capture);

    document.addEventListener('keydown', (event) => {
      if (!openPanel || event.key !== 'Escape' || event.isComposing || composingTarget?.isConnected) return;
      if (!belongsToToolbar(event.target)) return;
      event.preventDefault();
      event.stopPropagation();
      if (mountedPresets?.escape()) return;
      if (openPanel.special === 'more' && moreTabs &&
        ['presets', 'symbols'].includes(moreTabs.selected) && moreTabs.body.contains(event.target as Node)) {
        moreTabs.focus();
        return;
      }
      closePanel(true);
    }, capture);

    document.addEventListener('scroll', (event) => {
      if (openPanel?.element === event.target) {
        hideTooltip();
        return;
      }
      schedulePosition();
    }, capture);
    win?.addEventListener('resize', schedulePosition, listenerOptions);
    win?.visualViewport?.addEventListener('resize', schedulePosition, listenerOptions);
    win?.visualViewport?.addEventListener('scroll', schedulePosition, listenerOptions);
  } catch (error) {
    destroy();
    throw error;
  }

  return destroy;
}

function resetIcon(document: Document): SVGSVGElement {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  const arrow = document.createElementNS(SVG_NS, 'path');
  arrow.setAttribute('d', 'M6 10a6 6 0 1 1 1 7M6 6v4h4');
  arrow.setAttribute('fill', 'none');
  arrow.setAttribute('stroke', 'currentColor');
  arrow.setAttribute('stroke-width', '1.5');
  arrow.setAttribute('stroke-linecap', 'round');
  arrow.setAttribute('stroke-linejoin', 'round');
  svg.appendChild(arrow);
  return svg;
}
