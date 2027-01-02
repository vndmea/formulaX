import { parseLatex } from './kernel/latex/parse';
import { withFreshNodeIds } from './kernel/ids';
import type { FormulaDiagnostic, FormulaDoc } from './kernel/types';
import type { FontProvider } from './layout/font-types';
import { layoutFormula } from './layout/layout';
import { DEFAULT_FONT_SIZE } from './layout/constants';
import type {
  FormulaLayoutOptions, FormulaLayoutWrapOptions, FormulaMetrics, FormulaNumberingGeometry,
  FormulaNumberingPlacement,
} from './layout/types';
import { paintedFaceIds, withFontProvider } from './layout/typography';
import { createBrowserMetrics } from './metrics/browser';
import { createFontController, type BrowserFontOptions } from './metrics/font-controller';
import type { FormulaDisplay } from './numbering/core';
import { applyFormulaSvgSize, createFormulaSvgRoot, drawFormulaContent } from './view/draw';
import { readonlyViewBounds } from './view/ink-bounds';
import { createMathMLTrack, syncMathMLNumbering } from './view/mathml';

export type { BrowserFontOptions, FontLease, FontLoader } from './metrics/font-controller';

export interface RenderOptions extends FormulaNumberingPlacement, FormulaLayoutWrapOptions {
  document: Document;
  metrics: FormulaMetrics;
  fontSize?: number;
  maxWidth?: number;
  displayMode?: boolean;
  /** Return a visually hidden MathML sibling for the caller to append with the SVG. */
  mathml?: boolean;
  fontProvider?: FontProvider;
  readyFaceIds?: ReadonlySet<string>;
}

export type SyncFontRenderOptions = RenderOptions;

type Diagnostics = { ok: false; diagnostics: FormulaDiagnostic[] };
export type RenderResult =
  | { ok: true; element: SVGElement; mathmlElement?: HTMLSpanElement }
  | Diagnostics;

export interface MountReadonlyOptions extends Omit<RenderOptions,
  'document' | 'metrics' | 'fontProvider' | 'readyFaceIds'> {
  readonly container: HTMLElement;
  readonly metrics?: FormulaMetrics;
  readonly font?: BrowserFontOptions;
  readonly display?: FormulaDisplay;
  readonly observeWidth?: boolean;
  readonly onNumberingGeometry?: (geometry: FormulaNumberingGeometry) => void;
}

export interface ReadonlyUpdateOptions extends FormulaNumberingPlacement, FormulaLayoutWrapOptions {
  /** Omit to keep the current accessibility mode. */
  readonly mathml?: boolean;
  readonly maxWidth?: number;
  readonly display?: FormulaDisplay;
  readonly observeWidth?: boolean;
}

export type MountReadonlyRenderResult =
  | { ok: true; update(latex: string, options?: ReadonlyUpdateOptions): { ok: true } | Diagnostics; destroy(): void }
  | Diagnostics;

function parseReadonly(latex: string) {
  if (typeof latex !== 'string') throw new TypeError('render requires a LaTeX string.');
  return withFreshNodeIds(() => parseLatex(latex));
}

function readonlyLayout(doc: FormulaDoc, metrics: FormulaMetrics, options: FormulaLayoutOptions) {
  return layoutFormula(doc, metrics, { ...options, fontSize: options.fontSize ?? DEFAULT_FONT_SIZE }, true);
}

function styleReadonly(svg: SVGSVGElement): void {
  svg.setAttribute('class', 'formula-readonly__svg');
  svg.setAttribute('role', 'img');
  svg.style.flexShrink = '0';
}

export function render(latex: string, options: RenderOptions): RenderResult {
  if (typeof latex !== 'string') {
    throw new TypeError('render requires a LaTeX string.');
  }
  if (!options || typeof options !== 'object') {
    throw new TypeError('render requires an options object.');
  }
  const { document, metrics, fontProvider, readyFaceIds } = options;
  const DocumentClass = document?.defaultView?.Document ?? globalThis.Document;
  if (!DocumentClass || !(document instanceof DocumentClass)) {
    throw new TypeError('render requires options.document to be a Document.');
  }
  if (!metrics || typeof metrics.measureText !== 'function') {
    throw new TypeError('render requires options.metrics to provide measureText.');
  }

  const parsed = parseReadonly(latex);
  if (!parsed.ok) return { ok: false, diagnostics: parsed.diagnostics };
  const fontSize = options.fontSize ?? DEFAULT_FONT_SIZE;
  const measured = fontProvider
    ? withFontProvider(metrics, fontProvider, options.displayMode ?? true, (id) => readyFaceIds?.has(id) ?? false)
    : metrics;
  const layout = readonlyLayout(parsed.doc, measured, { ...options, numberPlacement: 'svg' });
  const svg = createFormulaSvgRoot(document, readonlyViewBounds(document, layout, measured, fontSize));
  styleReadonly(svg);
  if (fontProvider) svg.setAttribute('aria-label', latex);
  svg.appendChild(drawFormulaContent(document, layout, fontSize).content);
  if (options.mathml === true) {
    const mathmlElement = createMathMLTrack(document, parsed.doc, options.displayMode === false ? 'inline' : 'block');
    if (mathmlElement) {
      syncMathMLNumbering(mathmlElement, svg);
      svg.setAttribute('aria-hidden', 'true');
      return { ok: true, element: svg, mathmlElement };
    }
    svg.setAttribute('aria-label', latex);
  }
  return { ok: true, element: svg };
}

function validWidth(value: number | undefined): number | undefined {
  return value !== undefined && Number.isFinite(value) && value > 0 ? value : undefined;
}

function finiteWidth(value: number | undefined): number | undefined {
  return value === undefined ? undefined : validWidth(Math.floor(value * 64) / 64);
}

function measuresContainer(options: ReadonlyUpdateOptions): boolean {
  return options.observeWidth ?? options.display === 'block';
}

function readContentWidth(container: HTMLElement): number {
  const style = container.ownerDocument.defaultView?.getComputedStyle(container);
  const padding = (parseFloat(style?.paddingLeft ?? '') || 0) + (parseFloat(style?.paddingRight ?? '') || 0);
  return container.clientWidth - padding;
}

export function mountReadonly(latex: string, options: MountReadonlyOptions): MountReadonlyRenderResult {
  const parsed = parseReadonly(latex);
  if (!parsed.ok) return { ok: false, diagnostics: parsed.diagnostics };
  const { container, font, displayMode, onNumberingGeometry } = options;
  const document = container.ownerDocument;
  const window = document.defaultView;
  const fontSize = options.fontSize ?? DEFAULT_FONT_SIZE;
  let doc = parsed.doc;
  let source = latex;
  let destroyed = false;
  let settings: ReadonlyUpdateOptions = options;
  let observedWidth: number | undefined;
  let renderedWidth: number | undefined;
  let observer: ResizeObserver | undefined;
  let animationFrame: number | undefined;
  let fontRelayout = false;
  let wrapper: HTMLSpanElement | undefined;
  let wrapperUsedByLayout = false;
  let mathml = options.mathml === true;
  let mathTrack: HTMLSpanElement | undefined;
  let mathDoc: FormulaDoc | undefined;
  let mathDisplay: FormulaDisplay | undefined;
  let overlay: SVGSVGElement | undefined;
  const svg = createFormulaSvgRoot(document, { left: 0, top: 0, right: 0, bottom: 0 });
  styleReadonly(svg);
  const fonts = font && createFontController(document, font, (relayout) => {
    if (relayout) schedule(true);
    else {
      fonts?.reveal(svg);
      if (overlay?.isConnected) fonts?.reveal(overlay);
    }
  });
  const browserMetrics = options.metrics ? undefined : createBrowserMetrics(document.body ?? container);
  const base = options.metrics ?? browserMetrics!;
  const metrics = fonts?.metrics(base, options.displayMode ?? true) ?? base;

  function viewWidth(): number | undefined {
    const cap = validWidth(settings.maxWidth);
    if (!measuresContainer(settings) || observedWidth === undefined) return cap;
    return cap === undefined ? observedWidth : Math.min(cap, observedWidth);
  }

  function viewWrapper(): HTMLSpanElement {
    if (wrapper) return wrapper;
    wrapper = document.createElement('span');
    wrapper.className = 'formula-readonly__viewport';
    wrapper.style.position = 'relative';
    wrapper.style.maxInlineSize = '100%';
    wrapper.style.minInlineSize = '0';
    wrapper.style.verticalAlign = 'middle';
    if (svg.parentNode) svg.replaceWith(wrapper);
    wrapper.append(svg);
    return wrapper;
  }

  function updateWrapper(width: number, placement: 'svg' | 'external'): void {
    const available = observedWidth ?? validWidth(settings.maxWidth);
    const controlled = settings.display !== undefined || measuresContainer(settings) || placement === 'external';
    wrapperUsedByLayout ||= controlled;
    if (!wrapperUsedByLayout && !mathTrack) {
      if (wrapper) {
        wrapper.replaceWith(svg);
        wrapper = undefined;
      }
      return;
    }
    const viewport = viewWrapper();
    const overflow = available !== undefined && width > available + 1;
    viewport.style.display = settings.display === 'block' ? 'block' : 'inline-block';
    viewport.style.overflowX = overflow ? 'auto' : '';
    if (overflow) {
      viewport.tabIndex = 0;
      viewport.setAttribute('role', 'group');
      viewport.setAttribute('aria-label', 'Scrollable formula');
    } else {
      viewport.removeAttribute('tabindex');
      viewport.removeAttribute('role');
      viewport.removeAttribute('aria-label');
    }
  }

  function syncMathML(): void {
    if (!mathml && !mathDoc) return;
    const display = settings.display ?? (displayMode === false ? 'inline' : 'block');
    if (mathml && mathDoc === doc && mathDisplay === display) return;
    mathTrack?.remove();
    mathDoc = mathml ? doc : undefined;
    mathDisplay = mathml ? display : undefined;
    mathTrack = mathml ? createMathMLTrack(document, doc, display) : undefined;
    if (mathTrack) {
      viewWrapper().appendChild(mathTrack);
      svg.setAttribute('aria-hidden', 'true');
    } else {
      svg.removeAttribute('aria-hidden');
      if (!font) {
        if (mathml) svg.setAttribute('aria-label', source);
        else svg.removeAttribute('aria-label');
      }
    }
  }

  function draw(): void {
    if (destroyed) return;
    renderedWidth = viewWidth();
    const layoutOptions = {
      ...settings,
      displayMode,
      fontSize,
      maxWidth: renderedWidth,
      numbered: settings.numbered ?? (settings.display === 'inline' ? false : undefined),
    };
    let layout = readonlyLayout(doc, metrics, layoutOptions);
    let bounds = readonlyViewBounds(document, layout, metrics, fontSize);
    if (renderedWidth !== undefined && layout.width <= renderedWidth) {
      // A numbered line can fill its logical width before the view adds glyph overhang.
      // Give that ink room without scaling it or treating the line as truly too wide.
      const paintedWidth = bounds.right - bounds.left;
      const fittedWidth = renderedWidth - Math.ceil(paintedWidth - layout.width);
      if (paintedWidth > renderedWidth && fittedWidth > 0) {
        const fitted = readonlyLayout(doc, metrics, { ...layoutOptions, maxWidth: fittedWidth });
        const fittedBounds = readonlyViewBounds(document, fitted, metrics, fontSize);
        if (fittedBounds.right - fittedBounds.left < paintedWidth) {
          layout = fitted;
          bounds = fittedBounds;
        }
      }
    }
    applyFormulaSvgSize(svg, bounds);
    const { content } = drawFormulaContent(document, layout, fontSize);
    if (font) {
      content.setAttribute('data-fx-formula-paint', '');
      svg.setAttribute('aria-label', source);
    }
    svg.replaceChildren(content);
    const geometry = layout.numberingGeometry;
    syncMathML();
    updateWrapper(bounds.right - bounds.left, geometry?.placement ?? 'svg');
    if (layout.externalDecoration) {
      overlay ??= createFormulaSvgRoot(document, bounds);
      overlay.setAttribute('class', 'formula-readonly__numbering');
      Object.assign(overlay.style, { position: 'absolute', left: '0', top: '0', pointerEvents: 'none' });
      applyFormulaSvgSize(overlay, bounds);
      const decoration = drawFormulaContent(document, { ...layout, root: layout.externalDecoration }, fontSize).content;
      if (font) decoration.setAttribute('data-fx-formula-paint', '');
      overlay.replaceChildren(decoration);
      if (overlay.parentNode !== wrapper) viewWrapper().append(overlay);
      if (mathTrack) overlay.setAttribute('aria-hidden', 'true');
      else overlay.removeAttribute('aria-hidden');
    } else {
      overlay?.remove();
    }
    if (mathTrack) {
      syncMathMLNumbering(mathTrack, svg, ...(layout.externalDecoration && overlay ? [overlay] : []));
    }
    if (fonts) {
      const faces = paintedFaceIds(layout.root);
      const externalFaces = layout.externalDecoration ? paintedFaceIds(layout.externalDecoration) : [];
      fonts.commit(svg, [...faces, ...externalFaces]);
      if (overlay?.isConnected) fonts.reveal(overlay);
    }
    if (geometry) onNumberingGeometry?.(geometry);
  }

  function schedule(fontChanged = false): void {
    if (destroyed) return;
    fontRelayout ||= fontChanged;
    const refresh = () => {
      animationFrame = undefined;
      const redraw = fontRelayout || viewWidth() !== renderedWidth;
      fontRelayout = false;
      if (redraw) draw();
    };
    if (animationFrame !== undefined) return;
    if (window?.requestAnimationFrame) animationFrame = window.requestAnimationFrame(refresh);
    else refresh();
  }

  function updateWidth(width: number): void {
    const next = finiteWidth(width);
    if (next !== undefined) observedWidth = next;
  }

  function onResize(): void {
    updateWidth(readContentWidth(container));
    schedule();
  }

  function stopMeasuring(): void {
    observer?.disconnect();
    observer = undefined;
    window?.removeEventListener('resize', onResize);
  }

  function startMeasuring(): void {
    if (!measuresContainer(settings)) return;
    updateWidth(readContentWidth(container));
    if (window?.ResizeObserver) {
      observer = new window.ResizeObserver((entries) => {
        if (destroyed || !measuresContainer(settings)) return;
        const entry = entries.find(({ target }) => target === container);
        if (!entry) return;
        updateWidth(entry.contentRect.width);
        schedule();
      });
      observer.observe(container);
    } else {
      window?.addEventListener('resize', onResize);
    }
  }

  try {
    startMeasuring();
    draw();
    container.appendChild(wrapper ?? svg);
  } catch (error) {
    stopMeasuring();
    if (animationFrame !== undefined) window?.cancelAnimationFrame(animationFrame);
    fonts?.destroy();
    browserMetrics?.destroy();
    throw error;
  }
  return {
    ok: true,
    update(next, nextOptions) {
      const sourceChanged = next !== source;
      if (sourceChanged) {
        const nextDoc = parseReadonly(next);
        if (!nextDoc.ok) return { ok: false, diagnostics: nextDoc.diagnostics };
        if (destroyed) return { ok: true };
        doc = nextDoc.doc;
        source = next;
      }
      if (destroyed) return { ok: true };
      if (nextOptions) {
        const wasMeasuring = measuresContainer(settings);
        settings = nextOptions;
        mathml = nextOptions.mathml ?? mathml;
        if (wasMeasuring !== measuresContainer(settings)) {
          stopMeasuring();
          observedWidth = undefined;
          startMeasuring();
        }
      }
      if (measuresContainer(settings) && !observer) updateWidth(readContentWidth(container));
      if (sourceChanged || nextOptions || viewWidth() !== renderedWidth) draw();
      return { ok: true };
    },
    destroy() {
      if (destroyed) return;
      destroyed = true;
      stopMeasuring();
      if (animationFrame !== undefined) window?.cancelAnimationFrame(animationFrame);
      fonts?.destroy();
      browserMetrics?.destroy();
      (wrapper ?? svg).remove();
    },
  };
}
