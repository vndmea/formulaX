import { createFormulaEditor } from '@formulaxjs/formula-editor/browser';
import type { FormulaEditorHandle } from '@formulaxjs/formula-editor/browser';
import type { FormulaStructure } from '@formulaxjs/formula-editor';

/**
 * PG-01：playground 改用重构分支编辑器（@formulaxjs/formula-editor 的 ./browser 入口）。
 * 极简页面：初始 LaTeX 载入、插入分数、插入结构、保存、按保存结果重开。
 * 旧版 kity 的分组弹出工具栏与 i18n 属已登记限制，不在此移植。
 */

const DEFAULT_LATEX = 'x=\\frac{-b\\pm\\sqrt{b^{2}-4ac}}{2a}';

interface Template {
  readonly id: string;
  readonly label: string;
  readonly structure: FormulaStructure;
}

const TEMPLATES: readonly Template[] = [
  { id: 'insert-int', label: 'Insert \\int', structure: { type: 'operator', command: 'int' } },
  { id: 'insert-sum', label: 'Insert \\sum', structure: { type: 'operator', command: 'sum' } },
  { id: 'insert-lim', label: 'Insert \\lim', structure: { type: 'operator', command: 'lim' } },
  { id: 'insert-sin', label: 'Insert \\sin', structure: { type: 'function', name: 'sin' } },
  { id: 'insert-log', label: 'Insert \\log', structure: { type: 'function', name: 'log' } },
  { id: 'insert-times', label: 'Insert \\times', structure: { type: 'symbol', command: 'times' } },
  { id: 'insert-alpha', label: 'Insert \\alpha', structure: { type: 'symbol', command: 'alpha' } },
  { id: 'insert-matrix', label: 'Insert matrix 2×2', structure: { type: 'matrix', rows: 2, columns: 2, env: 'matrix' } },
  { id: 'insert-pmatrix', label: 'Insert pmatrix 2×2', structure: { type: 'matrix', rows: 2, columns: 2, env: 'pmatrix' } },
  { id: 'insert-bmatrix', label: 'Insert bmatrix 2×2', structure: { type: 'matrix', rows: 2, columns: 2, env: 'bmatrix' } },
  { id: 'insert-cases', label: 'Insert cases 2×2', structure: { type: 'matrix', rows: 2, columns: 2, env: 'cases' } },
];

const editorHost = document.querySelector<HTMLElement>('#editor');
if (!editorHost) {
  throw new Error('Playground requires a #editor host element.');
}

let editor: FormulaEditorHandle = createFormulaEditor({ el: editorHost });
editor.loadLatex(DEFAULT_LATEX);

const savedOutput = document.querySelector<HTMLOutputElement>('#saved-latex');
let savedLatex: string | undefined;

function showSaved(text: string): void {
  if (savedOutput) {
    savedOutput.textContent = text;
  }
}

document.querySelector('#insert-fraction')?.addEventListener('click', () => {
  editor.insertFraction();
});

const templateBar = document.querySelector('#playground-templates');
if (templateBar) {
  for (const template of TEMPLATES) {
    const button = document.createElement('button');
    button.type = 'button';
    button.id = template.id;
    button.textContent = template.label;
    button.addEventListener('click', () => {
      editor.insertStructure(template.structure);
    });
    templateBar.appendChild(button);
  }
}

document.querySelector('#save-latex')?.addEventListener('click', () => {
  const saved = editor.save();
  if (saved.ok) {
    savedLatex = saved.latex;
    showSaved(saved.latex);
    return;
  }
  showSaved(saved.reason === 'empty' ? 'Enter a formula' : 'Fill each slot');
});

document.querySelector('#reopen-latex')?.addEventListener('click', () => {
  if (savedLatex === undefined) {
    return;
  }
  editor.destroy();
  editor = createFormulaEditor({ el: editorHost });
  editor.loadLatex(savedLatex);
  editor.focus();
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