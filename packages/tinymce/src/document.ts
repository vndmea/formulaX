import type { Editor } from 'tinymce';
import {
  computeFormulaNumbering, createNumberingCoordinator, formatRef, mountRef,
  type FormulaDisplay, type FormulaNumberingLabel, type RefBinding,
} from '@formulaxjs/formula-editor/numbering';
import { mountReadonly, type ReadonlyUpdateOptions } from '@formulaxjs/formula-editor/readonly';
import {
  createId, encodeHtml, isValidId,
  type HostNumberingOptions, type HostOptions, type HostRecord,
} from '@formulaxjs/formula-editor/host';
import {
  createView, findFormulas, findReferences, normalizeDocumentIds, preparePaste, readFallback, reservedIds,
} from './markup';

interface FormulaView {
  source: HostRecord;
  labels: readonly FormulaNumberingLabel[];
  element: HTMLElement;
  mounted?: Extract<ReturnType<typeof mountReadonly>, { ok: true }>;
}

interface ReferenceView {
  view: HTMLSpanElement;
  binding?: RefBinding;
}

const noLabels: readonly FormulaNumberingLabel[] = [];

export class HostDocument {
  readonly coordinator;
  private readonly formulas = new Map<HTMLElement, FormulaView>();
  private readonly references = new Map<HTMLSpanElement, ReferenceView>();
  private readonly issued = new Set<string>();
  private readonly numbering: false | HostNumberingOptions;
  private observer?: MutationObserver;
  private observerScheduled = false;
  private active = true;

  constructor(private readonly editor: Editor, private readonly options: HostOptions) {
    this.numbering = options.numbering ?? {};
    this.coordinator = createNumberingCoordinator(this.numbering || {});
  }

  observe(root: HTMLElement): void {
    const MutationObserver = root.ownerDocument.defaultView?.MutationObserver;
    if (!MutationObserver) return;
    this.observer = new MutationObserver((records) => {
      const external = records.some(({ target, addedNodes, removedNodes, type }) => {
        const element = target.nodeType === 1 ? target as Element : target.parentElement;
        if (element?.closest('[data-mce-bogus="all"]')) return false;
        if (type === 'attributes') return true;
        return Array.from(addedNodes).concat(Array.from(removedNodes)).some((node) =>
          node.nodeType === 1 && !(node as Element).hasAttribute('data-mce-bogus'));
      });
      if (!external || this.observerScheduled) return;
      this.observerScheduled = true;
      queueMicrotask(() => {
        this.observerScheduled = false;
        this.refresh();
      });
    });
    this.observer.observe(root, {
      childList: true, subtree: true, attributes: true,
      attributeFilter: ['data-fx-type', 'data-fx-display', 'data-fx-id', 'data-fx-target',
        'data-fx-numbered', 'data-latex'],
    });
  }

  allocateId(display: FormulaDisplay): string {
    const existingIds = new Set([...reservedIds(this.editor.getBody()), ...this.issued]);
    const id = createId({ display, existingIds }, this.options.generateId);
    const current = new Set([...reservedIds(this.editor.getBody()), ...this.issued]);
    return current.has(id) ? createId({ display, existingIds: current }) : id;
  }

  rememberId(id: string): void {
    if (reservedIds(this.editor.getBody()).includes(id)) this.issued.add(id);
  }

  paste(fragment: ParentNode): void {
    const allocated = preparePaste(fragment, this.editor.getBody(), this.issued, this.options.generateId);
    if (allocated.length) queueMicrotask(() => {
      if (!this.active) return;
      const attached = new Set(findFormulas(this.editor.getBody()).map(({ record }) => record.id));
      for (const id of allocated) {
        if (attached.has(id)) this.issued.add(id);
      }
    });
  }

  choices() {
    return this.coordinator.getSnapshot().entries.flatMap((entry) => {
      const element = this.coordinator.getElement(entry.id);
      const formula = element && this.formulas.get(element);
      return entry.primary && formula ? [{
        id: entry.id, latex: formula.source.latex, label: entry.primary.text,
      }] : [];
    });
  }

  formatReference(target: string, fallback: string): string {
    return this.numbering === false ? fallback : formatRef(this.coordinator.getEntry(target), this.numbering);
  }

  private render(view: FormulaView): void {
    const { source, element, labels } = view;
    const block = source.display === 'block';
    const wrap = this.options.wrap?.[source.display];
    const settings: ReadonlyUpdateOptions = {
      display: source.display,
      observeWidth: block || typeof wrap === 'object',
      wrap,
      numberPlacement: 'svg',
      numbered: this.numbering !== false && source.numbered !== false,
      numberingLabels: labels,
      leader: this.numbering === false ? 'none' : this.numbering.leader,
    };
    if (view.mounted) {
      const result = view.mounted.update(source.latex, settings);
      if (result.ok) return;
      view.mounted.destroy();
      view.mounted = undefined;
    }
    element.replaceChildren();
    if (source.latex.trim()) {
      const mounted = mountReadonly(source.latex, {
        ...settings,
        container: element,
        displayMode: block,
        metrics: this.options.editor?.metrics,
        font: this.options.editor?.font,
        fontSize: this.options.widgetFontSize ?? 20,
      });
      if (mounted.ok) {
        view.mounted = mounted;
        return;
      }
    }
    element.textContent = encodeHtml(source).text;
  }

  refresh(): void {
    if (!this.active || !this.editor.initialized) return;
    const body = this.editor.getBody();
    if (!body?.isConnected) return;
    this.editor.undoManager.ignore(() => {
      const formulas = findFormulas(body);
      const refs = findReferences(body);
      normalizeDocumentIds(formulas, refs, this.issued, this.options.generateId);
      const formulaElements = new Set(formulas.map(({ element }) => element));
      const refElements = new Set(refs);
      for (const [element, view] of this.formulas) {
        if (formulaElements.has(element)) continue;
        view.mounted?.destroy();
        this.formulas.delete(element);
      }
      for (const [element, view] of this.references) {
        if (refElements.has(element)) continue;
        view.binding?.destroy();
        this.references.delete(element);
      }
      if (this.numbering !== false) {
        this.coordinator.setFormulas(formulas.flatMap(({ element, record }) =>
          record.id ? [{ ...record, id: record.id, element }] : []));
      }

      for (const { element, record } of formulas) {
        const labels = record.id ? this.coordinator.getEntry(record.id)?.labels ?? noLabels : noLabels;
        let view = this.formulas.get(element);
        if (view && element.contains(view.element)
          && view.source.id === record.id && view.source.display === record.display
          && view.source.latex === record.latex && view.source.numbered === record.numbered && view.labels === labels) {
          continue;
        }
        if (view && element.contains(view.element)
          && view.source.latex === record.latex && view.source.display === record.display) {
          view.source = record;
          view.labels = labels;
        } else {
          view?.mounted?.destroy();
          view = { source: record, labels, element: createView(element, encodeHtml(record).text, record.display === 'block') };
          this.formulas.set(element, view);
        }
        this.render(view);
      }

      for (const element of refs) {
        const target = element.getAttribute('data-fx-target');
        if (!isValidId(target)) continue;
        const previous = this.references.get(element);
        if (previous && element.contains(previous.view)) {
          previous.binding?.setTarget(target);
          continue;
        }
        previous?.binding?.destroy();
        const fallback = readFallback(element);
        const view = createView(element, fallback) as HTMLSpanElement;
        const binding = this.numbering === false ? undefined
          : mountRef(view, target, this.coordinator, this.numbering);
        if (!binding) view.textContent = fallback;
        this.references.set(element, { view, binding });
      }
    });
  }

  preview(
    display: FormulaDisplay, target: string | undefined, latex: string, numbered: boolean, selection: Range,
  ) {
    const id = target ?? this.allocatePreviewId();
    const body = this.editor.getBody();
    const items = findFormulas(body).flatMap(({ element, record }) => record.id ? [{ element, record: { ...record, id: record.id } }] : []);
    const replacement = { id, display, latex, numbered };
    const entries = items.map(({ record }) => record);
    const index = entries.findIndex((record) => record.id === target);
    if (index >= 0) {
      entries.splice(index, 1, replacement);
    } else {
      const insertionIndex = items.findIndex(({ element }) => {
        const parent = element.parentNode;
        if (!parent || parent.getRootNode() !== selection.startContainer.getRootNode()) return false;
        const offset = Array.prototype.indexOf.call(parent.childNodes, element) as number;
        return selection.comparePoint(parent, offset) !== -1;
      });
      entries.splice(insertionIndex >= 0 ? insertionIndex : entries.length, 0, replacement);
    }
    const policy = this.numbering || {};
    const snapshot = computeFormulaNumbering(entries, {
      startNumber: policy.startNumber, mode: policy.mode, formatNumber: policy.formatNumber,
    });
    return { numbered, numberingLabels: snapshot.entries.find((entry) => entry.id === id)?.labels ?? noLabels,
      leader: this.numbering === false ? 'none' as const : this.numbering.leader };
  }

  private allocatePreviewId(): string {
    const used = new Set(reservedIds(this.editor.getBody()));
    let suffix = 0;
    while (used.has('fx-preview-' + suffix)) suffix += 1;
    return 'fx-preview-' + suffix;
  }


  destroy(): void {
    this.active = false;
    this.observer?.disconnect();
    this.coordinator.destroy();
    for (const view of this.formulas.values()) view.mounted?.destroy();
    for (const view of this.references.values()) view.binding?.destroy();
    this.formulas.clear();
    this.references.clear();
    this.issued.clear();
  }
}
