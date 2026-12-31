
import type { FormulaNumberingEntry, FormulaNumberingError, FormulaNumberingLabel } from './core';
import type { FormulaNumberingCoordinator } from './coordinator';
import { onCoordinatorDestroy } from './coordinator';
import { reportNumberingError } from './calculate';

export interface FormulaRefContext {
  readonly id: string;
  readonly entry: FormulaNumberingEntry;
  readonly label: FormulaNumberingLabel;
}

export type FormulaRefFormatter = string | ((ctx: FormulaRefContext) => string);

export interface FormulaRefOptions {
  readonly formatRef?: FormulaRefFormatter;
  readonly onError?: (issue: FormulaNumberingError) => void;
}

export interface FormulaRefScanOptions extends FormulaRefOptions {
  readonly legacyType?: false | string;
}

export interface FormulaRefBinding {
  setTarget(id: string): void;
  destroy(): void;
}

export interface FormulaRefScanBinding {
  refresh(): void;
  destroy(): void;
}

const bindings = new WeakMap<HTMLSpanElement, FormulaRefBinding>();
const highlights = new WeakMap<HTMLElement, () => void>();

export function formatFormulaRef(entry: FormulaNumberingEntry | undefined, options: FormulaRefOptions = {}): string {
  const label = entry?.primary;
  if (!entry || !label) return '[??]';
  const value = label.kind === 'auto' ? String(label.number) : label.tagText;
  const fallback = label.kind === 'auto' ? '(' + value + ')' : label.text;
  if (options.formatRef === undefined) return fallback;
  try {
    const format = typeof options.formatRef === 'function'
      ? options.formatRef(Object.freeze({ id: entry.id, entry, label })) : options.formatRef;
    if (typeof format === 'string' && format.trim()) {
      return format.replace(/\{n\}|\{label\}/gu, (token) => token === '{n}' ? value : label.text);
    }
  } catch {
    // The reference remains usable with its default text.
  }
  reportNumberingError(options.onError, { code: 'ref-format', id: entry.id });
  return fallback;
}

export function mountFormulaRef(
  element: HTMLSpanElement, targetId: string, coordinator: FormulaNumberingCoordinator, options: FormulaRefOptions = {},
): FormulaRefBinding {
  bindings.get(element)?.destroy();
  const ownedAttributes = ['role', 'tabindex', 'aria-label'] as const;
  const previous = new Map(ownedAttributes.map((attribute) => [attribute, element.getAttribute(attribute)]));
  const hadBrokenClass = element.classList.contains('fx-ref--broken');
  let currentId = targetId;
  let active = true;
  let cleanupHighlight: (() => void) | undefined;
  const document = element.ownerDocument;
  const browser = document.defaultView;

  function target(): HTMLElement | undefined {
    const candidate = coordinator.getElement(currentId);
    return candidate?.isConnected && candidate.ownerDocument === document ? candidate : undefined;
  }

  function refresh(): void {
    const entry = coordinator.getEntry(currentId);
    const resolved = Boolean(entry?.primary);
    const text = formatFormulaRef(entry, options);
    if (element.textContent !== text) element.textContent = text;
    element.classList.toggle('fx-ref--broken', !resolved);
    if (!resolved) element.setAttribute('aria-label', 'Unresolved formula reference');
    else element.removeAttribute('aria-label');
    if (resolved && target()) {
      element.setAttribute('role', 'link');
      element.tabIndex = 0;
    } else {
      element.removeAttribute('role');
      element.removeAttribute('tabindex');
    }
  }

  function activate(event: Event): void {
    if (event.type === 'keydown' && (event as KeyboardEvent).key !== 'Enter') return;
    const destination = target();
    if (!destination || !coordinator.getEntry(currentId)?.primary || !browser) return;
    event.preventDefault();
    const reduced = browser.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
    destination.scrollIntoView?.({ block: 'center', inline: 'nearest', behavior: reduced ? 'instant' : 'smooth' });
    cleanupHighlight?.();
    highlights.get(destination)?.();
    destination.classList.add('fx-formula--highlight');
    const effect = destination.animate?.(
      [{ outline: '2px solid #4388de', outlineOffset: '3px' }, { outline: '2px solid #4388de', outlineOffset: '3px' }],
      { duration: 1200 },
    );
    if (effect && reduced) effect.pause();
    const timer = browser.setTimeout(() => clear(), 1200);
    const clear = (): void => {
      if (highlights.get(destination) !== clear) return;
      highlights.delete(destination);
      browser!.clearTimeout(timer);
      effect?.cancel();
      destination.classList.remove('fx-formula--highlight');
    };
    cleanupHighlight = clear;
    highlights.set(destination, clear);
  }

  const unsubscribe = coordinator.subscribe((change) => {
    if (change.changedIds.includes(currentId)) refresh();
  });
  const stopDisposal = onCoordinatorDestroy(coordinator, () => binding.destroy());
  const binding: FormulaRefBinding = {
    setTarget(id) {
      if (!active || id === currentId) return;
      currentId = id;
      refresh();
    },
    destroy() {
      if (!active) return;
      active = false;
      unsubscribe();
      stopDisposal();
      cleanupHighlight?.();
      element.removeEventListener('click', activate);
      element.removeEventListener('keydown', activate);
      element.classList.toggle('fx-ref--broken', hadBrokenClass);
      for (const [attribute, value] of previous) {
        if (value === null) element.removeAttribute(attribute);
        else element.setAttribute(attribute, value);
      }
      bindings.delete(element);
    },
  };
  bindings.set(element, binding);
  element.addEventListener('click', activate);
  element.addEventListener('keydown', activate);
  refresh();
  return binding;
}

export function scanAndBindRefs(
  root: ParentNode, coordinator: FormulaNumberingCoordinator, options: FormulaRefScanOptions = {},
): FormulaRefScanBinding {
  const owned = new Map<HTMLSpanElement, FormulaRefBinding>();
  const document = root.nodeType === 9 ? root as Document : (root as Node).ownerDocument;
  const Observer = document?.defaultView?.MutationObserver;
  const selector = 'span[data-fx-target]';
  let active = true;

  function qualifies(span: HTMLSpanElement): boolean {
    return !span.hasAttribute('data-formula-next') && !span.hasAttribute('data-latex')
      && (span.getAttribute('data-fx-type') === 'ref'
        || (typeof options.legacyType === 'string' && span.getAttribute('type') === options.legacyType));
  }

  function refresh(): void {
    if (!active) return;
    const candidates = Array.from(root.querySelectorAll<HTMLSpanElement>(selector));
    if ((root as Element).matches?.(selector)) candidates.unshift(root as HTMLSpanElement);
    const eligible = new Set(candidates.filter(qualifies));
    for (const [element, binding] of owned) {
      if (eligible.has(element) && bindings.get(element) === binding) continue;
      binding.destroy();
      owned.delete(element);
    }
    for (const element of eligible) {
      const target = element.getAttribute('data-fx-target') ?? '';
      const binding = owned.get(element);
      if (binding) binding.setTarget(target);
      else if (!bindings.has(element)) owned.set(element, mountFormulaRef(element, target, coordinator, options));
    }
  }

  const observer = Observer ? new Observer((records) => {
    if (records.some((record) => record.type === 'attributes' ||
      Array.from(record.addedNodes).some((node) => node.nodeType === 1) ||
      Array.from(record.removedNodes).some((node) => node.nodeType === 1))) refresh();
  }) : undefined;
  observer?.observe(root, { subtree: true, childList: true, attributes: true,
    attributeFilter: ['data-fx-target', 'data-fx-type', 'type', 'data-latex', 'data-formula-next'] });
  const stopDisposal = onCoordinatorDestroy(coordinator, destroy);
  function destroy(): void {
    if (!active) return;
    active = false;
    observer?.disconnect();
    stopDisposal();
    for (const binding of owned.values()) binding.destroy();
    owned.clear();
  }
  refresh();
  return { refresh, destroy };
}
