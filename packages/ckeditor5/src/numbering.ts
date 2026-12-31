
import type { Editor, ModelDocumentFragment, ModelElement, ModelNode, ModelPosition, ModelWriter } from 'ckeditor5';
import { normalizeFormulaIds, planFormulaPaste, validFormulaId } from '@formulaxjs/formula-editor/host';
import type { FormulaHostNumberingOptions } from '@formulaxjs/formula-editor/host';
import type { FormulaNumberingPlacement } from '@formulaxjs/formula-editor/layout';
import {
  createNumberingCoordinator, formatFormulaRef, mountFormulaRef,
  type FormulaDisplay, type FormulaNumberingItem, type FormulaRefBinding,
} from '@formulaxjs/formula-editor/numbering';
import { computeFormulaNumbering } from '@formulaxjs/formula-editor/numbering/core';
import { DEFAULT_BLOCK_MODEL_NAME, DEFAULT_MODEL_NAME, DEFAULT_REFERENCE_MODEL_NAME } from './names';

export const formulaAttributes = ['latex', 'fxId', 'fxNumbered'] as const;
export const referenceAttributes = ['fxTarget', 'fxFallback'] as const;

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
  private readonly pastedIds = new Set<string>();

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
        if (validFormulaId(id)) seen.add(id);
      }
    }
    return seen;
  }

  private normalizeIds(writer: ModelWriter): boolean {
    const nodes = this.documentFormulas();
    const references = Array.from(this.editor.model.document.getRoots?.() ?? [])
      .flatMap((root) => Array.from(elements(root)))
      .filter((element) => element.is('element', DEFAULT_REFERENCE_MODEL_NAME));
    const originals = nodes.map((node) => node.getAttribute('fxId'));
    const ids = normalizeFormulaIds(originals, references.map((node) => node.getAttribute('fxTarget')));
    let changed = false;
    nodes.forEach((node, index) => {
      const original = originals[index];
      const id = ids[index];
      if (original === id) return;
      writer.setAttribute('fxId', id, node);
      changed = true;
      if (validFormulaId(original) && this.options) {
        try { this.options.onError?.({ code: 'duplicate-id', id: original }); } catch { /* Diagnostics are optional. */ }
      }
    });
    return changed;
  }

  preparePaste(content: ModelDocumentFragment, writer: ModelWriter): void {
    const copies = Array.from(elements(content));
    const formulas = copies.filter(isFormula);
    const references = copies.filter((node) => node.is('element', DEFAULT_REFERENCE_MODEL_NAME));
    const originals = references.map((node) => node.getAttribute('fxTarget'));
    const plan = planFormulaPaste(formulas.map((node) => node.getAttribute('fxId')), originals, [
      ...this.reservedIds(), ...this.pastedIds,
    ]);
    formulas.forEach((node, index) => {
      const id = plan.formulaIds[index];
      this.pastedIds.add(id);
      writer.setAttribute('fxId', id, node);
    });
    references.forEach((node, index) => {
      const target = plan.referenceTargets[index];
      if (target && target !== originals[index]) writer.setAttribute('fxTarget', target, node);
    });
  }

  idFor(node: ModelElement): string {
    const persisted = node.getAttribute('fxId');
    if (validFormulaId(persisted)) return persisted;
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
      if (validFormulaId(node.getAttribute('fxId'))) continue;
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

  preview(
    node: ModelElement | null, display: FormulaDisplay, position: () => ModelPosition | null,
  ): (latex: string, numbered: boolean) => FormulaNumberingPlacement {
    const options = this.options || {};
    const id = node ? this.idFor(node) : this.createId();
    return (latex, numbered) => {
      const items = [...this.items];
      const replacement = { id, latex, numbered, display };
      let index = node ? items.findIndex((item) => item.id === id) : -1;
      if (index >= 0) items[index] = replacement;
      else {
        const at = position();
        if (at) {
          const roots = Array.from(this.editor.model.document.getRoots());
          const after = this.documentFormulas().findIndex((formula) => (
            formula.root === at.root
              ? !this.editor.model.createPositionBefore(formula).isBefore(at)
              : roots.indexOf(formula.root as typeof roots[number]) > roots.indexOf(at.root as typeof roots[number])
          ));
          if (after >= 0) index = after;
        }
        items.splice(index < 0 ? items.length : index, 0, replacement);
      }
      const entry = computeFormulaNumbering(items, { ...options, onError: undefined }).entries.find((item) => item.id === id);
      return { numbered, numberingLabels: entry?.labels, leader: options.leader };
    };
  }

  destroy(): void {
    this.coordinator.destroy();
    this.refs.clear();
    this.views.clear();
    this.byId.clear();
    this.pastedIds.clear();
    this.items = [];
  }
}
