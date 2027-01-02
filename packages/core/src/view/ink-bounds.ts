import type { FontPaint } from '../layout/font-types';
import { FORMULA_FONT_FAMILY, SVG_TEXT_SHIFT_EM } from '../layout/constants';
import type { FormulaLayout, FormulaLayoutBox, FormulaMetrics, FormulaMetricsStyle } from '../layout/types';
import { type BoxBounds, type ViewX, childrenX, displayX, drawsText, unionBounds, viewBounds } from './geometry';

const inkCanvases = new WeakMap<Document, CanvasRenderingContext2D | null>();

function inkCanvas(document: Document): CanvasRenderingContext2D | null {
  if (!document.defaultView?.CanvasRenderingContext2D) return null;
  if (!inkCanvases.has(document)) {
    inkCanvases.set(document, document.createElement('canvas').getContext('2d'));
  }
  return inkCanvases.get(document) ?? null;
}

/** Fit glyph overhang by reducing the wrap budget before drawing. */
export function fitFormulaInk(
  layoutAt: (width: number | undefined) => FormulaLayout,
  measure: (layout: FormulaLayout) => BoxBounds,
  width: number | undefined,
): { layout: FormulaLayout; bounds: BoxBounds } {
  let layout = layoutAt(width);
  let bounds = measure(layout);
  if (width !== undefined && layout.width <= width) {
    const paintedWidth = bounds.right - bounds.left;
    const fittedWidth = width - Math.ceil(paintedWidth - layout.width);
    if (paintedWidth > width && fittedWidth > 0) {
      const fitted = layoutAt(fittedWidth);
      const fittedBounds = measure(fitted);
      if (fittedBounds.right - fittedBounds.left < paintedWidth) {
        layout = fitted;
        bounds = fittedBounds;
      }
    }
  }
  return { layout, bounds };
}

export function readonlyViewBounds(
  document: Document,
  layout: FormulaLayout,
  metrics: FormulaMetrics,
  fontSize: number,
): BoxBounds {
  const logical = viewBounds(layout);
  let bounds = logical;
  const canvas = inkCanvas(document);
  const baselineOffsets = new Map<string, number>();

  function addText(value: string, x: number, y: number, width: number, style: FormulaMetricsStyle,
    map: ViewX | undefined, stretch = false, shadow = false, paint?: FontPaint): void {
    if (!value.trim()) return;
    const size = style.fontSize;
    const overhang = style.fontStyle === 'italic' ? size * 0.16 : size * 0.05;
    let left = -width / 2 - overhang;
    let right = width / 2 + overhang;
    let top = -size * 0.55;
    let bottom = size * 0.55;

    const run = paint?.run;
    if (run) {
      const ink = run.metrics.ink;
      if (!ink) return;
      const advance = run.metrics.advance * size;
      const effectiveWidth = stretch ? width : advance;
      const horizontal = stretch && advance > 0 ? size * width / advance : size;
      left = ink.left * horizontal - effectiveWidth / 2;
      right = ink.right * horizontal - effectiveWidth / 2;
      top = ink.top * size;
      bottom = ink.bottom * size;
    } else if (canvas) {
      const font = [style.fontStyle ?? 'normal', style.fontWeight ?? 400, size + 'px', style.fontFamily].join(' ');
      canvas.font = font;
      canvas.textAlign = 'center';
      canvas.textBaseline = 'alphabetic';
      const ink = canvas.measureText(value);
      const { actualBoundingBoxLeft, actualBoundingBoxRight, actualBoundingBoxAscent, actualBoundingBoxDescent } = ink;
      if (Number.isFinite(actualBoundingBoxLeft + actualBoundingBoxRight + actualBoundingBoxAscent + actualBoundingBoxDescent)) {
        // SVG middle aligns to the font's x-height. Canvas middle uses the em box instead.
        let baseline = baselineOffsets.get(font);
        if (baseline === undefined) {
          baseline = metrics.measureBaselineOffset?.(style) ?? canvas.measureText('x').actualBoundingBoxAscent / 2;
          baselineOffsets.set(font, baseline);
        }
        const scale = stretch && ink.width > 0 ? width / ink.width : 1;
        top = (paint ? 0 : baseline) - actualBoundingBoxAscent;
        bottom = (paint ? 0 : baseline) + actualBoundingBoxDescent;
        left = -actualBoundingBoxLeft * scale;
        right = actualBoundingBoxRight * scale;
      }
    } else if (!paint) {
      const ink = metrics.measureInk?.(value, style);
      if (ink && Number.isFinite(ink.top) && Number.isFinite(ink.bottom)) {
        top = ink.top;
        bottom = ink.bottom;
      }
    }

    // Canvas metrics are quantized and SVG is rasterized at a possibly fractional origin.
    const margin = (canvas || paint ? 2 : 0) + (shadow ? size * 0.025 : 0);
    const a = displayX(x + left, map);
    const b = displayX(x + right, map);
    bounds = unionBounds(bounds, {
      left: Math.min(a, b) - margin,
      right: Math.max(a, b) + margin,
      top: y + top - margin,
      bottom: y + bottom + margin,
    })!;
  }

  function visit(box: FormulaLayoutBox, map?: ViewX, inheritedShadow = false): void {
    if (box.hiddenContent) return;
    const shadow = box.textShadow !== undefined || inheritedShadow;
    if (drawsText(box)) {
      const style = {
        fontSize: box.fontSize ?? fontSize,
        fontFamily: box.fontFamily ?? FORMULA_FONT_FAMILY,
        fontStyle: box.fontStyle,
        fontWeight: box.fontWeight,
      };
      const shift = SVG_TEXT_SHIFT_EM * style.fontSize;
      if (box.glyphs) {
        for (const glyph of box.glyphs) {
          const run = glyph.fontPaint?.run;
          const width = run ? run.metrics.advance * style.fontSize : metrics.measureText(glyph.text, style).width;
          addText(glyph.text, box.x + glyph.x, box.y + glyph.y + (glyph.fontPaint?.baseline ?? shift),
            width, style, map, box.stretch, shadow, glyph.fontPaint);
        }
      } else {
        const y = box.fontPaint?.baseline ?? (box.textY ?? box.height / 2) + shift;
        addText(box.text, box.x + (box.textX ?? box.width / 2), box.y + y,
          box.width, style, map, box.stretch, shadow, box.fontPaint);
      }
    }
    for (const mark of box.marks ?? []) {
      if (mark.glyph === undefined) continue;
      const style = { fontSize: mark.glyphFontSize ?? fontSize, fontFamily: mark.glyphFontFamily };
      const run = mark.fontPaint?.run;
      const width = run ? run.metrics.advance * style.fontSize : metrics.measureText(mark.glyph, style).width;
      const y = box.y + (mark.glyphY ?? 0) + (mark.fontPaint?.baseline ?? 0);
      addText(mark.glyph, box.x + (mark.glyphX ?? 0), y, width, style, map, false, shadow, mark.fontPaint);
    }
    const childMap = childrenX(box, map);
    for (const child of box.children ?? []) visit(child, childMap, shadow);
  }

  visit(layout.root);
  if (bounds.left === logical.left && bounds.top === logical.top
    && bounds.right === logical.right && bounds.bottom === logical.bottom) return logical;
  // Keep the expanded viewport and its viewBox in whole pixels so the SVG does not rescale the ink.
  return {
    left: Math.floor(bounds.left),
    top: Math.floor(bounds.top),
    right: Math.ceil(bounds.right),
    bottom: Math.ceil(bounds.bottom),
  };
}
