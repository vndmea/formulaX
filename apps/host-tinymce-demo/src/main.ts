/// <reference types="vite/client" />
import type { Editor, RawEditorOptions, TinyMCE } from 'tinymce';
import { registerFormulaXTinyMCE, type HostOptions } from '@formulaxjs/tinymce';
import { createKaTeXFontPack } from '@formulaxjs/fonts';
import { createFontLoader } from '@formulaxjs/fonts/browser';
import { demoHostExtensions } from '../../demo-extensions/options';
import { sampleContent } from '../../demo-hosts/content';
import '../../demo-hosts/style.css';
import './style.css';

interface DemoTestApi {
  ready(): boolean;
  getData(): string;
  setData(html: string): void;
  editor(mode?: 'classic' | 'inline'): Editor | undefined;
}
declare global {
  interface Window {
    tinymce?: TinyMCE;
    __fxTinyMceTestApi?: DemoTestApi;
  }
}

function element<T extends HTMLElement>(id: string): T {
  const found = document.getElementById(id);
  if (!found) throw new Error('Missing demo control: ' + id);
  return found as T;
}

const base = new URL(import.meta.env.BASE_URL, document.baseURI);
const vendor = new URL('vendor/tinymce/', base);
const status = element<HTMLParagraphElement>('status');

function localEngine(): Promise<TinyMCE> {
  return new Promise((resolve, reject) => {
    const engine = document.createElement('script');
    engine.src = new URL('tinymce.min.js', vendor).href;
    engine.onload = () => window.tinymce ? resolve(window.tinymce) : reject(new Error('TinyMCE did not register'));
    engine.onerror = () => reject(new Error('TinyMCE assets could not be loaded'));
    document.head.append(engine);
  });
}

async function init(): Promise<void> {
  const tinymce = await localEngine();
  const pack = createKaTeXFontPack({ resolveUrl: (name) => new URL(name, base).href });
  const font = { provider: pack.provider, loader: createFontLoader(pack.faces), display: 'reserve' as const };
  registerFormulaXTinyMCE(tinymce, {
    ...demoHostExtensions(),
    editor: { font }, modal: { locale: 'en' }, widgetFontSize: 21,
    numbering: { startNumber: 3, leader: 'dots', formatNumber: '({n})', formatRef: '[formula {n}]' },
  });

  const shared: RawEditorOptions = {
    base_url: vendor.href.replace(/\/$/, ''),
    suffix: '.min',
    license_key: 'gpl',
    promotion: false,
    branding: false,
    menubar: false,
    statusbar: false,
    plugins: 'formulax',
    toolbar: 'undo redo | bold italic | formulax formulaxreference',
  };
  const classicHost = element<HTMLTextAreaElement>('classic');
  const inlineHost = element<HTMLElement>('inline');
  classicHost.value = sampleContent(document, 'long-example');
  inlineHost.innerHTML = sampleContent(document, 'inline-example');

  const inlineOptions = { numbering: { startNumber: 9, formatRef: '[inline {n}]' } } satisfies HostOptions;
  const [classicEditor] = await tinymce.init({ ...shared, target: classicHost, height: 300, resize: false });
  const [inlineEditor] = await tinymce.init({
    ...shared, target: inlineHost, inline: true, formulax_options: inlineOptions,
  });
  const getEditor = (mode: 'classic' | 'inline' = 'classic') => mode === 'inline' ? inlineEditor : classicEditor;
  window.__fxTinyMceTestApi = {
    ready: () => Boolean(classicEditor?.initialized && !classicEditor.removed && inlineEditor?.initialized),
    getData: () => classicEditor.getContent(),
    setData: (html) => classicEditor.setContent(html),
    editor: getEditor,
  };
  status.textContent = '';

  function bindFormula(button: string, mode: 'classic' | 'inline', display: 'inline' | 'block'): void {
    element<HTMLButtonElement>(button).addEventListener('click', () => {
      const editor = getEditor(mode);
      if (!editor?.removed) editor?.execCommand('FormulaXInsert', false, { display });
    });
  }
  bindFormula('classic-inline', 'classic', 'inline');
  bindFormula('classic-block', 'classic', 'block');
  bindFormula('inline-formula', 'inline', 'inline');
  bindFormula('inline-block', 'inline', 'block');
  element<HTMLButtonElement>('inline-reference').addEventListener('click', () => inlineEditor.execCommand('FormulaXInsertReference'));
  const narrower = element<HTMLButtonElement>('classic-narrow');
  const panel = element<HTMLElement>('classic-panel');
  narrower.addEventListener('click', () => {
    const active = panel.toggleAttribute('data-narrow');
    narrower.setAttribute('aria-pressed', String(active));
    narrower.textContent = active ? 'Restore editor width' : 'Narrow editor';
  });
  const source = element<HTMLTextAreaElement>('serialized');
  element<HTMLButtonElement>('save-html').addEventListener('click', () => {
    source.value = classicEditor.getContent();
    status.textContent = 'Saved the document to the HTML field.';
  });
  element<HTMLButtonElement>('load-html').addEventListener('click', () => {
    classicEditor.setContent(source.value);
    status.textContent = 'Reopened the document from the HTML field.';
  });
}

element<HTMLAnchorElement>('tiny-license').href = new URL('license.md', vendor).href;
element<HTMLAnchorElement>('tiny-notices').href = new URL('notices.txt', vendor).href;
status.textContent = 'Loading editors…';
void init().catch((error: unknown) => {
  status.textContent = error instanceof Error ? error.message : 'The editors could not be initialized.';
});
