
import type { Editor, ModelDocumentFragment, ModelElement, ModelNode, ModelWriter } from 'ckeditor5';
import {
  createNumberingCoordinator, formatFormulaRef, mountFormulaRef,
  type FormulaDisplay, type FormulaNumberingItem, type FormulaRefBinding,
} from '@formulaxjs/formula-editor/numbering';
import type { FormulaHostNumberingOptions, FormulaModalNumberingPreview } from './types';
import { DEFAULT_BLOCK_MODEL_NAME, DEFAULT_MODEL_NAME, DEFAULT_REFERENCE_MODEL_NAME } from './names';

export const formulaAttributes = ['latex', 'fxId', 'fxNumbered'] as const;
export const referenceAttributes = ['fxTarget', 'fxFallback'] as const;

function validId(id: unknown): id is string {
  return typeof id === 'string' && /^[A-Za-z][A-Za-z0-9_-]{0,127}$/u.test(id);
}

export function formulaDisplay(node: ModelElement | null): FormulaDisplay {
  return node?.is('element', DEFAULT_BLOCK_MODEL_NAME) ? 'block' : 'inline';
}

export function isFormula(node: ModelNode | null | undefined): node is ModelElement {
  return Boolean(node?.is('element', DEFAULT_MODEL_NAME) || node?.is('element', DEFAULT_BLOCK_MODEL_NAME));
}

function* elements(container: ModelElement | ModelDocumentFragment): IterableIterator<ModelElement> {
  for (const node of container.getChildren()) {
    if (!node.is('element')) continue;
    yield node;
    yield* elements(node);
  }
}

export class DocumentNumbering {
  readonly coordinator;
  private readonly transient = new WeakMap<ModelElement, string>();
  private readonly views = new Map<ModelElement, HTMLElement>();
  private readonly refs = new Map<HTMLElement, FormulaRefBinding>();
  private byId = new Map<string, ModelElement>();
  private items: readonly FormulaNumberingItem[] = [];
  private sequence = 0;

  constructor(private readonly editor: Editor, readonly options: false | FormulaHostNumberingOptions) {
    this.coordinator = createNumberingCoordinator(options || {});
    editor.model.document.registerPostFixer?.((writer) => this.normalizeIds(writer));
  }

  documentFormulas(): ModelElement[] {
    const roots = this.editor.model.document.getRoots?.() ?? [];
    return Array.from(roots).flatMap((root) => Array.from(elements(root)).filter(isFormula));
  }

  isAttached(node: ModelElement): boolean {
    return this.documentFormulas().includes(node);
  }

  createId(used?: ReadonlySet<string>): string {
    const existing = used ?? this.reservedIds();
    let id: string;
    do {
      id = 'fx-' + (this.sequence++).toString(36);
    } while (existing.has(id));
    return id;
  }

  private reservedIds(): Set<string> {
    const seen = new Set<string>();
    for (const root of this.editor.model.document.getRoots?.() ?? []) {
      for (const node of elements(root)) {
        const id = node.getAttribute(isFormula(node) ? 'fxId' : 'fxTarget');
        if (validId(id)) seen.add(id);
      }
    }
    return seen;
  }

  private normalizeIds(writer: ModelWriter): boolean {
    const found = new Set<string>();
    const reserved = this.reservedIds();
    let changed = false;
    for (const node of this.documentFormulas()) {
      const id = node.getAttribute('fxId');
      if (!validId(id)) continue;
      if (found.has(id)) {
        const replacement = this.createId(reserved);
        reserved.add(replacement);
        writer.setAttribute('fxId', replacement, node);
        changed = true;
        if (this.options) {
          try { this.options.onError?.({ code: 'duplicate-id', id }); } catch { /* Diagnostics are optional. */ }
        }
      }
      found.add(id);
    }
    return changed;
  }

  preparePaste(content: ModelDocumentFragment, writer: ModelWriter): void {
    const copies = Array.from(elements(content));
    const remapped = new Map<string, string | null>();
    const seen = this.reservedIds();
    for (const formula of copies.filter(isFormula)) {
      const old = formula.getAttribute('fxId');
      const fresh = this.createId(seen);
      seen.add(fresh);
      writer.setAttribute('fxId', fresh, formula);
      if (validId(old)) remapped.set(old, remapped.has(old) ? null : fresh);
    }
    for (const reference of copies) {
      if (!reference.is('element', DEFAULT_REFERENCE_MODEL_NAME)) continue;
      const old = reference.getAttribute('fxTarget');
      const replacement = typeof old === 'string' ? remapped.get(old) : undefined;
      if (replacement) writer.setAttribute('fxTarget', replacement, reference);
    }
  }

  idFor(node: ModelElement): string {
    const persisted = node.getAttribute('fxId');
    if (validId(persisted)) return persisted;
    let transient = this.transient.get(node);
    if (!transient) {
      transient = 'fx-temporary-' + (this.sequence++).toString(36);
      this.transient.set(node, transient);
    }
    return transient;
  }

  sync(): void {
    if (this.options === false) return;
    const nodes = this.documentFormulas();
    const ids = this.reservedIds();
    for (const node of nodes) {
      if (validId(node.getAttribute('fxId'))) continue;
      let candidate = this.idFor(node);
      while (ids.has(candidate)) candidate = 'fx-temporary-' + (this.sequence++).toString(36);
      this.transient.set(node, candidate);
      ids.add(candidate);
    }
    this.byId = new Map(nodes.map((node) => [this.idFor(node), node]));
    this.items = Array.from(this.byId, ([id, node]) => {
      const latex = String(node.getAttribute('latex') ?? '');
      const numbered = node.getAttribute('fxNumbered');
      return {
        id, latex, display: formulaDisplay(node), numbered: typeof numbered === 'boolean' ? numbered : undefined,
        element: this.views.get(node),
      };
    });
    this.coordinator.setFormulas(this.items);
  }

  registerFormula(node: ModelElement, view: HTMLElement): void {
    this.views.set(node, view);
  }

  registerReference(element: HTMLSpanElement, target: string, fallback: string): void {
    this.refs.get(element)?.destroy();
    if (this.options === false) {
      element.textContent = fallback;
      return;
    }
    this.refs.set(element, mountFormulaRef(element, target, this.coordinator, this.options));
  }

  removeDetached(roots: readonly HTMLElement[]): void {
    let changed = false;
    for (const [node, view] of this.views) {
      if (roots.some((root) => root.contains(view))) continue;
      this.views.delete(node);
      changed = true;
    }
    for (const [view, binding] of this.refs) {
      if (roots.some((root) => root.contains(view))) continue;
      binding.destroy();
      this.refs.delete(view);
    }
    if (changed) this.sync();
  }

  target(id: string): ModelElement | undefined {
    return this.coordinator.getEntry(id)?.primary ? this.byId.get(id) : undefined;
  }

  formatRef(id: string, fallback: string): string {
    return this.options === false ? fallback : formatFormulaRef(this.coordinator.getEntry(id), this.options);
  }

  preview(node: ModelElement | null, display: FormulaDisplay, initialLatex: string): FormulaModalNumberingPreview {
    const id = node && this.idFor(node);
    const initial = id ? this.coordinator.getEntry(id) : undefined;
    const options = this.options || {};
    return (latex, numbered) => {
      if (numbered && latex === initialLatex && initial?.numbered) {
        return { numbered, numberingLabels: initial.labels, leader: options.leader };
      }
      return { numbered, leader: options.leader };
    };
  }

  destroy(): void {
    this.coordinator.destroy();
    this.refs.clear();
    this.views.clear();
    this.byId.clear();
    this.items = [];
  }
}
