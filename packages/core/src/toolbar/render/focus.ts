import type { Control, Panel } from './types';

interface FocusOptions {
  readonly container: HTMLElement;
  readonly root: HTMLElement;
  readonly strip: HTMLElement;
  readonly adaptive: boolean;
  readonly controls: Map<string, Control>;
  readonly byButton: WeakMap<Element, Control>;
  readonly listenerOptions: AddEventListenerOptions;
  getOpenPanel(): Panel | undefined;
  getTooltipControl(): Control | undefined;
  panelScope(): HTMLElement | undefined;
  showTooltip(control: Control): void;
  hideTooltip(): void;
  closePanel(restore: boolean): void;
  pageQuickSymbols(delta: number, control: Control): void;
  handlePanelEscape(panel: Panel, target: EventTarget | null): boolean;
}

export function visible(control: Control): boolean {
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

export function createFocus({
  container, root, strip, adaptive, controls, byButton, listenerOptions, getOpenPanel,
  getTooltipControl, panelScope, showTooltip, hideTooltip, closePanel, pageQuickSymbols, handlePanelEscape,
}: FocusOptions) {
  const document = root.ownerDocument;
  const win = document.defaultView;
  let mainStop: Control | undefined;
  let panelStop: Control | undefined;
  let composingTarget: Node | null = null;
  let focusTimer: number | undefined;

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
    const openPanel = getOpenPanel();
    const inline = !openPanel || openPanel.special !== undefined;
    for (const control of controls.values()) {
      control.button.tabIndex = control === panelStop || (inline && control === mainStop) ? 0 : -1;
    }
  }

  function focusControl(control?: Control): void {
    if (!control) return;
    control.button.focus({ preventScroll: true });
    const panel = getOpenPanel()?.element;
    if (panel?.contains(control.button)) {
      const item = control.button.getBoundingClientRect();
      const gallery = control.button.closest<HTMLElement>('.fx-toolbar__tabs--scroll > .fx-toolbar__tab-body');
      const scroller = gallery ?? panel;
      const frame = scroller.getBoundingClientRect();
      const heading = gallery && control.button.closest('.fx-toolbar__scroll-category')
        ?.querySelector('.fx-toolbar__scroll-heading');
      const top = frame.top + (heading?.getBoundingClientRect().height ?? 0);
      if (item.bottom > frame.bottom - 3) scroller.scrollTop += item.bottom - frame.bottom + 3;
      if (item.top < top + 3) scroller.scrollTop -= top - item.top + 3;
    }
  }

  function belongsToToolbar(target: EventTarget | null): boolean {
    const node = target as Node | null;
    const owner = container.closest('dialog') ?? container.closest('.formula-editor') ?? root;
    return !!node && owner.contains(node);
  }

  function bind(): void {
    root.addEventListener('focusin', (event) => {
      const control = controlAt(event.target);
      if (!control) return;
      if (control.available) {
        if (getOpenPanel()?.element.contains(control.button)) panelStop = control;
        else mainStop = control;
      }
      updateStops();
      if (control.button.matches(':focus-visible')) showTooltip(control);
    }, listenerOptions);

    root.addEventListener('focusout', (event) => {
      const tooltipFor = getTooltipControl();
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
      if (control && control === getTooltipControl() && controlAt(event.relatedTarget) !== control &&
        !control.button.matches(':focus-visible')) hideTooltip();
    }, listenerOptions);

    root.addEventListener('keydown', (event) => {
      if (event.isComposing || event.altKey || event.ctrlKey || event.metaKey) return;
      const control = controlAt(event.target);
      if (!control) return;
      const openPanel = getOpenPanel();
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
      const openPanel = getOpenPanel();
      if (!openPanel || event.key !== 'Escape' || event.isComposing || composingTarget?.isConnected) return;
      if (!belongsToToolbar(event.target)) return;
      event.preventDefault();
      event.stopPropagation();
      if (!handlePanelEscape(openPanel, event.target)) closePanel(true);
    }, capture);

  }

  return {
    bind, controlAt, controlsIn, focusControl, updateStops,
    setMainStop: (control: Control) => { mainStop = control; },
    resetPanelStop: () => { panelStop = undefined; },
    getPanelStop: () => panelStop,
    dispose: () => { if (focusTimer !== undefined) win?.clearTimeout(focusTimer); },
  };
}
