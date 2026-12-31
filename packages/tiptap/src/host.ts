import type { Editor } from '@tiptap/core';
import { closeHistory } from '@tiptap/pm/history';
import type { Node as PMNode } from '@tiptap/pm/model';
import { NodeSelection, type Selection, type SelectionBookmark, type Transaction } from '@tiptap/pm/state';
import type { EditorView } from '@tiptap/pm/view';
import type { FormulaNumberingPlacement } from '@formulaxjs/formula-editor/layout';
import {
  createFormulaHostDialogs, planFormulaPaste, validFormulaId,
  type FormulaHostOptions, type FormulaHostRecord, type FormulaReferenceChoice,
} from '@formulaxjs/formula-editor/host';
import {
  computeFormulaNumbering, createNumberingCoordinator, formatFormulaRef,
  type FormulaDisplay, type FormulaNumberingInput,
} from '@formulaxjs/formula-editor/numbering';
import { canInsertAtom, formulaNames, insertAtom, inspectDocument, referenceName } from './document';

interface PendingSelection {
  readonly startedWith: Transaction;
  readonly startMapping: number;
  readonly id?: string;
  bookmark: SelectionBookmark;
  anchor: number;
  head: number;
  valid: boolean;
}

const hosts = new WeakMap<Editor, TiptapFormulaHost>();

export function hostFor(editor: Editor, options: FormulaHostOptions): TiptapFormulaHost {
  const existing = hosts.get(editor);
  if (existing) return existing;
  const host = new TiptapFormulaHost(editor, options);
  hosts.set(editor, host);
  return host;
}

export function currentHost(editor: Editor | undefined): TiptapFormulaHost | undefined {
  return editor ? hosts.get(editor) : undefined;
}

export class TiptapFormulaHost {
  readonly coordinator;
  readonly issuedIds = new Set<string>();
  private readonly dialogs = createFormulaHostDialogs();
  private pending?: PendingSelection;
  private cache?: { doc: PMNode; content: ReturnType<typeof inspectDocument> };
  private synchronizedDoc?: PMNode;
  private targets: (HTMLElement | undefined)[] = [];
  private connected?: boolean;
  private ownerDocument?: Document;
  private documentObserver?: MutationObserver;

  constructor(private readonly editor: Editor, readonly options: FormulaHostOptions) {
    this.coordinator = createNumberingCoordinator(options.numbering || {});
  }

  content(doc: PMNode) {
    if (this.cache?.doc !== doc) this.cache = { doc, content: inspectDocument(doc) };
    return this.cache.content;
  }

  connect(view: EditorView): void {
    this.documentObserver?.disconnect();
    const document = view.dom.ownerDocument;
    const Observer = document.defaultView?.MutationObserver;
    if (Observer) {
      this.documentObserver = new Observer(() => {
        if (view.dom.isConnected !== this.connected || view.dom.ownerDocument !== this.ownerDocument) this.sync(view);
      });
      this.documentObserver.observe(document, { childList: true, subtree: true });
    }
    this.sync(view);
  }

  sync(view: EditorView): void {
    const root = view.dom;
    const doc = view.state.doc;
    const connected = root.isConnected;
    const ownerDocument = root.ownerDocument;
    if ((!view.editable || !connected) && this.pending) this.pending.valid = false;
    if (this.options.numbering === false) {
      this.connected = connected;
      this.ownerDocument = ownerDocument;
      return;
    }
    const { formulas } = this.content(doc);
    const elements = formulas.map(({ pos }) => {
      const dom = view.nodeDOM(pos);
      return dom?.nodeType === 1 && root.contains(dom) ? dom as HTMLElement : undefined;
    });
    if (this.synchronizedDoc === doc && this.connected === connected && this.ownerDocument === ownerDocument
      && elements.every((element, index) => element === this.targets[index])) return;

    this.synchronizedDoc = doc;
    this.connected = connected;
    this.ownerDocument = ownerDocument;
    this.targets = elements;
    this.coordinator.setFormulas(formulas.map(({ record }, index) => {
      const element = elements[index];
      return element ? { ...record, element } : record;
    }));
  }

  recordForOutput(node: PMNode, fallback: FormulaHostRecord): FormulaHostRecord {
    if (this.synchronizedDoc === this.editor.state.doc && fallback.id) return fallback;
    return this.content(this.editor.state.doc).formulas.find((formula) => formula.node === node)?.record ?? fallback;
  }

  referenceText(target: string, fallback: string): string {
    if (this.options.numbering === false) return fallback;
    if (this.synchronizedDoc === this.editor.state.doc) {
      return formatFormulaRef(this.coordinator.getEntry(target), this.options.numbering);
    }
    const snapshot = computeFormulaNumbering(this.content(this.editor.state.doc).formulas.map(({ record }) => record),
      this.options.numbering);
    return formatFormulaRef(snapshot.entries.find((entry) => entry.id === target), this.options.numbering);
  }

  hasNumberedTarget(id: string): boolean {
    return this.options.numbering !== false && Boolean(this.coordinator.getEntry(id)?.primary);
  }

  openFormula(tr: Transaction, selected: PMNode | undefined, display: FormulaDisplay): void {
    const initial = this.content(tr.doc).formulas.find(({ node }) => node === selected)?.record;
    if (selected && !initial) return;
    const document = this.editor.view.dom.ownerDocument;
    const pending = this.remember(tr, initial?.id);
    const input = {
      document,
      trigger: this.trigger(document),
      initialLatex: initial?.latex ?? '',
      allowEmpty: initial !== undefined,
      editor: this.options.editor,
      modal: this.options.modal,
    };
    if (this.options.numbering === false) {
      this.settle(pending, this.dialogs.edit(input), (latex) => this.saveFormula(pending, display, latex));
      return;
    }

    this.settle(pending, this.dialogs.editNumbered({
      ...input,
      display,
      initialNumbered: initial?.numbered ?? display === 'block',
      previewNumbering: (latex, numbered) => this.preview(pending, display, latex, numbered),
    }), ({ latex, numbered }) => this.saveFormula(pending, display, latex, numbered));
  }

  openReference(tr: Transaction): void {
    const document = this.editor.view.dom.ownerDocument;
    const pending = this.remember(tr);
    this.settle(pending, this.dialogs.chooseReference({
      document,
      trigger: this.trigger(document),
      options: this.options,
      choices: () => this.referenceChoices(),
      subscribe: (refresh) => this.coordinator.subscribe(refresh),
      canChoose: (id) => {
        const selection = this.resolveSelection(pending);
        const state = this.editor.state;
        const type = state.schema.nodes[referenceName];
        return Boolean(selection && type && this.hasNumberedTarget(id)
          && canInsertAtom(state.doc, selection, type.create({ target: id })));
      },
    }), (target) => this.saveReference(pending, target));
  }

  writeReference(tr: Transaction, target: string): boolean {
    if (!this.hasNumberedTarget(target)) return false;
    const type = this.editor.schema.nodes[referenceName];
    if (!type) return false;
    const node = type.create({ target, label: this.referenceText(target, '[??]') });
    if (!insertAtom(tr, node)) return false;
    closeHistory(tr).scrollIntoView();
    return true;
  }

  mapSelection(transaction: Transaction, appended: readonly Transaction[]): void {
    const pending = this.pending;
    if (!pending?.valid) return;
    for (const tr of [transaction, ...appended]) {
      const mapping = tr === pending.startedWith ? tr.mapping.slice(pending.startMapping) : tr.mapping;
      const anchor = mapping.mapResult(pending.anchor);
      const head = mapping.mapResult(pending.head);
      if (pending.id) {
        if (!this.content(tr.doc).formulas.some(({ record }) => record.id === pending.id)) pending.valid = false;
      } else if (anchor.deletedAcross || head.deletedAcross
        || (pending.anchor !== pending.head && anchor.pos === head.pos)) {
        pending.valid = false;
      }
      pending.anchor = anchor.pos;
      pending.head = head.pos;
      pending.bookmark = pending.bookmark.map(mapping);
    }
  }

  disconnect(): void {
    this.documentObserver?.disconnect();
    this.documentObserver = undefined;
  }

  destroy(): void {
    if (this.pending) this.pending.valid = false;
    this.disconnect();
    this.dialogs.destroy();
    this.coordinator.destroy();
    this.targets = [];
    hosts.delete(this.editor);
  }

  private trigger(document: Document): HTMLElement | undefined {
    const active = document.activeElement;
    return active && 'focus' in active ? active as HTMLElement : undefined;
  }

  private remember(tr: Transaction, id?: string): PendingSelection {
    if (this.pending) this.pending.valid = false;
    const { selection } = tr;
    const pending = {
      startedWith: tr,
      startMapping: tr.mapping.maps.length,
      ...(id === undefined ? {} : { id }),
      bookmark: selection.getBookmark(),
      anchor: selection.anchor,
      head: selection.head,
      valid: true,
    };
    this.pending = pending;
    return pending;
  }

  private settle<T>(pending: PendingSelection, promise: Promise<T | null>, confirm: (value: T) => void): void {
    void promise.then((result) => {
      if (this.pending === pending && pending.valid && result !== null) confirm(result);
    }).catch(() => {
      const options = this.options.numbering;
      if (options) {
        try { options.onError?.({ code: 'callback' }); } catch { /* Optional diagnostics. */ }
      }
    }).finally(() => {
      if (this.pending === pending) this.pending = undefined;
    });
  }

  private resolveSelection(pending: PendingSelection): Selection | undefined {
    if (!pending.valid || this.editor.isDestroyed || !this.editor.isEditable || !this.editor.view.dom.isConnected) {
      return undefined;
    }
    const doc = this.editor.state.doc;
    if (pending.id) {
      const formula = this.content(doc).formulas.find(({ record }) => record.id === pending.id);
      return formula ? NodeSelection.create(doc, formula.pos) : undefined;
    }
    return pending.bookmark.resolve(doc);
  }

  private nextId(doc: PMNode): string {
    const reserved = new Set([...this.content(doc).reserved, ...this.issuedIds]);
    return planFormulaPaste([undefined], [], reserved).formulaIds[0]!;
  }

  private preview(pending: PendingSelection, display: FormulaDisplay, latex: string, numbered: boolean): FormulaNumberingPlacement {
    const numbering = this.options.numbering || {};
    if (!numbered) return { numbered: false, leader: numbering.leader };
    const doc = this.editor.state.doc;
    const id = pending.id ?? this.nextId(doc);
    const selection = this.resolveSelection(pending);
    const inputs: FormulaNumberingInput[] = [];
    let added = false;
    for (const { pos, record } of this.content(doc).formulas) {
      if (!added && (pending.id ? record.id === pending.id : pos >= (selection?.from ?? doc.content.size))) {
        inputs.push({ id, display, latex, numbered });
        added = true;
      }
      if (record.id !== pending.id) inputs.push(record);
    }
    if (!added) inputs.push({ id, display, latex, numbered });
    const snapshot = computeFormulaNumbering(inputs, {
      startNumber: numbering.startNumber,
      mode: numbering.mode,
      formatNumber: numbering.formatNumber,
    });
    return { numbered, leader: numbering.leader, numberingLabels: snapshot.entries.find((entry) => entry.id === id)?.labels };
  }

  private saveFormula(pending: PendingSelection, display: FormulaDisplay, latex: string, numbered?: boolean): void {
    const selection = this.resolveSelection(pending);
    if (!selection) return;
    const current = this.editor.state;
    const existing = pending.id ? this.content(current.doc).formulas.find(({ record }) => record.id === pending.id) : undefined;
    const tr = current.tr.setSelection(selection);

    if (!latex.trim()) {
      if (existing) this.editor.view.dispatch(closeHistory(tr.deleteSelection()).scrollIntoView());
      return;
    }
    if (existing) {
      const old = existing.record;
      if (old.latex === latex && (numbered === undefined || old.numbered === numbered)) return;
      tr.setNodeAttribute(existing.pos, 'latex', latex);
      if (numbered !== undefined) tr.setNodeAttribute(existing.pos, 'numbered', numbered);
      this.editor.view.dispatch(closeHistory(tr).scrollIntoView());
      return;
    }

    const id = this.nextId(current.doc);
    const type = current.schema.nodes[formulaNames[display]];
    if (!type) return;
    const atom = type.create({ latex, id, numbered });
    if (!canInsertAtom(current.doc, selection, atom) || !insertAtom(tr, atom)) return;
    this.editor.view.dispatch(closeHistory(tr).scrollIntoView());
    if (this.content(this.editor.state.doc).reserved.has(id)) this.issuedIds.add(id);
  }

  private saveReference(pending: PendingSelection, target: string): void {
    const selection = this.resolveSelection(pending);
    if (!selection || !validFormulaId(target)) return;
    const state = this.editor.state;
    const type = state.schema.nodes[referenceName];
    if (!type || !canInsertAtom(state.doc, selection, type.create({ target }))) return;
    const tr = state.tr.setSelection(selection);
    if (this.writeReference(tr, target)) this.editor.view.dispatch(tr);
  }

  private referenceChoices(): readonly FormulaReferenceChoice[] {
    return this.content(this.editor.state.doc).formulas.flatMap(({ record }) => {
      const label = this.coordinator.getEntry(record.id)?.primary?.text;
      return label === undefined ? [] : [{ id: record.id, latex: record.latex, label }];
    });
  }
}
