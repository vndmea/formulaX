import type { FormulaDoc } from '../kernel/types';
import type { FontProvider } from '../layout/font-types';
import { layoutFormula } from '../layout/layout';
import { deterministicMetrics, paintedFaceIds, withFontProvider } from '../layout/typography';
import type { FormulaDisplay } from '../numbering/core';
import { writeSvgFonts, type SvgFontFace } from './fonts';
import { SvgBounds } from './geometry';
import { writeBox } from './paint';
import { DEFAULT_SVG_OUTPUT_BYTES, SvgWriter } from './xml';

export type { SvgFontFace } from './fonts';
export { SvgOutputLimitError } from './xml';

export interface SvgRenderOptions {
  readonly display?: FormulaDisplay;
  readonly maxWidth?: number;
  readonly title?: string;
  readonly fontProvider?: FontProvider;
  /** Resolve an already-used face to its installed WOFF2 bytes encoded as base64. */
  readonly resolveFont?: (faceId: string) => SvgFontFace | undefined;
  readonly maxOutputBytes?: number;
}

export interface SvgRenderResult {
  readonly svg: string;
  readonly width: number;
  /** CSS pixels above the first visual baseline. */
  readonly height: number;
  /** CSS pixels below the first visual baseline. */
  readonly depth: number;
}

const fontSize = 24;

/** Render a parsed formula to standalone SVG without a browser or DOM. */
export function renderSvg(doc: FormulaDoc, options: SvgRenderOptions = {}): SvgRenderResult {
  const { display = 'inline', maxWidth, title = 'Formula', fontProvider, resolveFont,
    maxOutputBytes = DEFAULT_SVG_OUTPUT_BYTES } = options;
  if (display !== 'inline' && display !== 'block') throw new TypeError('Invalid formula display.');
  if (maxWidth !== undefined && (!Number.isFinite(maxWidth) || maxWidth < 16 || maxWidth > 4096)) {
    throw new RangeError('SVG wrap width must be between 16 and 4096.');
  }
  if (!Number.isSafeInteger(maxOutputBytes) || maxOutputBytes < 1 || maxOutputBytes > DEFAULT_SVG_OUTPUT_BYTES) {
    throw new RangeError('Invalid SVG output limit.');
  }

  const displayMode = display === 'block';
  const metrics = fontProvider ? withFontProvider(deterministicMetrics, fontProvider, displayMode) : deterministicMetrics;
  let referenceBaseline = 0;
  const layout = layoutFormula(doc, metrics, {
    display, displayMode, fontSize, maxWidth, wrap: maxWidth === undefined ? false : {}, numberPlacement: 'svg',
  }, true, baseline => { referenceBaseline = baseline; });
  const bounds = new SvgBounds(layout);
  const body = new SvgWriter(maxOutputBytes);
  writeBox({ writer: body, bounds, fontSize }, layout.root);
  const viewport = bounds.viewport(referenceBaseline);

  const svg = new SvgWriter(maxOutputBytes);
  svg.open('svg', {
    xmlns: 'http://www.w3.org/2000/svg',
    role: 'img',
    'aria-label': title,
    width: viewport.width,
    height: viewport.totalHeight,
    viewBox: [viewport.left, viewport.top, viewport.width, viewport.totalHeight].join(' '),
  });
  svg.open('title');
  svg.text(title);
  svg.close('title');
  svg.appendWriter(body);
  if (resolveFont) {
    const fonts = new Map<string, SvgFontFace>();
    for (const faceId of paintedFaceIds(layout.root)) {
      const font = resolveFont(faceId);
      if (font !== undefined) fonts.set(faceId, font);
    }
    writeSvgFonts(svg, fonts);
  }
  svg.close('svg');

  return { svg: svg.finish(), width: viewport.width, height: viewport.height, depth: viewport.depth };
}
