import { createFormulaEditor } from '../../src/browser';
import { createToolbar } from '../../src/toolbar';

const el = document.querySelector<HTMLElement>('#formula')!;
const params = new URLSearchParams(location.search);

window.t10Editor = createFormulaEditor({
  el,
  plugins: [createToolbar({
    locale: params.has('zh') ? 'zh_CN' : 'en',
    layout: params.has('regular') ? [{
      id: 'tools',
      children: [{
        type: 'palette', id: 'spacing', label: params.has('zh') ? '空白 间距' : 'Gap styles',
        children: [{ type: 'item', id: 't.hspace' }],
      }],
    }] : undefined,
  })],
});
window.t10Editor.loadLatex('x+1');

declare global {
  interface Window {
    t10Editor: ReturnType<typeof createFormulaEditor>;
  }
}
