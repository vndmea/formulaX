import type { FontPaint, FontProvider, FontRequest, FontRun } from './font-types';
import type { FormulaLayoutBox, FormulaMeasuredText, FormulaMetrics, FormulaMetricsStyle } from './types';

const fontContext = Symbol('formula font context');

interface FontContext {
  provider: FontProvider;
  displayMode: boolean;
  useFace?: (id: string) => boolean;
}

type LayoutMetrics = FormulaMetrics & { [fontContext]?: FontContext };
type TextRequest = Omit<FontRequest, 'text' | 'legacyText' | 'fontStyle' | 'fontWeight' | 'displayMode'>
  & Partial<Pick<FontRequest, 'text' | 'displayMode'>>;

interface MeasuredGlyph extends FormulaMeasuredText {
  ascent: number;
  fontPaint?: FontPaint;
}

export const deterministicMetrics: FormulaMetrics = {
  measureText(text, { fontSize }) {
    let width = 0;
    for (const scalar of text) {
      if (/\p{M}|\p{Cf}/u.test(scalar)) continue;
      width += scalar === ' ' || scalar === '\u00a0' ? 0.33 : 0.6;
    }
    return { width: width * fontSize, height: fontSize };
  },
  measureBaselineOffset: ({ fontSize }) => 0.2 * fontSize,
};

export function withFontProvider(
  metrics: FormulaMetrics, provider: FontProvider, displayMode: boolean, useFace?: FontContext['useFace'],
): FormulaMetrics {
  const result: LayoutMetrics = {
    measureText: metrics.measureText.bind(metrics),
    measureBaselineOffset: metrics.measureBaselineOffset?.bind(metrics),
    measureInk: metrics.measureInk?.bind(metrics),
    [fontContext]: { provider, displayMode, useFace },
  };
  return result;
}

export function usesFontProvider(metrics: LayoutMetrics): boolean {
  return metrics[fontContext] !== undefined;
}

function validRun(run: FontRun): boolean {
  const { advance, ascent, descent, ink } = run.metrics;
  return typeof run.text === 'string' && run.text.length > 0
    && typeof run.fontFamily === 'string' && run.fontFamily.trim().length > 0
    && (run.faceId === undefined || (typeof run.faceId === 'string' && run.faceId.trim().length > 0))
    && (run.fontStyle === 'normal' || run.fontStyle === 'italic')
    && Number.isFinite(run.fontWeight) && run.fontWeight >= 1 && run.fontWeight <= 1000
    && [advance, ascent, descent, ascent + descent].every((value) => Number.isFinite(value) && value >= 0)
    && (ink === null || ([ink.left, ink.right, ink.top, ink.bottom].every(Number.isFinite)
      && ink.left <= ink.right && ink.top <= ink.bottom));
}

export function measureGlyph(
  metrics: LayoutMetrics, legacyText: string, style: FormulaMetricsStyle, request: TextRequest,
  legacySize = style.fontSize,
): MeasuredGlyph {
  const context = metrics[fontContext];
  const size = style.fontSize;
  let run: FontRun | undefined;
  if (context && legacyText.length > 0) {
    try {
      const proposed = context.provider.resolve({
        ...request,
        text: request.text ?? legacyText,
        displayMode: request.displayMode ?? context.displayMode,
        legacyText,
        fontStyle: style.fontStyle ?? 'normal',
        fontWeight: style.fontWeight ?? 400,
      });
      if (proposed && validRun(proposed)) run = proposed;
    } catch {
      // A custom resolver may reject an individual run. The legacy glyph remains drawable.
    }
    if (run && (run.faceId === undefined || (!legacyText.trim() || (context.useFace?.(run.faceId) ?? true)))) {
      return scaleFontRun(run, size);
    }
  }

  return measureSystemGlyph(metrics, legacyText, legacySize === size ? style : { ...style, fontSize: legacySize }, run?.faceId);
}

export function measureSystemGlyph(
  metrics: LayoutMetrics, legacyText: string, style: FormulaMetricsStyle, requiredFaceId?: string,
): MeasuredGlyph {
  const measured = metrics.measureText(legacyText, style);
  if (!usesFontProvider(metrics)) return { ...measured, ascent: measured.height / 2 };
  const origin = metrics.measureBaselineOffset?.(style);
  const baseline = measured.height / 2 + (origin ?? style.fontSize * 0.2) + style.fontSize * 0.1;
  const ascent = Number.isFinite(baseline) ? Math.max(0, baseline) : measured.height / 2;
  return { ...measured, ascent, fontPaint: { baseline: ascent, ...(requiredFaceId !== undefined && { requiredFaceId }) } };
}

export function scaleFontRun(run: FontRun, fontSize: number): MeasuredGlyph {
  const ascent = run.metrics.ascent * fontSize;
  return {
    width: run.metrics.advance * fontSize,
    height: (run.metrics.ascent + run.metrics.descent) * fontSize,
    ascent,
    fontPaint: { baseline: ascent, run },
  };
}

/** Ignore phantom descendants: layout can measure their text, but they never request a font to paint. */
export function paintedFaceIds(root: FormulaLayoutBox): string[] {
  const ids = new Set<string>();
  function add(paint?: FontPaint) {
    const id = paint?.run?.faceId ?? paint?.requiredFaceId;
    if (id !== undefined) ids.add(id);
  }
  function visit(box: FormulaLayoutBox) {
    if (box.hiddenContent) return;
    add(box.fontPaint);
    for (const glyph of box.glyphs ?? []) add(glyph.fontPaint);
    for (const mark of box.marks ?? []) add(mark.fontPaint);
    for (const child of box.children ?? []) visit(child);
  }
  visit(root);
  return [...ids].sort();
}
