import { parseColorValue } from '../kernel/color';
import type { FormulaLayoutBox, FormulaLayoutDecoration, FormulaLayoutMark } from '../layout/types';
import { childrenX, drawsText, type ViewX } from '../view/geometry';
import { pathBounds } from './geometry';
import { writeBoxText, writeGlyph, type PaintFrame, type TextPainter } from './text';
import { finite, type SvgAttributes } from './xml';

const defaultInk = '#111827';
const roundedMarks: ReadonlySet<FormulaLayoutMark['role']> = new Set([
  'stretchy-arrow', 'cancel', 'bcancel', 'xcancel', 'phase',
]);

function safeColor(color: string | undefined, fallback: string): string {
  if (color === undefined) return fallback;
  const parsed = parseColorValue(color);
  return parsed.ok ? parsed.color : fallback;
}

function translate(x: number, y: number): string {
  return 'translate(' + finite(x) + ' ' + finite(y) + ')';
}

function rect(
  painter: TextPainter, frame: PaintFrame, x: number, y: number, width: number, height: number,
  attributes: SvgAttributes, outset = 0,
): void {
  const w = Math.max(0, width);
  const h = Math.max(0, height);
  painter.bounds.include(frame.x + x, frame.y + y, frame.x + x + w, frame.y + y + h, frame.map, outset);
  painter.writer.empty('rect', { x, y, width: w, height: h, ...attributes });
}

function path(
  painter: TextPainter, frame: PaintFrame, d: string, attributes: SvgAttributes, outset: number,
): void {
  if (!d) return;
  painter.writer.checkBytes(d.length);
  const bounds = pathBounds(d);
  painter.bounds.include(
    frame.x + bounds.left, frame.y + bounds.top, frame.x + bounds.right, frame.y + bounds.bottom, frame.map, outset,
  );
  painter.writer.empty('path', { d, ...attributes });
}

function writeDecoration(
  painter: TextPainter, frame: PaintFrame, decoration: FormulaLayoutDecoration, ink: string,
): void {
  const origin = { x: frame.x + decoration.x, y: frame.y + decoration.y, map: frame.map };
  painter.writer.open('g', { transform: translate(decoration.x, decoration.y), fill: ink });
  for (const shape of decoration.shapes) {
    switch (shape.kind) {
      case 'circle': {
        const radius = Math.max(0, shape.radius);
        painter.bounds.include(
          origin.x + shape.cx - radius, origin.y + shape.cy - radius,
          origin.x + shape.cx + radius, origin.y + shape.cy + radius, origin.map, (shape.strokeWidth ?? 0) / 2,
        );
        painter.writer.empty('circle', { cx: shape.cx, cy: shape.cy, r: radius,
          ...(shape.strokeWidth !== undefined && { fill: 'none', stroke: ink, 'stroke-width': shape.strokeWidth }),
        });
        break;
      }
      case 'rect':
        rect(painter, origin, shape.x, shape.y, shape.width, shape.height, {});
        break;
      case 'path':
        path(painter, origin, shape.path, {
          fill: 'none', stroke: ink, 'stroke-width': shape.strokeWidth,
          'stroke-linecap': 'butt', 'stroke-linejoin': 'round',
        }, shape.strokeWidth / 2);
        break;
    }
  }
  painter.writer.close('g');
}

function writeMark(painter: TextPainter, frame: PaintFrame, mark: FormulaLayoutMark, ink: string): void {
  if (mark.glyph !== undefined) {
    writeGlyph(painter, frame, {
      text: mark.glyph, x: mark.glyphX ?? 0, y: mark.glyphY ?? 0,
      fontSize: mark.glyphFontSize ?? painter.fontSize, family: mark.glyphFontFamily,
      style: 'normal', font: mark.fontPaint,
    }, ink);
    return;
  }
  if (mark.role === 'rule') {
    path(painter, frame, mark.path, { fill: ink }, 0);
    return;
  }
  const rounded = roundedMarks.has(mark.role);
  const strokeWidth = mark.strokeWidth ?? 1.25;
  path(painter, frame, mark.path, {
    fill: 'none', stroke: ink, 'stroke-width': strokeWidth,
    'stroke-linecap': mark.strokeLinecap ?? (rounded ? 'round' : undefined),
    'stroke-linejoin': rounded ? 'round' : undefined,
    'stroke-dasharray': mark.dashed ? '4 3' : undefined,
  }, rounded ? strokeWidth / 2 : strokeWidth * 2);
}

function writeBoxContents(
  painter: TextPainter, frame: PaintFrame, box: FormulaLayoutBox, ink: string, shadow: boolean,
): void {
  if (drawsText(box)) {
    writeBoxText(painter, frame, box, ink, shadow);
    return;
  }
  if (box.kind === 'placeholder') {
    const inset = box.placeholderRole === 'above' || box.placeholderRole === 'below'
      ? Math.min(0.5, box.width / 2, box.height / 2) : 0;
    rect(painter, frame, inset, inset, box.width - inset * 2, box.height - inset * 2, {
      rx: 3, fill: 'rgba(37, 99, 235, 0.05)', stroke: '#9ca3af', 'stroke-dasharray': '4 3',
    }, 0.5);
    return;
  }
  const inset = box.border?.width ?? 0;
  if (box.border) {
    rect(painter, frame, inset / 2, inset / 2, box.width - inset, box.height - inset, {
      fill: 'none', stroke: safeColor(box.border.color, ink), 'stroke-width': inset,
    }, inset / 2);
  }
  if (box.background !== undefined) {
    rect(painter, frame, inset, inset, box.width - inset * 2, box.height - inset * 2, {
      fill: safeColor(box.background, 'none'),
    });
  }
  if (box.children?.length) {
    const map = childrenX(box, frame.map);
    if (box.mirrorX) painter.writer.open('g', { transform: translate(box.width, 0) + ' scale(-1 1)' });
    for (const child of box.children) writeBox(painter, child, frame, map, ink, shadow);
    if (box.mirrorX) painter.writer.close('g');
  }
  for (const mark of box.marks ?? []) writeMark(painter, frame, mark, ink);
  if (box.decoration?.shapes.length) writeDecoration(painter, frame, box.decoration, ink);
  if (box.ruleY !== undefined) {
    painter.bounds.include(box.x, box.ruleY, box.x + box.width, box.ruleY, frame.map, 0.5);
    painter.writer.empty('line', {
      x1: 0, x2: box.width, y1: box.ruleY - box.y, y2: box.ruleY - box.y, stroke: ink, 'stroke-width': 1,
    });
  }
}

export function writeBox(
  painter: TextPainter, box: FormulaLayoutBox, parent: PaintFrame = { x: 0, y: 0 },
  map?: ViewX, inheritedInk = defaultInk, inheritedShadow = false,
): void {
  if (box.hiddenContent) return;
  const frame = { x: box.x, y: box.y, map };
  painter.writer.open('g', { transform: translate(box.x - parent.x, box.y - parent.y) });
  writeBoxContents(painter, frame, box, safeColor(box.fill, inheritedInk), box.textShadow !== undefined || inheritedShadow);
  painter.writer.close('g');
}
