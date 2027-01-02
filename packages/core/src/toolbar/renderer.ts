import type { FormulaEditorPluginReadContext } from '../browser/types';
import { createPresetPanel } from './preset-panel';
import { createButtons, instanceId, orderChildren } from './render/controls';
import { createFocus, visible } from './render/focus';
import { conceal, placeLayer, reveal } from './render/layer';
import { MESSAGES } from './render/messages';
import { createMore } from './render/more';
import { createPalette } from './render/palette';
import { createRibbon } from './render/ribbon';
import { TOOLBAR_CSS } from './render/style';
import type { Control, Panel, ViewNode } from './render/types';
import type { ToolbarLocale, ToolbarRenderer, ToolbarRendererContext, ToolbarViewSnapshot } from './types';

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
  let resizeObserver: ResizeObserver | undefined;
  const layoutNodes = new Map<string, HTMLElement>();
  const controls = new Map<string, Control>();
  const byButton = new WeakMap<Element, Control>();
  const panels = new Map<string, Panel>();
  let openPanel: Panel | undefined;
  let tooltipFor: Control | undefined;
  let frameId: number | undefined;
  let unsubscribe = () => {};
  let disposed = false;

  const buttons = createButtons(document, controls, byButton, runItem);
  const getOpenPanel = () => openPanel;
  const getSnapshot = () => context.getSnapshot();
  const renderNode = (node: ViewNode, key: string, seen: Set<string>): HTMLElement =>
    ribbon.renderNode(node, key, seen);
  const palette = createPalette({
    root, messages, buttons, panels, layoutNodes, getSnapshot, getOpenPanel,
    togglePanel, closePanel, render, renderNode,
    focusControl: (control) => focus.focusControl(control),
    controlAt: (target) => focus.controlAt(target),
  });
  const panelContent = createMore({
    root, messages, presetPanel, getSnapshot, render, renderNode,
    updatePanelStops: () => focus.updateStops(),
    renderItem: buttons.renderItem, quickSymbolWindow: palette.quickSymbolWindow,
  });
  const ribbon = createRibbon({
    root, strip, measurement, measurementRail, status, tooltip, layoutNodes, messages,
    buttons, palette, panelContent, hasPresets: !!presetPanel, getOpenPanel, closePanel,
    getSnapshot, resetFrequent: () => context.resetFrequent(), render, isDisposed: () => disposed,
  });
  const focus = createFocus({
    root, container, strip, adaptive, controls, byButton, listenerOptions, getOpenPanel,
    getTooltipControl: () => tooltipFor, panelScope: () => panelContent.scope(openPanel),
    showTooltip, hideTooltip, closePanel, pageQuickSymbols: palette.pageQuickSymbols,
    handlePanelEscape: panelContent.handleEscape,
  });
  const { controlAt, controlsIn, focusControl, updateStops } = focus;
  const { renderRibbon, renderSection, scheduleMeasure } = ribbon;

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
    const icon = control.available ? control.button.querySelector('svg') : null;
    if (icon) {
      const preview = icon.cloneNode(true) as SVGSVGElement;
      const bounds = icon.getBoundingClientRect();
      preview.classList.add('fx-toolbar__preview-icon');
      preview.style.inlineSize = Math.ceil(bounds.width * 1.45) + 'px';
      preview.style.blockSize = Math.ceil(bounds.height * 1.45) + 'px';
      tooltip.prepend(preview);
    }
    reveal(tooltip);
    placeLayer(tooltip, control.button, { ideal: 230, maximum: false });
  }

  function reposition(): void {
    frameId = undefined;
    if (openPanel) {
      const width = openPanel.special === 'more' ? 510 : openPanel.special ? 425 : 328;
      const trigger = openPanel.trigger.button;
      const alignWith = openPanel.special === 'symbols'
        ? trigger.closest<HTMLElement>('.fx-toolbar__quick-window') ?? trigger
        : trigger;
      placeLayer(openPanel.element, trigger, { ideal: width, maximum: true }, alignWith);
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
    focus.resetPanelStop();
    panel.trigger.button.setAttribute('aria-expanded', 'false');
    conceal(panel.element);
    if (panel.special) panelContent.close();
    panel.items.replaceChildren();
    if (restore) focus.setMainStop(panel.trigger);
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
    focus.setMainStop(panel.trigger);
    panel.trigger.button.setAttribute('aria-expanded', 'true');
    render(context.getSnapshot());
    reveal(panel.element);
    reposition();
    updateStops();
    if (panel.special) panelContent.focus(panel);
    else focusControl(focus.getPanelStop() ?? panel.trigger);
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

  function render(snapshot: ToolbarViewSnapshot): void {
    const previouslyFocused = controlAt(document.activeElement);
    const previousOrder = controlsIn(root);
    const previousIndex = previouslyFocused ? previousOrder.indexOf(previouslyFocused) : -1;
    const seen = new Set<string>();
    if (adaptive) renderRibbon(snapshot, seen);
    else {
      const sections = snapshot.sections.map((section) => renderSection(section, seen));
      const presets = presetPanel ? palette.specialPanel('presets', seen).trigger.button : undefined;
      const presetElement = presets ? panels.get('special:presets')?.element : undefined;
      orderChildren(root, [...(presets && presetElement ? [presets, presetElement] : []), ...sections, status, tooltip]);
      if (openPanel?.special === 'presets') panelContent.renderPresetContent(openPanel.items);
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

  function destroy(): void {
    if (disposed) return;
    disposed = true;
    signal.removeEventListener('abort', destroy);
    localLifecycle.abort();
    unsubscribe();
    if (frameId !== undefined) win?.cancelAnimationFrame(frameId);
    ribbon.dispose();
    resizeObserver?.disconnect();
    focus.dispose();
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

    focus.bind();

    const capture = { ...listenerOptions, capture: true };
    document.addEventListener('scroll', (event) => {
      if (openPanel?.element.contains(event.target as Node)) {
        if (tooltipFor?.button.matches(':focus-visible')) schedulePosition();
        else hideTooltip();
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
