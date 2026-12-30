/// <reference types="vite/client" />
import { mountReadonlyFormula } from '@formulaxjs/formula-editor/readonly';
import { createFontPack, createKaTeXFontPack } from '@formulaxjs/formula-fonts';
import { createFontLoader } from '@formulaxjs/formula-fonts/browser';
import { bindDemoFonts } from '../../demo-fonts/settings';
import { customManifest } from '../../demo-fonts/custom-manifest';
import { createFormulaEditor } from '@formulaxjs/formula-editor/browser';
import type { FormulaEditorHandle, FormulaEditorMountPlugin } from '@formulaxjs/formula-editor/browser';
import {
  createFormulaToolbar,
  createLocalStorageUsageStorage,
  createToolbarUsage,
} from '@formulaxjs/formula-editor/toolbar';
import type { ToolbarOptions } from '@formulaxjs/formula-editor/toolbar';

const DEFAULT_LATEX = 'x=\\frac{-b\\pm\\sqrt{b^{2}-4ac}}{2a}';

const MINIMAL_LAYOUT = [
  { id: 'tools', children: [
    { type: 'item', id: 'u.undo' },
    { type: 'item', id: 'u.redo' },
  ] },
  { id: 'templates', children: [
    { type: 'item', id: 't.fraction' },
    { type: 'item', id: 't.root' },
    { type: 'item', id: 't.sup' },
    { type: 'item', id: 't.sub' },
    { type: 'item', id: 't.parens' },
  ] },
  { id: 'symbols', children: [
    { type: 'item', id: 's.pi' },
    { type: 'item', id: 's.times' },
    { type: 'item', id: 's.le' },
  ] },
] as const satisfies NonNullable<ToolbarOptions['layout']>;

const editorHost = document.querySelector<HTMLElement>('#editor');
const layoutSelector = document.querySelector<HTMLSelectElement>('#toolbar-layout');
const fontSelector = document.querySelector<HTMLSelectElement>('#formula-font');
const licenseLink = document.querySelector<HTMLAnchorElement>('#formula-font-license');
const previewHost = document.querySelector<HTMLElement>('#readonly-preview');
if (!editorHost || !layoutSelector || !fontSelector || !licenseLink || !previewHost) {
  throw new Error('Playground requires the editor host and toolbar layout controls.');
}

const getFont = bindDemoFonts(
  fontSelector, licenseLink, import.meta.env.BASE_URL, createKaTeXFontPack,
  options => createFontPack(customManifest, options), createFontLoader,
);

const usage = createToolbarUsage({ storage: createLocalStorageUsageStorage('demo.playground') });

function playgroundToolbar(selector: HTMLSelectElement): FormulaEditorMountPlugin {
  return {
    id: 'playground-toolbar',
    mount(context) {
      let dispose: (() => void) | undefined;
      function renderToolbar(): void {
        dispose?.();
        dispose = undefined;
        const choice = selector.value;
        const options: ToolbarOptions = choice === 'minimal'
          ? { locale: 'en', layout: MINIMAL_LAYOUT }
          : { locale: 'en', preset: choice === 'full' ? 'full' : 'standard' };
        const toolbar = createFormulaToolbar(options, choice === 'minimal' ? undefined : { usage });
        const binding = new AbortController();
        try {
          const unmount = toolbar.mount({ ...context, signal: binding.signal });
          dispose = () => {
            binding.abort();
            unmount();
          };
        } catch (error) {
          binding.abort();
          throw error;
        }
      }
      renderToolbar();
      selector.addEventListener('change', renderToolbar, { signal: context.signal });
      return () => dispose?.();
    },
  };
}

function openEditor(host: HTMLElement, selector: HTMLSelectElement, latex: string): FormulaEditorHandle {
  const editor = createFormulaEditor({ el: host, font: getFont(), plugins: [playgroundToolbar(selector)] });
  editor.loadLatex(latex);
  return editor;
}

let editor = openEditor(editorHost, layoutSelector, DEFAULT_LATEX);

const savedOutput = document.querySelector<HTMLOutputElement>('#saved-latex');
let savedLatex: string | undefined;
let preview: ReturnType<typeof mountReadonlyFormula> | undefined;

function resetPreview(host: HTMLElement): void {
  if (preview?.ok) preview.destroy();
  preview = mountReadonlyFormula(savedLatex ?? DEFAULT_LATEX, {
    container: host, font: getFont(), fontSize: 32,
  });
}

resetPreview(previewHost);

fontSelector.addEventListener('change', () => {
  const latex = editor.getLatex();
  editor.destroy();
  editor = openEditor(editorHost, layoutSelector, latex);
  resetPreview(previewHost);
});

function showSaved(text: string): void {
  if (savedOutput) {
    savedOutput.textContent = text;
  }
}

document.querySelector('#save-latex')?.addEventListener('click', () => {
  const saved = editor.save();
  if (saved.ok) {
    savedLatex = saved.latex;
    showSaved(saved.latex);
    if (preview?.ok) preview.update(saved.latex);
    return;
  }
  showSaved(saved.reason === 'empty' ? 'Enter a formula' : 'Fill each slot');
});

document.querySelector('#reopen-latex')?.addEventListener('click', () => {
  if (savedLatex === undefined) {
    return;
  }
  editor.destroy();
  editor = openEditor(editorHost, layoutSelector, savedLatex);
  editor.focus();
});

window.addEventListener('pagehide', (event) => {
  if (event.persisted) return;
  editor.destroy();
  if (preview?.ok) preview.destroy();
  usage.dispose();
});

// 冒烟测试入口：只读句柄，供 Playwright 断言使用（不参与页面逻辑）。
// 用 getter 而不是快照，重开后取到的仍是当前句柄。
declare global {
  interface Window {
    readonly playgroundEditor: FormulaEditorHandle;
  }
}

Object.defineProperty(window, 'playgroundEditor', {
  get: () => editor,
  configurable: true,
});