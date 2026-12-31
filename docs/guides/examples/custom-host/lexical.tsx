import { createRoot } from 'react-dom/client';
import { LexicalComposer } from '@lexical/react/LexicalComposer';
import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext';
import { ContentEditable } from '@lexical/react/LexicalContentEditable';
import { LexicalErrorBoundary } from '@lexical/react/LexicalErrorBoundary';
import { HistoryPlugin } from '@lexical/react/LexicalHistoryPlugin';
import { RichTextPlugin } from '@lexical/react/LexicalRichTextPlugin';
import {
  $applyNodeReplacement, $createParagraphNode, $createTextNode, $getNodeByKey, $getRoot,
  $getSelection, $insertNodes, $isRangeSelection, DecoratorNode,
  type LexicalEditor, type NodeKey, type SerializedLexicalNode,
} from 'lexical';
import { useLayoutEffect, type JSX } from 'react';
import type { HostEnvelope } from '@formulaxjs/formula-editor/host';
import { FormulaView } from './formula-view';
import { codec, readFormula, type Adapter, type Formula, type Session } from './shared';

type SerializedFormula = SerializedLexicalNode & { value: HostEnvelope };

export function startLexical(el: HTMLElement, session: Session): Adapter {
  class FormulaNode extends DecoratorNode<JSX.Element> {
    constructor(private __value: Formula, key?: NodeKey) { super(key); }
    static getType() { return 'formula'; }
    static clone(node: FormulaNode) { return new FormulaNode(node.__value, node.__key); }
    static importJSON(json: SerializedFormula) {
      return $applyNodeReplacement(new FormulaNode(readFormula(json.value))).updateFromJSON(json);
    }
    exportJSON(): SerializedFormula {
      return { ...super.exportJSON(), type: 'formula', value: codec.serialize(this.formula()) };
    }
    formula() { return this.getLatest().__value; }
    change(formula: Formula) {
      this.getWritable().__value = formula;
    }
    isInline() { return this.formula().display === 'inline'; }
    createDOM() { return el.ownerDocument.createElement(this.isInline() ? 'span' : 'div'); }
    updateDOM(previous: FormulaNode) { return previous.__value.display !== this.__value.display; }
    decorate(editor: LexicalEditor) {
      const record = this.formula();
      const key = this.getKey();
      return <FormulaView session={session} record={record}
        onEdit={button => {
          void session.edit(record.display, button, record).then(change => {
            if (!change) return;
            editor.update(() => {
              const current = $getNodeByKey(key);
              if (current instanceof FormulaNode && current.formula().id === record.id) {
                current.change({ ...current.formula(), ...change });
              }
            });
          });
        }}
        onDelete={() => editor.update(() => {
          const current = $getNodeByKey(key);
          if (current instanceof FormulaNode) current.remove();
        })} />;
    }
  }

  let lexical: LexicalEditor | undefined;
  function requireEditor() {
    if (!lexical) throw new Error('Lexical is not ready');
    return lexical;
  }
  function CaptureEditor() {
    const [editor] = useLexicalComposerContext();
    useLayoutEffect(() => {
      lexical = editor;
      const unsubscribe = editor.registerUpdateListener(session.refresh);
      return () => { unsubscribe(); lexical = undefined; };
    }, [editor]);
    return null;
  }

  const reactRoot = createRoot(el);
  reactRoot.render(
    <LexicalComposer initialConfig={{
      namespace: 'FormulaXExample',
      nodes: [FormulaNode],
      editorState: () => $getRoot().append($createParagraphNode().append($createTextNode('A paragraph for inline formulas.'))),
      onError: error => { throw error; },
    }}>
      <RichTextPlugin contentEditable={<ContentEditable aria-label="Lexical document" />}
        placeholder={null} ErrorBoundary={LexicalErrorBoundary} />
      <HistoryPlugin />
      <CaptureEditor />
    </LexicalComposer>,
  );

  return {
    async insert(display, trigger) {
      const editor = requireEditor();
      const saved = editor.getEditorState().read(() => {
        const selection = $getSelection();
        return $isRangeSelection(selection) ? selection.clone() : null;
      });
      const change = await session.edit(display, trigger);
      if (!change || lexical !== editor) return;
      editor.update(() => {
        const formulas: Formula[] = [];
        const pending = [...$getRoot().getChildren()];
        for (const node of pending) {
          if (node instanceof FormulaNode) formulas.push(node.formula());
          if ('getChildren' in node && typeof node.getChildren === 'function') pending.push(...node.getChildren());
        }
        const formula = $applyNodeReplacement(new FormulaNode(session.create(display, change, formulas)));
        if (display === 'block') {
          $getRoot().append(formula);
        } else {
          const selection = $getSelection();
          if ($isRangeSelection(selection)) {
            $insertNodes([formula]);
          } else if (saved && $getNodeByKey(saved.anchor.key) && $getNodeByKey(saved.focus.key)) {
            saved.insertNodes([formula]);
          } else {
            $getRoot().append($createParagraphNode().append(formula));
          }
        }
      }, { discrete: true });
    },
    save: () => JSON.stringify(requireEditor().getEditorState().toJSON()),
    restore(json) {
      const editor = requireEditor();
      editor.setEditorState(editor.parseEditorState(json));
    },
    destroy: () => reactRoot.unmount(),
  };
}
