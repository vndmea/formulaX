import { createFormulaEditor } from '../../src/browser';
import { mountReadonlyFormula } from '../../src/readonly';
import { createKaTeXFontPack } from '../../../formula-fonts/src/index';
import { createFontLoader } from '../../../formula-fonts/src/browser';

const urls = import.meta.glob<string>('../../../formula-fonts/fonts/*.woff2', {
  eager: true, query: '?url', import: 'default',
});
const pack = createKaTeXFontPack({
  resolveUrl: (file) => urls['../../../formula-fonts/fonts/' + file]!,
});
const loader = createFontLoader(pack.faces);
const font = { provider: pack.provider, loader };

function showReadonly(latex: string, fontSize: number, display: 'reserve' | 'swap' = 'reserve', timeoutMs = 4000) {
  const container = document.body.appendChild(document.createElement('section'));
  container.style.margin = '26px';
  const mounted = mountReadonlyFormula(latex, { container, fontSize, font: { ...font, display, timeoutMs } });
  if (!mounted.ok) throw new Error(JSON.stringify(mounted.diagnostics));
  return mounted;
}

function showEditor(latex: string, display: 'reserve' | 'swap') {
  const container = document.body.appendChild(document.createElement('section'));
  const editor = createFormulaEditor({ el: container, font: { ...font, display } });
  editor.loadLatex(latex);
  return editor;
}

declare global {
  interface Window {
    t9Demo: { showReadonly: typeof showReadonly; showEditor: typeof showEditor };
  }
}
window.t9Demo = { showReadonly, showEditor };
