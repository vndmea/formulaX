import { Extension } from '@tiptap/core';
import { Plugin } from '@tiptap/pm/state';
import {
  validFormulaId, type FormulaHostOptions, type FormulaXExecuteOptions, type FormulaXReferenceExecuteOptions,
} from '@formulaxjs/formula-editor/host';
import {
  canInsertAtom, formulaNames, normalizeDocument, pasteFormulas, preferredDisplay, readFormula, referenceName, selectedFormula,
} from './document';
import { currentHost, hostFor } from './host';
import { formulaNode, referenceNode } from './nodes';

declare module '@tiptap/core' {
  interface Commands<ReturnType> {
    formulax: {
      openFormulaX: (options?: FormulaXExecuteOptions) => ReturnType;
      insertFormulaXReference: (options?: FormulaXReferenceExecuteOptions) => ReturnType;
    };
  }
}

export const FormulaXTiptap = Extension.create<FormulaHostOptions>({
  name: 'formulaX',
  addOptions: () => ({}),
  addExtensions() {
    return [formulaNode('inline', this.options), formulaNode('block', this.options), referenceNode(this.options)];
  },
  addCommands() {
    const options = this.options;
    return {
      openFormulaX: (input) => ({ editor, tr, dispatch }) => {
        if (editor.isDestroyed || !editor.isEditable) return false;
        const selected = selectedFormula(tr.selection);
        const display = (selected && readFormula(selected)?.display)
          ?? preferredDisplay(input?.display, options.numbering ? options.numbering.defaultDisplay : undefined);
        const type = editor.schema.nodes[formulaNames[display]];
        if (!type || (!selected && !canInsertAtom(tr.doc, tr.selection, type.create()))) return false;
        if (dispatch) hostFor(editor, options).openFormula(tr, selected, display);
        return true;
      },
      insertFormulaXReference: (input) => ({ editor, tr, dispatch }) => {
        if (editor.isDestroyed || !editor.isEditable || options.numbering === false) return false;
        const target = input?.targetId;
        if (target !== undefined && (!validFormulaId(target) || !currentHost(editor)?.hasNumberedTarget(target))) return false;
        const type = editor.schema.nodes[referenceName];
        if (!type || !canInsertAtom(tr.doc, tr.selection, type.create({ target }))) return false;
        if (dispatch) {
          const host = hostFor(editor, options);
          if (target !== undefined) return host.writeReference(tr, target);
          host.openReference(tr);
        }
        return true;
      },
    };
  },
  addProseMirrorPlugins() {
    const editor = this.editor;
    const options = this.options;
    return [new Plugin({
      appendTransaction(transactions, _before, state) {
        if (!transactions.some((tr) => tr.docChanged)) return undefined;
        return normalizeDocument(state.tr);
      },
      props: {
        handlePaste(view, _event, slice) {
          return pasteFormulas(view, slice, hostFor(editor, options).issuedIds);
        },
      },
      view(view) {
        const host = hostFor(editor, options);
        host.connect(view);
        queueMicrotask(() => {
          if (view.isDestroyed) return;
          const tr = normalizeDocument(view.state.tr);
          if (tr) view.dispatch(tr.setMeta('addToHistory', false));
        });
        return {
          update(updated) { host.sync(updated); },
          destroy() { host.disconnect(); },
        };
      },
    })];
  },
  onBeforeCreate({ editor }) {
    editor.on('unmount', () => currentHost(editor)?.destroy());
  },
  onDestroy() {
    currentHost(this.editor)?.destroy();
  },
  onTransaction({ editor, transaction, appendedTransactions }) {
    currentHost(editor)?.mapSelection(transaction, appendedTransactions ?? []);
  },
});
