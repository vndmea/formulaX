import { createFormulaEditor } from '../../src/browser';
import { createFormulaToolbar } from '../../src/toolbar';

const el = document.querySelector<HTMLElement>('#formula')!;
const params = new URLSearchParams(location.search);

window.t10Editor = createFormulaEditor({
  el,
  plugins: [createFormulaToolbar({ locale: params.has('zh') ? 'zh_CN' : 'en' })],
});
window.t10Editor.loadLatex('x+1');

declare global {
  interface Window {
    t10Editor: ReturnType<typeof createFormulaEditor>;
  }
}
