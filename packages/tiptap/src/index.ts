import { Extension } from '@tiptap/core';
import { Plugin } from '@tiptap/pm/state';
import {
  createHostCodec, isValidId, type HostOptions, type EditCommandOptions, type RefCommandOptions,
} from '@formulaxjs/formula-editor/host';
import {
  canInsertAtom, documentIds, formulaNames, normalizeDocument, pasteFormulas, preferredDisplay, readRecord, referenceName, selectedRecord,
} from './document';
import { currentHost, hostFor } from './host';
import { createFormulaNode, createRefNode } from './nodes';

export { createHostCodec } from '@formulaxjs/formula-editor/host';
export type { HostRecord, HostCodec, HostCodecOptions, HostEnvelope } from '@formulaxjs/formula-editor/host';

declare module '@tiptap/core' {
  interface Commands<ReturnType> {
    formulax: {
      openFormulaX: (options?: EditCommandOptions) => ReturnType;
      insertFormulaXReference: (options?: RefCommandOptions) => ReturnType;
    };
  }
}

export const FormulaXTiptap = Extension.create<HostOptions>({
  name: 'formulaX',
  addOptions: () => ({}),
  addExtensions() {
    const codec = createHostCodec(this.options.codec);
    return [createFormulaNode('inline', this.options, codec), createFormulaNode('block', this.options, codec), createRefNode(this.options)];
  },
  addCommands() {
    const options = this.options;
    return {
      openFormulaX: (input) => ({ editor, tr, dispatch }) => {
        if (editor.isDestroyed || !editor.isEditable) return false;
        const selected = selectedRecord(tr.selection);
        const display = (selected && readRecord(selected)?.display)
          ?? preferredDisplay(input?.display, options.numbering ? options.numbering.defaultDisplay : undefined);
        const type = editor.schema.nodes[formulaNames[display]];
        if (!type || (!selected && !canInsertAtom(tr.doc, tr.selection, type.create()))) return false;
        if (dispatch) hostFor(editor, options).openFormula(tr, selected, display);
        return true;
      },
      insertFormulaXReference: (input) => ({ editor, tr, dispatch }) => {
        if (editor.isDestroyed || !editor.isEditable || options.numbering === false) return false;
        const target = input?.targetId;
        if (target !== undefined && (!isValidId(target) || !currentHost(editor)?.hasNumberedTarget(target))) return false;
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
    const normalize = (tr: Parameters<typeof normalizeDocument>[0]) => {
      const host = hostFor(editor, options);
      const before = documentIds(tr.doc);
      const normalized = normalizeDocument(tr, { reservedIds: host.issuedIds, generateId: options.generateId });
      if (normalized) {
        for (const id of documentIds(normalized.doc)) if (!before.has(id)) host.issuedIds.add(id);
      }
      return normalized;
    };
    return [new Plugin({
      appendTransaction(transactions, _before, state) {
        if (!transactions.some((tr) => tr.docChanged)) return undefined;
        return normalize(state.tr);
      },
      props: {
        handlePaste(view, _event, slice) {
          return pasteFormulas(view, slice, hostFor(editor, options).issuedIds, options.generateId);
        },
      },
      view(view) {
        const host = hostFor(editor, options);
        host.connect(view);
        queueMicrotask(() => {
          if (view.isDestroyed) return;
          const tr = normalize(view.state.tr);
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
