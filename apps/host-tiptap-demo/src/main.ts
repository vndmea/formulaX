/// <reference types="vite/client" />
import { Editor } from '@tiptap/core';
import StarterKit from '@tiptap/starter-kit';
import { createKaTeXFontPack } from '@formulaxjs/fonts';
import { createFontLoader } from '@formulaxjs/fonts/browser';
import { FormulaXTiptap } from '@formulaxjs/tiptap';
import { demoHostExtensions } from '../../demo-extensions/options';
import { sampleContent } from '../../demo-hosts/content';
import '../../demo-hosts/style.css';
import './style.css';

function requiredElement<T extends HTMLElement>(selector: string): T {
  const element = document.querySelector<T>(selector);
  if (!element) throw new Error('Missing demo element: ' + selector);
  return element;
}

const base = new URL(import.meta.env.BASE_URL, document.baseURI);
const pack = createKaTeXFontPack({ resolveUrl: (name) => new URL(name, base).href });
const editorRoot = requiredElement('#editor');
const source = requiredElement<HTMLTextAreaElement>('#source');
const status = requiredElement<HTMLParagraphElement>('#status');
const editor = new Editor({
  element: editorRoot,
  content: sampleContent(document),
  extensions: [
    StarterKit,
    FormulaXTiptap.configure({
      ...demoHostExtensions(),
      numbering: { startNumber: 3, formatNumber: '({n})', formatRef: '{n}', leader: 'dots' },
      wrap: { block: { continuationIndent: 16 } },
      editor: { font: { provider: pack.provider, loader: createFontLoader(pack.faces), display: 'reserve' } },
      modal: { locale: 'en' },
    }),
  ],
  editorProps: { attributes: { 'aria-label': 'Document editor', role: 'textbox' } },
});

function bind(action: string, handler: () => unknown): HTMLButtonElement {
  const button = requiredElement<HTMLButtonElement>('[data-action="' + action + '"]');
  button.addEventListener('click', () => { handler(); });
  return button;
}

bind('insert-inline', () => editor.commands.openFormulaX({ display: 'inline' }));
bind('insert-block', () => editor.commands.openFormulaX({ display: 'block' }));
bind('insert-reference', () => editor.commands.insertFormulaXReference());
const undo = bind('undo', () => editor.commands.undo());
const redo = bind('redo', () => editor.commands.redo());

function refreshHistory(): void {
  undo.disabled = !editor.can().undo();
  redo.disabled = !editor.can().redo();
}
editor.on('transaction', refreshHistory);
refreshHistory();

bind('export-html', () => {
  source.value = editor.getHTML();
  status.textContent = 'Saved the document to the HTML field.';
});
bind('import-html', () => {
  editor.commands.setContent(source.value);
  status.textContent = 'Reopened the document from the HTML field.';
});

interface DemoTiptapApi {
  ready(): boolean;
  getData(): string;
  setData(html: string): void;
  getJson(): ReturnType<Editor['getJSON']>;
  canOpen(display: 'inline' | 'block'): boolean;
  canReference(target?: string): boolean;
  selectFormula(id: string): boolean;
  setEditable(value: boolean): void;
  destroy(): void;
}

declare global {
  interface Window { __fxTiptapTestApi: DemoTiptapApi }
}

window.__fxTiptapTestApi = {
  ready: () => !editor.isDestroyed && editorRoot.querySelector('.tiptap') != null,
  getData: () => editor.getHTML(),
  setData: (html) => { editor.commands.setContent(html); },
  getJson: () => editor.getJSON(),
  canOpen: (display) => editor.can().openFormulaX({ display }),
  canReference: (targetId) => editor.can().insertFormulaXReference(targetId === undefined ? undefined : { targetId }),
  selectFormula(id) {
    let found = false;
    editor.state.doc.descendants((node, pos) => {
      if (found || node.attrs.id !== id || (node.type.name !== 'formulaXInline' && node.type.name !== 'formulaXBlock')) return;
      found = editor.commands.setNodeSelection(pos);
    });
    return found;
  },
  setEditable: (value) => editor.setEditable(value),
  destroy: () => editor.destroy(),
};
