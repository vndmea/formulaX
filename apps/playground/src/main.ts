/// <reference types="vite/client" />
import { mountReadonlyFormula } from '@formulaxjs/formula-editor/readonly';
import { createFontPack, createKaTeXFontPack } from '@formulaxjs/formula-fonts';
import { createFontLoader } from '@formulaxjs/formula-fonts/browser';
import { bindDemoFonts } from '../../demo-fonts/settings';
import { customManifest } from '../../demo-fonts/custom-manifest';
import { createFormulaEditor } from '@formulaxjs/formula-editor/browser';
import type { FormulaEditorHandle, FormulaEditorMountPlugin } from '@formulaxjs/formula-editor/browser';
import {
  createApiPresetStorage,
  createFormulaToolbar,
  createLocalStorageUsageStorage,
  createToolbarUsage,
} from '@formulaxjs/formula-editor/toolbar';
import type { ToolbarOptions, ToolbarUsage } from '@formulaxjs/formula-editor/toolbar';
import { createDemoPresetApi } from '../../demo-presets/storage';
import { mountNumberingDemo } from './numbering-demo';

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

const FREQUENT_DEFAULT_LAYOUT = [
  { id: 'templates' }, { id: 'symbols' }, { id: 'tools' },
] as const satisfies NonNullable<ToolbarOptions['layout']>;

const editorHost = document.querySelector<HTMLElement>('#editor');
const layoutSelector = document.querySelector<HTMLSelectElement>('#toolbar-layout');
const frequentToggle = document.querySelector<HTMLInputElement>('#toolbar-frequent');
const storageSelector = document.querySelector<HTMLSelectElement>('#preset-storage');
const apiControls = document.querySelector<HTMLElement>('#preset-api-controls');
const apiStatus = document.querySelector<HTMLOutputElement>('#preset-api-status');
const fontSelector = document.querySelector<HTMLSelectElement>('#formula-font');
const licenseLink = document.querySelector<HTMLAnchorElement>('#formula-font-license');
const previewHost = document.querySelector<HTMLElement>('#readonly-preview');
if (!editorHost || !layoutSelector || !frequentToggle || !storageSelector || !apiControls
  || !apiStatus || !fontSelector || !licenseLink || !previewHost) {
  throw new Error('Playground requires the editor host and toolbar layout controls.');
}

const getFont = bindDemoFonts(
  fontSelector, licenseLink, import.meta.env.BASE_URL, createKaTeXFontPack,
  options => createFontPack(customManifest, options), createFontLoader,
);

const api = createDemoPresetApi();
const apiStorage = createApiPresetStorage({ url: '/demo/formula-presets', request: api.request });
let usage: ToolbarUsage | undefined;

function playgroundToolbar(
  selector: HTMLSelectElement,
  frequent: HTMLInputElement,
  storage: HTMLSelectElement,
): FormulaEditorMountPlugin {
  return {
    id: 'playground-toolbar',
    mount(context) {
      let dispose: (() => void) | undefined;
      function renderToolbar(): void {
        dispose?.();
        dispose = undefined;
        const minimal = selector.value === 'minimal';
        const apiSelected = storage.value === 'api';
        const layout = frequent.checked
          ? [{ id: 'frequent' } as const, ...(minimal ? MINIMAL_LAYOUT : FREQUENT_DEFAULT_LAYOUT)]
          : minimal ? MINIMAL_LAYOUT : undefined;
        if (frequent.checked) {
          usage ??= createToolbarUsage({ storage: createLocalStorageUsageStorage('demo.playground') });
        }
        const options: ToolbarOptions = {
          locale: 'en',
          layout,
          presets: apiSelected ? { storage: apiStorage } : undefined,
        };
        const toolbar = createFormulaToolbar(options, frequent.checked ? { usage } : undefined);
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
      for (const control of [selector, frequent, storage]) {
        control.addEventListener('change', renderToolbar, { signal: context.signal });
      }
      return () => dispose?.();
    },
  };
}

const toolbarPlugin = playgroundToolbar(layoutSelector, frequentToggle, storageSelector);
function openEditor(host: HTMLElement, latex: string): FormulaEditorHandle {
  const editor = createFormulaEditor({ el: host, font: getFont(), plugins: [toolbarPlugin] });
  editor.loadLatex(latex);
  return editor;
}

let editor = openEditor(editorHost, DEFAULT_LATEX);

const showStorageControls = (): void => {
  apiControls.hidden = storageSelector.value !== 'api';
  apiStatus.textContent = '';
};

showStorageControls();
storageSelector.addEventListener('change', showStorageControls);
document.querySelector('#fail-preset-read')?.addEventListener('click', () => {
  api.failNext('GET');
  storageSelector.dispatchEvent(new Event('change'));
  apiStatus.textContent = 'The next API read will fail once.';
});
document.querySelector('#fail-preset-write')?.addEventListener('click', () => {
  api.failNext('PUT');
  apiStatus.textContent = 'The next API write will fail once.';
});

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
const numberingExample = document.querySelector<HTMLDetailsElement>('#numbering-example')!;
let numberingDemo: ReturnType<typeof mountNumberingDemo> | undefined;
numberingExample.addEventListener('toggle', () => {
  if (!numberingExample.open || numberingDemo) return;
  numberingDemo = mountNumberingDemo(document.querySelector<HTMLElement>('#numbering-demo')!, getFont);
});

fontSelector.addEventListener('change', () => {
  const latex = editor.getLatex();
  editor.destroy();
  editor = openEditor(editorHost, latex);
  resetPreview(previewHost);
  numberingDemo?.refreshFont();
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
  editor = openEditor(editorHost, savedLatex);
  editor.focus();
});

window.addEventListener('pagehide', (event) => {
  if (event.persisted) return;
  editor.destroy();
  if (preview?.ok) preview.destroy();
  usage?.dispose();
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
