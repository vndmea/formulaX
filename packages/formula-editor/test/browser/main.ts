import { createFormulaEditor } from '../../src/browser';
import type { FormulaEditorHandle, FormulaEditorOptions } from '../../src/browser';

const container = document.querySelector<HTMLElement>('#formula')!;
const result = document.querySelector<HTMLOutputElement>('#result')!;
let editor = createFormulaEditor({ el: container });
let savedLatex: string | undefined;

declare global {
  interface Window {
    formulaDemo: {
      readonly editor: FormulaEditorHandle;
      mount(options: FormulaEditorOptions): FormulaEditorHandle;
    };
  }
}

window.formulaDemo = {
  get editor() {
    return editor;
  },
  mount: createFormulaEditor,
};

document.querySelector('#insert')?.addEventListener('click', () => {
  editor.insertFraction();
});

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
