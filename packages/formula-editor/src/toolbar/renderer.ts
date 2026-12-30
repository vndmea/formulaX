import { TOOLBAR_CSS } from './renderer-style';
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
    rejected: 'This action cannot be applied here.',
    failed: 'The formula action failed.',
  },
  zh_CN: {
    name: '公式工具栏',
    reset: '重置常用项',
    rejected: '当前选区无法执行此操作。',
    failed: '公式操作失败。',
  },
};

const SVG_NS = 'http://www.w3.org/2000/svg';
const instanceCounts = new WeakMap<Document, number>();
const PALETTE_CAPTIONS = new Map([
  ['Fractions and roots', 'Frac.'],
  ['Delimiters', 'Fences'],
  ['Large operators', 'Large ops'],
  ['Functions', 'Funcs.'],
  ['Matrices and cases', 'Matrix'],
  ['Multiline', 'Lines'],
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
  icon?: ToolbarViewItem['icon'];
  activate(): void;
}

interface Panel {
  element: HTMLDivElement;
  heading: HTMLDivElement;
  items: HTMLDivElement;
  trigger: Control;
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

export function createDefaultToolbarRenderer(locale: ToolbarLocale): ToolbarRenderer {
  const messages = MESSAGES[locale];
  return (context) => renderToolbar(context, messages);
}

function renderToolbar(context: ToolbarRendererContext, messages: typeof MESSAGES.en): () => void {
  const { container, signal } = context;
  const document = container.ownerDocument;
  const win = document.defaultView;
  const localLifecycle = new (win?.AbortController ?? AbortController)();
  const listenerOptions = { signal: localLifecycle.signal };
  const style = document.createElement('style');
  style.textContent = TOOLBAR_CSS;
  const root = document.createElement('div');
  root.className = 'fx-toolbar';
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
    return controlsIn(root).filter(({ button }) => !button.closest('.fx-toolbar__panel'));
  }

  function updateStops(): void {
    const eligible = mainControls().filter((control) => control.available);
    if (!mainStop || !eligible.includes(mainStop)) mainStop = eligible[0];
    const inside = openPanel ? controlsIn(openPanel.element).filter((control) => control.available) : [];
    if (!panelStop || !inside.includes(panelStop)) panelStop = inside[0];
    const stop = panelStop ?? mainStop;
    for (const control of controls.values()) control.button.tabIndex = control === stop ? 0 : -1;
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
    if (openPanel) placeLayer(openPanel.element, openPanel.trigger.button, { ideal: 328, maximum: true });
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
    reveal(panel.element);
    reposition();
    updateStops();
    focusControl(panelStop ?? panel.trigger);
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
      } else if (result.status === 'failed') {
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
    button.addEventListener('click', () => {
      if (control.available) control.activate();
    }, listenerOptions);
    button.addEventListener('pointerdown', (event) => {
      if (!control.available) event.preventDefault();
    }, listenerOptions);
    return control;
  }

  function updateButton(
    control: Control,
    label: string,
    hint: string,
    icon: ToolbarViewItem['icon'],
    caption?: string,
  ): void {
    if (control.label === label && control.tooltip === hint && control.icon === icon) return;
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
    orderChildren(panel.items, palette.children.map((node) => renderNode(node, key, seen)));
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

  function render(snapshot: ToolbarViewSnapshot): void {
    const previouslyFocused = controlAt(document.activeElement);
    const previousOrder = controlsIn(root);
    const previousIndex = previouslyFocused ? previousOrder.indexOf(previouslyFocused) : -1;
    const seen = new Set<string>();
    const sections = snapshot.sections.map((section) => renderSection(section, seen));
    orderChildren(root, [...sections, status, tooltip]);
    root.hidden = sections.length === 0;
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

    if (previouslyFocused && previousIndex !== -1) {
      if (root.contains(previouslyFocused.button) && visible(previouslyFocused)) {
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
      const candidates = (inPanel ? controlsIn(openPanel!.element) : mainControls())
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
