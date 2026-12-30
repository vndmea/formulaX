import { createFormulaEditor } from '../../src/browser';
import type { FormulaEditorHandle, FormulaEditorOptions } from '../../src/browser';
import type { FormulaStructure } from '../../src/index';
import { createBrowserMetrics } from '../../src/metrics/browser';
import { renderFormula } from '../../src/readonly';

const container = document.querySelector<HTMLElement>('#formula')!;
const result = document.querySelector<HTMLOutputElement>('#result')!;
let editor = createFormulaEditor({ el: container });
let savedLatex: string | undefined;

declare global {
  interface Window {
    formulaDemo: {
      readonly editor: FormulaEditorHandle;
      mount(options: FormulaEditorOptions): FormulaEditorHandle;
      renderReadonly(latex: string, target: HTMLElement, fontSize: number, displayMode?: boolean, fixed?: boolean): void;
    };
  }
}

window.formulaDemo = {
  get editor() {
    return editor;
  },
  mount: createFormulaEditor,
  renderReadonly(latex, target, fontSize, displayMode, fixed) {
    const browserMetrics = fixed ? undefined : createBrowserMetrics(target);
    const metrics = browserMetrics ?? {
      measureText: (text: string, style: { fontSize: number }) => ({
        width: text.length * style.fontSize / 2,
        height: style.fontSize,
      }),
    };
    try {
      const rendered = renderFormula(latex, { document, metrics, fontSize, displayMode });
      if (!rendered.ok) throw new Error(JSON.stringify(rendered.diagnostics));
      target.appendChild(rendered.element);
    } finally {
      browserMetrics?.destroy();
    }
  },
};

document.querySelector('#insert')?.addEventListener('click', () => {
  editor.insertFraction();
});

// Phase-3 toolbar (EDITOR-005): big operators, functions, common symbols and
// 2x2 matrix environments, inserted through the same editor.insertStructure
// kernel command that the import path uses.
interface PhaseThreeTemplate {
  id: string;
  label: string;
  structure: FormulaStructure;
}

const phaseThreeTemplates: PhaseThreeTemplate[] = [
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

const phaseThreeToolbar = document.createElement('div');
phaseThreeToolbar.id = 'phase-three-toolbar';
for (const template of phaseThreeTemplates) {
  const button = document.createElement('button');
  button.type = 'button';
  button.id = template.id;
  button.textContent = template.label;
  button.addEventListener('click', () => {
    editor.insertStructure(template.structure);
  });
  phaseThreeToolbar.appendChild(button);
}
// Placed before #insert so the existing focus order (surface -> #save,
// #insert -> surface on Shift+Tab) stays intact.
document.querySelector('#insert')?.before(phaseThreeToolbar);

document.querySelector('#save')?.addEventListener('click', () => {
  const saved = editor.save();
  if (saved.ok) {
    savedLatex = saved.latex;
    result.textContent = saved.latex;
  } else {
    result.textContent = saved.reason === 'empty' ? 'Enter a formula' : 'Fill each fraction slot';
  }
});

document.querySelector('#reopen')?.addEventListener('click', () => {
  if (savedLatex === undefined) {
    return;
  }
  editor.destroy();
  editor = createFormulaEditor({ el: container });
  editor.loadLatex(savedLatex);
  editor.focus();
});
