/// <reference types="vite/client" />
import { Bold, ClassicEditor, Essentials, Paragraph } from 'ckeditor5';
import type { EditorConfig } from 'ckeditor5';
import 'ckeditor5/ckeditor5.css';
import {
  DEFAULT_BUTTON_NAME,
  DEFAULT_BLOCK_MODEL_NAME,
  DEFAULT_REFERENCE_BUTTON_NAME,
  DEFAULT_MODEL_NAME,
  FormulaX,
} from '@formulaxjs/ckeditor5';
import type { CKEditorOptions } from '@formulaxjs/ckeditor5';
import { createBrowserMetrics } from '@formulaxjs/core/browser';
import type { BrowserFontOptions } from '@formulaxjs/core/browser';
import { mountReadonly } from '@formulaxjs/core/readonly';
import { createFontPack, createKaTeXFontPack } from '@formulaxjs/fonts';
import { createFontLoader } from '@formulaxjs/fonts/browser';
import { bindDemoFonts } from '../../demo-fonts/settings';
import { customManifest } from '../../demo-fonts/custom-manifest';
import { createApiPresetStorage, createLocalStorageUsageStorage } from '@formulaxjs/core/toolbar';
import { createDemoPresetApi } from '../../demo-presets/storage';
import { demoHostExtensions } from '../../demo-extensions/options';
import { sampleContent } from '../../demo-hosts/content';
import '../../demo-hosts/style.css';
import './style.css';

/**
 * CKEditor 5 宿主演示页使用真实编辑器与 FormulaX 适配器
 * `@formulaxjs/ckeditor5`。
 *
 * 页面要素与验收场景对应：
 * - 两个宿主字段（#editor-a / #editor-b）：多字段隔离 AC26/F02；
 * - 每个字段一个 CKEditor 实例，工具栏提供公式和引用按钮；
 * - 只读展示区两处（#readonly-primary / #readonly-secondary）：多处只读，
 *   渲染字段 A 的当前值（宿主文档变更时更新）；
 * - 外部改写按钮：AC27/F03 快照语义（弹窗打开期间宿主值被外部改写）；
 * - 销毁按钮：AC28/F04 打开中宿主卸载。
 */

type FieldId = 'a' | 'b';

interface DemoModelElement {
  is(type: string, name: string): boolean;
  getAttribute(name: string): unknown;
  getChildren?(): Iterable<unknown>;
}

interface DemoModelWriter {
  createElement(name: string, attrs: Record<string, unknown>): unknown;
  setAttribute(name: string, value: unknown, node: unknown): void;
  append(node: unknown, parent: unknown): void;
}

interface DemoEditorLike {
  destroy: () => Promise<void>;
  getData: () => string;
  setData: (html: string) => void;
  model: {
    document: {
      on: (event: string, callback: () => void) => void;
      getRoot: () => unknown;
    };
    change: (callback: (writer: DemoModelWriter) => void) => void;
  };
}

interface ReadonlyState {
  ok: boolean;
  latex: string;
}

declare global {
  interface Window {
    __fxHostTestApi: {
      ready(field: FieldId): boolean;
      getData(field: FieldId): string;
      setData(field: FieldId, html: string): void;
      getFormulaLatex(field: FieldId): string | null;
      externalModify(field: FieldId, latex: string): void;
      getReadonlyState(): ReadonlyState | null;
      getReadonlyRenderCount(): number;
      destroyEditor(field: FieldId): Promise<void>;
    };
  }
}

function queryRequiredElement<T extends Element>(selector: string): T {
  const element = document.querySelector<T>(selector);
  if (!element) {
    throw new Error(`Required element not found: ${selector}`);
  }
  return element;
}

const app = queryRequiredElement<HTMLDivElement>('#app');
const blank = new URLSearchParams(window.location.search).get('document') === 'empty';
const initialContent = blank ? '' : sampleContent(document);

app.innerHTML = `
  <main class="demo-shell">
    <header class="demo-header">
      <h1>FormulaX for CKEditor 5</h1>
      <p>Edit formulas in two independent fields and see field A update in both read-only previews.</p>
      <div class="demo-fonts">
        <label for="formula-font">Math font</label>
        <select id="formula-font">
          <option value="katex">KaTeX</option>
          <option value="system">System font</option>
          <option value="custom">Custom example (x, y)</option>
        </select>
        <a id="formula-font-license">Math font license</a>
      </div>
    </header>

    <section class="demo-panel" aria-labelledby="editor-a-title">
      <h2 id="editor-a-title">Document editor</h2>
      <div id="editor-a">${initialContent}</div>
      <div class="demo-actions">
        <button id="insert-numbered-block" type="button">Insert block formula</button>
      </div>
    </section>

    <section class="demo-panel demo-source" aria-labelledby="document-html-title">
      <h2 id="document-html-title"><label for="document-html">Document HTML</label></h2>
      <textarea id="document-html" rows="5" spellcheck="false"></textarea>
      <div class="demo-actions">
        <button id="save-html" type="button">Save HTML</button>
        <button id="load-html" type="button">Reopen HTML</button>
      </div>
    </section>

    <section class="demo-panel" aria-labelledby="editor-b-title">
      <h2 id="editor-b-title">Second editor</h2>
      <div id="editor-b"></div>
    </section>

    <section class="demo-panel" aria-labelledby="previews-title">
      <h2 id="previews-title">Read-only previews</h2>
      <div id="readonly-primary" class="fx-host-readonly-spot" data-state="empty" aria-label="Read-only formula"></div>
      <div id="readonly-secondary" class="fx-host-readonly-spot" data-state="empty" aria-label="Read-only formula copy"></div>
      <div class="demo-actions">
        <button id="external-modify" type="button">Replace the latest formula in field A with y+9</button>
        <button id="destroy-a" type="button">Remove editor A</button>
      </div>
      <p id="demo-status" class="demo-status" role="status"></p>
    </section>
  </main>
`;

const fontSelector = queryRequiredElement<HTMLSelectElement>('#formula-font');
const getFont = bindDemoFonts(
  fontSelector, queryRequiredElement<HTMLAnchorElement>('#formula-font-license'),
  import.meta.env.BASE_URL, createKaTeXFontPack,
  options => createFontPack(customManifest, options), createFontLoader,
);
const statusElement = queryRequiredElement<HTMLParagraphElement>('#demo-status');
const readonlySpots = [
  queryRequiredElement<HTMLElement>('#readonly-primary'),
  queryRequiredElement<HTMLElement>('#readonly-secondary'),
];

function setStatus(message: string): void {
  statusElement.textContent = message;
}

/**
 * 适配器的模型元素约定：
 * 元素名 = DEFAULT_MODEL_NAME 导出值；LaTeX 存于 'latex' 属性
 */
const LATEX_ATTRIBUTE = 'latex';
const api = createDemoPresetApi();
const apiStorage = createApiPresetStorage({ url: '/demo/formula-presets', request: api.request });
const showFrequentExample = new URLSearchParams(window.location.search).has('frequent');

interface TrackedEditor {
  editor: DemoEditorLike;
  ready: boolean;
  setFontOptions: (font?: BrowserFontOptions) => void;
}

const tracked: Record<FieldId, TrackedEditor | null> = { a: null, b: null };

let readonlyRenderCount = 0;
let readonlyState: ReadonlyState | null = null;
let readonlyMetrics: ReturnType<typeof createBrowserMetrics> | undefined;
type ReadonlyMount = Extract<ReturnType<typeof mountReadonly>, { ok: true }>;
const readonlyMounts = new Map<HTMLElement, ReadonlyMount>();

function clearReadonlySpot(spot: HTMLElement): void {
  readonlyMounts.get(spot)?.destroy();
  readonlyMounts.delete(spot);
  spot.replaceChildren();
}

function getRootChildren(editor: DemoEditorLike): unknown[] {
  const root = editor.model.document.getRoot() as
    | { getChildren?: () => Iterable<unknown> }
    | null
    | undefined;
  if (!root || typeof root.getChildren !== 'function') {
    return [];
  }
  return Array.from(root.getChildren());
}

/**
 * 递归收集模型树中的公式元素（inline object，嵌套在 paragraph 之下，而非根直接子节点）。
 */
function collectFormulaElements(nodes: Iterable<unknown>): DemoModelElement[] {
  const result: DemoModelElement[] = [];
  const stack = Array.from(nodes) as DemoModelElement[];
  while (stack.length > 0) {
    const element = stack.pop();
    if (!element || typeof element.is !== 'function') {
      continue;
    }
    if (element.is('element', DEFAULT_MODEL_NAME) || element.is('element', DEFAULT_BLOCK_MODEL_NAME)) {
      result.push(element);
      continue;
    }
    if (typeof element.getChildren === 'function') {
      stack.push(...Array.from(element.getChildren()) as DemoModelElement[]);
    }
  }
  return result;
}

function readFormulaLatexFromModel(editor: DemoEditorLike): string | null {
  for (const formula of collectFormulaElements(getRootChildren(editor))) {
    const latex = formula.getAttribute?.(LATEX_ATTRIBUTE);
    if (typeof latex === 'string' && latex) {
      return latex;
    }
  }
  return null;
}

function renderReadonlySpot(spot: HTMLElement, latex: string): 'valid' | 'invalid' {
  readonlyMetrics ??= createBrowserMetrics(app);
  const existing = readonlyMounts.get(spot);
  if (existing) {
    if (existing.update(latex).ok) {
      spot.dataset.state = 'valid';
      return 'valid';
    }
    clearReadonlySpot(spot);
  } else {
    const result = mountReadonly(latex, {
      container: spot,
      font: getFont(),
      metrics: readonlyMetrics,
      fontSize: 32,
      display: 'block',
    });
    if (result.ok) {
      readonlyMounts.set(spot, result);
      spot.dataset.state = 'valid';
      return 'valid';
    }
  }

  // 无效串容错：显示占位，不抛错，页面继续可用。
  spot.dataset.state = 'invalid';
  spot.dataset.invalidLatex = latex;
  return 'invalid';
}

function scheduleReadonlyRefresh(): void {
  // 模型变更后同步重渲染两处只读展示（写回刷新 / 多处只读）。
  const source = tracked.a;
  const latex = source && source.ready ? readFormulaLatexFromModel(source.editor) : null;

  readonlyRenderCount += 1;

  if (latex === null) {
    readonlyState = null;
    for (const spot of readonlySpots) {
      clearReadonlySpot(spot);
      spot.removeAttribute('data-invalid-latex');
      spot.dataset.state = 'empty';
    }
    return;
  }

  let allValid = true;
  for (const spot of readonlySpots) {
    spot.removeAttribute('data-invalid-latex');
    if (renderReadonlySpot(spot, latex) === 'invalid') {
      allValid = false;
    }
  }
  readonlyState = { ok: allValid, latex };
}

async function createFieldEditor(container: HTMLElement, field: FieldId): Promise<void> {
  const config = {
    licenseKey: 'GPL',
    plugins: [Essentials, Paragraph, Bold, FormulaX],
    toolbar: [DEFAULT_BUTTON_NAME, DEFAULT_REFERENCE_BUTTON_NAME],
    formulaX: {
      ...demoHostExtensions(),
      numbering: { leader: 'dots' },
      modal: { locale: 'en' },
      editor: {
        font: getFont(),
        toolbar: {
          presets: field === 'b' ? { storage: apiStorage } : showFrequentExample ? {} : undefined,
          ...(showFrequentExample ? {
            layout: [{ id: 'frequent' }, { id: 'templates' }, { id: 'symbols' }, { id: 'tools' }],
            frequent: { storage: createLocalStorageUsageStorage('demo.ckeditor5.' + field) },
          } : {}),
        },
      },
    },
  } satisfies EditorConfig & { formulaX: CKEditorOptions };
  const editor = await ClassicEditor.create(container, config);
  const like = editor as unknown as DemoEditorLike;
  const plugin = editor.plugins.get(FormulaX);
  plugin.setFontOptions(getFont());
  if (field === 'a') {
    queryRequiredElement<HTMLButtonElement>('#insert-numbered-block').addEventListener('click', () => {
      if (editor.state !== 'destroyed') editor.execute(DEFAULT_BUTTON_NAME, { display: 'block' });
    });
  }
  tracked[field] = { editor: like, ready: true, setFontOptions: font => plugin.setFontOptions(font) };
  like.model.document.on('change:data', () => {
    scheduleReadonlyRefresh();
  });
  if (field === 'a') {
    scheduleReadonlyRefresh();
  }
}

window.__fxHostTestApi = {
  getData(field) { return tracked[field]?.editor.getData() ?? ''; },
  setData(field, html) { tracked[field]?.editor.setData(html); },
  ready(field) {
    return tracked[field]?.ready === true;
  },
  getFormulaLatex(field) {
    const entry = tracked[field];
    if (!entry || !entry.ready) {
      return null;
    }
    return readFormulaLatexFromModel(entry.editor);
  },
  externalModify(field, latex) {
    // 外部改写：模拟宿主在弹窗打开期间直接改模型值。
    const entry = tracked[field];
    if (!entry || !entry.ready) {
      return;
    }
    entry.editor.model.change((writer) => {
      const [existing] = collectFormulaElements(getRootChildren(entry.editor));
      if (existing) {
        writer.setAttribute(LATEX_ATTRIBUTE, latex, existing);
        return;
      }
      const paragraph = getRootChildren(entry.editor).find(
        (child) => (child as DemoModelElement).is?.('element', 'paragraph'),
      );
      if (paragraph === undefined) {
        return;
      }
      const formula = writer.createElement(DEFAULT_MODEL_NAME, {
        [LATEX_ATTRIBUTE]: latex,
      });
      writer.append(formula, paragraph);
    });
    // 模型 change:data 监听已驱动只读区刷新。
  },
  getReadonlyState() {
    return readonlyState;
  },
  getReadonlyRenderCount() {
    return readonlyRenderCount;
  },
  async destroyEditor(field) {
    // 宿主卸载：弹窗可能仍打开；适配器应随宿主销毁清理自身。
    const entry = tracked[field];
    tracked[field] = null;
    if (field === 'a') {
      for (const spot of readonlySpots) clearReadonlySpot(spot);
      readonlyMetrics?.destroy();
      readonlyMetrics = undefined;
    }
    if (!entry) {
      return;
    }
    entry.ready = false;
    await entry.editor.destroy();
    if (field === 'a') {
      scheduleReadonlyRefresh();
    }
  },
};

fontSelector.addEventListener('change', () => {
  const font = getFont();
  for (const entry of Object.values(tracked)) entry?.setFontOptions(font);
  for (const spot of readonlySpots) clearReadonlySpot(spot);
  scheduleReadonlyRefresh();
});

queryRequiredElement<HTMLButtonElement>('#external-modify').addEventListener('click', () => {
  window.__fxHostTestApi.externalModify('a', 'y+9');
  setStatus('Field A was updated to y+9. An open formula editor keeps its original value.');
});

queryRequiredElement<HTMLButtonElement>('#destroy-a').addEventListener('click', () => {
  void window.__fxHostTestApi.destroyEditor('a').then(() => {
    setStatus('Editor A was removed.');
  });
});

const source = queryRequiredElement<HTMLTextAreaElement>('#document-html');
queryRequiredElement<HTMLButtonElement>('#save-html').addEventListener('click', () => {
  if (!tracked.a) return;
  source.value = tracked.a.editor.getData();
  setStatus('Saved the document to the HTML field.');
});
queryRequiredElement<HTMLButtonElement>('#load-html').addEventListener('click', () => {
  if (!tracked.a) return;
  tracked.a.editor.setData(source.value);
  setStatus('Reopened the document from the HTML field.');
});

window.addEventListener('beforeunload', () => {
  void window.__fxHostTestApi.destroyEditor('a');
  void window.__fxHostTestApi.destroyEditor('b');
});

async function init(): Promise<void> {
  setStatus('Loading editors…');
  try {
    await createFieldEditor(queryRequiredElement<HTMLDivElement>('#editor-a'), 'a');
    await createFieldEditor(queryRequiredElement<HTMLDivElement>('#editor-b'), 'b');
    setStatus('');
  } catch (error) {
    console.error('[host-ckeditor5-demo] init failed:', error);
    setStatus(
      error instanceof Error ? error.message : 'The editors could not be initialized.',
    );
  }
}

void init();
