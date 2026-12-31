/// <reference types="vite/client" />
import { Editor } from '@tiptap/core';
import StarterKit from '@tiptap/starter-kit';
import { createKaTeXFontPack } from '@formulaxjs/formula-fonts';
import { createFontLoader } from '@formulaxjs/formula-fonts/browser';
import { FormulaXTiptap } from '@formulaxjs/tiptap';
import { demoHostExtensions } from '../../demo-extensions/options';
import './style.css';

function requiredElement<T extends HTMLElement>(selector: string): T {
  const element = document.querySelector<T>(selector);
  if (!element) throw new Error('Missing demo element: ' + selector);
  return element;
}

function sampleFormula(latex: string, id: string, display: 'block' | 'inline'): HTMLElement {
  const formula = document.createElement(display === 'block' ? 'div' : 'span');
  formula.dataset.fxType = 'formula';
  formula.dataset.fxDisplay = display;
  formula.dataset.fxId = id;
  formula.dataset.latex = latex;
  formula.textContent = latex;
  return formula;
}

function sampleContent(): string {
  const content = document.createElement('section');
  const introduction = document.createElement('p');
  introduction.append('取 ', sampleFormula('n=12', 'samples', 'inline'), ' 个观测值。式 ');
  const reference = document.createElement('span');
  reference.dataset.fxType = 'ref';
  reference.dataset.fxTarget = 'observations';
  reference.textContent = '4';
  introduction.append(reference, ' 展示总量。');
  const summary = sampleFormula(String.raw`\bar{x}=\frac{1}{n}\sum_{k=1}^{n} x_k`, 'average', 'block');
  const long = sampleFormula('S=x_1+x_2+x_3+x_4+x_5+x_6+x_7+x_8+x_9+x_{10}+x_{11}+x_{12}', 'observations', 'block');
  content.append(introduction, summary, long, document.createElement('p'));
  return content.innerHTML;
}

const base = new URL(import.meta.env.BASE_URL, document.baseURI);
const pack = createKaTeXFontPack({ resolveUrl: (name) => new URL(name, base).href });
const editorRoot = requiredElement('#editor');
const source = requiredElement<HTMLTextAreaElement>('#source');
const status = requiredElement<HTMLParagraphElement>('#status');
const editor = new Editor({
  element: editorRoot,
  content: sampleContent(),
  extensions: [
    StarterKit,
    FormulaXTiptap.configure({
      ...demoHostExtensions(),
      numbering: { startNumber: 3, formatNumber: '({n})', formatRef: '{n}', leader: 'dots' },
      wrap: { block: { continuationIndent: 16 } },
      editor: { font: { provider: pack.provider, loader: createFontLoader(pack.faces), display: 'reserve' } },
      modal: { locale: 'zh_CN' },
    }),
  ],
  editorProps: { attributes: { 'aria-label': '文档编辑区', role: 'textbox' } },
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
  status.textContent = '已保存到 HTML 文本框。';
});
bind('import-html', () => {
  editor.commands.setContent(source.value);
  status.textContent = '已从 HTML 文本框打开。';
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
