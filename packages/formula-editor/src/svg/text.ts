import { FORMULA_FONT_FAMILY, SVG_TEXT_SHIFT_EM } from '../layout/constants';
import type { FontPaint } from '../layout/font-types';
import { deterministicMetrics } from '../layout/typography';
import type { FormulaLayoutBox } from '../layout/types';
import type { ViewX } from '../view/geometry';
import type { SvgBounds } from './geometry';
import type { SvgAttributes, SvgWriter } from './xml';

export interface PaintFrame {
  readonly x: number;
  readonly y: number;
  readonly map?: ViewX;
}

export interface TextPainter {
  readonly writer: SvgWriter;
  readonly bounds: SvgBounds;
  readonly fontSize: number;
}

interface Glyph {
  text: string;
  x: number;
  y: number;
  fontSize: number;
  family?: string;
  style?: 'normal' | 'italic';
  weight?: number;
  advance?: number;
  stretch?: number;
  font?: FontPaint;
  alphabetic?: boolean;
  shiftMiddle?: boolean;
  preserveSpace?: boolean;
  shadow?: boolean;
}

const textShadow = 'text-shadow: 0.02em 0.01em 0.04px;';
const fontProperties = 'font-synthesis:none;font-kerning:none;font-variant-ligatures:none;';

function safeFamily(family: string | undefined): string {
  return family && /^[A-Za-z0-9_,"' -]{1,180}$/u.test(family) ? family : FORMULA_FONT_FAMILY;
}

function textAttributes(fontSize: number, family?: string, style?: 'normal' | 'italic', weight?: number): SvgAttributes {
  return {
    'font-size': Math.max(0, fontSize),
    'font-family': safeFamily(family),
    'font-style': style,
    'font-weight': weight,
  };
}

function includeGlyph(
  painter: TextPainter, frame: PaintFrame, glyph: Glyph, text: string, center: number, baseline: number,
): void {
  if (!text.trim()) return;
  const run = glyph.font?.run;
  const size = glyph.fontSize;
  const ink = run?.metrics.ink;
  const shadow = glyph.shadow ? 0.025 * size : 0;
  if (run && ink) {
    const advance = run.metrics.advance * size;
    const span = glyph.stretch ?? advance;
    const scaleX = glyph.stretch !== undefined && advance > 0 ? size * span / advance : size;
    painter.bounds.include(
      frame.x + center - span / 2 + ink.left * scaleX,
      frame.y + baseline + ink.top * size,
      frame.x + center - span / 2 + ink.right * scaleX,
      frame.y + baseline + ink.bottom * size,
      frame.map, 2 + shadow,
    );
  } else if (!run) {
    const advance = glyph.stretch ?? glyph.advance ?? deterministicMetrics.measureText(text, {
      fontSize: size, fontFamily: glyph.family, fontStyle: glyph.style, fontWeight: glyph.weight,
    }).width;
    const alphabetic = glyph.alphabetic || glyph.font !== undefined;
    const overhang = (glyph.style === 'italic' ? 0.16 : 0.05) * size;
    painter.bounds.include(
      frame.x + center - advance / 2 - overhang,
      frame.y + baseline - (alphabetic ? 0.9 : 0.65) * size,
      frame.x + center + advance / 2 + overhang,
      frame.y + baseline + (alphabetic ? 0.35 : 0.65) * size,
      frame.map, shadow,
    );
  }
}

export function writeGlyph(painter: TextPainter, frame: PaintFrame, glyph: Glyph, fill: string, tag: 'text' | 'tspan' = 'text'): void {
  const run = glyph.font?.run;
  const text = run?.text ?? glyph.text;
  const y = glyph.y + (glyph.font?.baseline ?? 0);
  const middleShift = !glyph.font && !glyph.alphabetic && glyph.shiftMiddle;
  const attributes: SvgAttributes = {
    ...textAttributes(glyph.fontSize, run?.fontFamily ?? glyph.family, run?.fontStyle ?? glyph.style,
      run?.fontWeight ?? glyph.weight),
    x: run ? glyph.x - (glyph.stretch ?? run.metrics.advance * glyph.fontSize) / 2 : glyph.x,
    y,
    dy: middleShift ? String(SVG_TEXT_SHIFT_EM) + 'em' : undefined,
    'text-anchor': run ? 'start' : 'middle',
    'dominant-baseline': glyph.font || glyph.alphabetic ? 'alphabetic' : 'middle',
    fill,
    style: (run ? fontProperties + (glyph.shadow ? textShadow : '') : undefined)
      ?? (glyph.shadow ? textShadow : undefined),
    'xml:space': glyph.preserveSpace || run ? 'preserve' : undefined,
    textLength: glyph.stretch,
    lengthAdjust: glyph.stretch === undefined ? undefined : 'spacingAndGlyphs',
  };
  includeGlyph(painter, frame, glyph, text, glyph.x, y + (middleShift ? SVG_TEXT_SHIFT_EM * glyph.fontSize : 0));
  painter.writer.open(tag, attributes);
  painter.writer.text(text);
  painter.writer.close(tag);
}

export function writeBoxText(
  painter: TextPainter, frame: PaintFrame, box: FormulaLayoutBox & { text: string }, fill: string, shadow: boolean,
): void {
  const fontSize = box.fontSize ?? painter.fontSize;
  const family = box.fontFamily;
  const style = box.fontStyle;
  const weight = box.fontWeight;
  const preserveSpace = box.kind === 'verbatim' || box.fontPaint?.run !== undefined;
  const stretch = box.stretch ? box.width : undefined;
  if (box.glyphs) {
    painter.writer.open('text', {
      ...textAttributes(fontSize, family, style, weight),
      'xml:space': preserveSpace ? 'preserve' : undefined,
      textLength: stretch,
      lengthAdjust: stretch === undefined ? undefined : 'spacingAndGlyphs',
    });
    for (const glyph of box.glyphs) {
      writeGlyph(painter, frame, {
        text: glyph.text, x: glyph.x, y: glyph.y,
        font: glyph.fontPaint, fontSize, family, style, weight, shiftMiddle: true, shadow,
      }, fill, 'tspan');
    }
    painter.writer.close('text');
    return;
  }
  const y = box.fontPaint ? 0 : box.alphabeticBaseline ?? box.textY ?? box.height / 2;
  writeGlyph(painter, frame, {
    text: box.text, x: box.textX ?? box.width / 2, y, fontSize, family, style, weight,
    font: box.fontPaint, advance: box.width, stretch, preserveSpace, shadow,
    alphabetic: box.alphabeticBaseline !== undefined, shiftMiddle: true,
  }, fill);
}
