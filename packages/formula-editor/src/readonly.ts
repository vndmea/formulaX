import { parseLatex } from './kernel/latex/parse';
import { withFreshNodeIds } from './kernel/ids';
import type { FormulaDiagnostic, FormulaDoc } from './kernel/types';
import type { FontProvider } from './layout/font-types';
import { DEFAULT_FONT_SIZE, layoutFormula } from './layout/layout';
import type { FormulaMetrics } from './layout/types';
import { paintedFaceIds, withFontProvider } from './layout/typography';
import { createBrowserMetrics } from './metrics/browser';
import { createFontController, type BrowserFontOptions } from './metrics/font-controller';
import { applyFormulaSvgSize, createFormulaSvgRoot, drawFormulaContent } from './view/draw';
import { readonlyViewBounds } from './view/readonly-geometry';

export type { BrowserFontOptions, FontLease, FontLoader } from './metrics/font-controller';

export interface RenderFormulaOptions {
  document: Document;
  metrics: FormulaMetrics;
  fontSize?: number;
  maxWidth?: number;
  displayMode?: boolean;
  fontProvider?: FontProvider;
  readyFaceIds?: ReadonlySet<string>;
}

export type SyncFontRenderOptions = RenderFormulaOptions;

type Diagnostics = { ok: false; diagnostics: FormulaDiagnostic[] };
export type RenderFormulaResult = { ok: true; element: SVGElement } | Diagnostics;

export interface MountReadonlyFormulaOptions extends Omit<RenderFormulaOptions,
  'document' | 'metrics' | 'fontProvider' | 'readyFaceIds'> {
  readonly container: HTMLElement;
  readonly metrics?: FormulaMetrics;
  readonly font?: BrowserFontOptions;
}

export type MountReadonlyRenderResult =
  | { ok: true; update(latex: string): { ok: true } | Diagnostics; destroy(): void }
  | Diagnostics;

function parseReadonly(latex: string) {
  if (typeof latex !== 'string') throw new TypeError('renderFormula requires a LaTeX string.');
  return withFreshNodeIds(() => parseLatex(latex));
}

function readonlyLayout(doc: FormulaDoc, metrics: FormulaMetrics, options: Pick<RenderFormulaOptions,
  'fontSize' | 'maxWidth' | 'displayMode'>) {
  return layoutFormula(doc, metrics, {
    fontSize: options.fontSize ?? DEFAULT_FONT_SIZE, maxWidth: options.maxWidth, displayMode: options.displayMode,
  }, true);
}

function styleReadonly(svg: SVGSVGElement): void {
  svg.setAttribute('class', 'formula-readonly__svg');
  svg.setAttribute('role', 'img');
  svg.style.flexShrink = '0';
}

export function renderFormula(latex: string, options: RenderFormulaOptions): RenderFormulaResult {
  if (typeof latex !== 'string') {
    throw new TypeError('renderFormula requires a LaTeX string.');
  }
  if (!options || typeof options !== 'object') {
    throw new TypeError('renderFormula requires an options object.');
  }
  const { document, metrics, fontProvider, readyFaceIds } = options;
  const DocumentClass = document?.defaultView?.Document ?? globalThis.Document;
  if (!DocumentClass || !(document instanceof DocumentClass)) {
    throw new TypeError('renderFormula requires options.document to be a Document.');
  }
  if (!metrics || typeof metrics.measureText !== 'function') {
    throw new TypeError('renderFormula requires options.metrics to provide measureText.');
  }

  const parsed = parseReadonly(latex);
  if (!parsed.ok) return { ok: false, diagnostics: parsed.diagnostics };
  const fontSize = options.fontSize ?? DEFAULT_FONT_SIZE;
  const measured = fontProvider
    ? withFontProvider(metrics, fontProvider, options.displayMode ?? true, (id) => readyFaceIds?.has(id) ?? false)
    : metrics;
  const layout = readonlyLayout(parsed.doc, measured, options);
  const svg = createFormulaSvgRoot(document, readonlyViewBounds(document, layout, measured, fontSize));
  styleReadonly(svg);
  if (fontProvider) svg.setAttribute('aria-label', latex);
  svg.appendChild(drawFormulaContent(document, layout, fontSize).content);
  return { ok: true, element: svg };
}

export function mountReadonlyFormula(latex: string, options: MountReadonlyFormulaOptions): MountReadonlyRenderResult {
  const parsed = parseReadonly(latex);
  if (!parsed.ok) return { ok: false, diagnostics: parsed.diagnostics };
  const { container, font } = options;
  const document = container.ownerDocument;
  const fontSize = options.fontSize ?? DEFAULT_FONT_SIZE;
  let doc = parsed.doc;
  let source = latex;
  let destroyed = false;
  const svg = createFormulaSvgRoot(document, { left: 0, top: 0, right: 0, bottom: 0 });
  styleReadonly(svg);
  const fonts = font && createFontController(document, font, (relayout) => {
    if (relayout) draw();
    else fonts?.reveal(svg);
  });
  const browserMetrics = options.metrics ? undefined : createBrowserMetrics(document.body ?? container);
  const base = options.metrics ?? browserMetrics!;
  const metrics = fonts?.metrics(base, options.displayMode ?? true) ?? base;

  function draw() {
    const layout = readonlyLayout(doc, metrics, options);
    applyFormulaSvgSize(svg, readonlyViewBounds(document, layout, metrics, fontSize));
    const { content } = drawFormulaContent(document, layout, fontSize);
    if (font) {
      content.setAttribute('data-fx-formula-paint', '');
      svg.setAttribute('aria-label', source);
    }
    svg.replaceChildren(content);
    fonts?.commit(svg, paintedFaceIds(layout.root));
  }

  try {
    draw();
    container.appendChild(svg);
  } catch (error) {
    fonts?.destroy();
    browserMetrics?.destroy();
    throw error;
  }
  return {
    ok: true,
    update(next) {
      const nextDoc = parseReadonly(next);
      if (!nextDoc.ok) return { ok: false, diagnostics: nextDoc.diagnostics };
      if (!destroyed && next !== source) {
        doc = nextDoc.doc;
        source = next;
        draw();
      }
      return { ok: true };
    },
    destroy() {
      if (destroyed) return;
      destroyed = true;
      fonts?.destroy();
      browserMetrics?.destroy();
      svg.remove();
    },
  };
}
