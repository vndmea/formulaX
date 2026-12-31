import { getOverUnder } from '../kernel/accents';
import type { FormulaOverUnderNode } from '../kernel/types';
import { layoutOverUnderDecoration } from './decoration';
import { FORMULA_FONT_FAMILY } from './constants';
import { measureGlyph } from './typography';
import type { FormulaMetrics, MeasuredLayoutBox } from './types';

/**
 * 布局 over/under 族节点。baseBox 由调用方按整字号布好，noteBox（可选注记）
 * 由调用方按 0.68 倍字号布好。三类结构：
 *  - line（overline/underline）：横线以 mark 路径绘制，画在 base 上方/下方，
 *    线宽随 base 宽。
 *  - brace（overbrace/underbrace）：水平花括号字形随 base 宽拉满（stretch），
 *    可选注记置于花括号远离 base 的一侧。
 *  - stack（overset/underset）：注记槽与 base 槽叠排，注记在上/下水平居中。
 * 装饰整体按 Ord 参与自动间距。字形/间距量为草案拟值（待 QA 核准）。
 */
export function layoutOverUnderNode(
  node: FormulaOverUnderNode,
  baseBox: MeasuredLayoutBox,
  noteBox: MeasuredLayoutBox | undefined,
  fontSize: number,
  metrics: FormulaMetrics,
): MeasuredLayoutBox {
  const entry = getOverUnder(node.command)!;
  if (entry.decoration !== undefined) {
    return layoutOverUnderDecoration(node, entry.decoration, entry.above, baseBox, noteBox, fontSize);
  }
  const box: MeasuredLayoutBox = { kind: 'overunder', nodeId: node.id, x: 0, y: 0, width: 0, height: 0, ascent: 0 };
  const gap = fontSize * 0.05; // 草案拟值（待 QA 核准）

  if (entry.kind === 'line') {
    return layoutLine(entry.above, baseBox, box, fontSize, gap);
  }
  if (entry.kind === 'brace') {
    return layoutBrace(node.command, entry.above, entry.glyph!, baseBox, noteBox, box, fontSize, metrics, gap);
  }
  return layoutStack(entry.above, baseBox, noteBox, box, fontSize, gap);
}

function layoutLine(
  above: boolean,
  baseBox: MeasuredLayoutBox,
  box: MeasuredLayoutBox,
  fontSize: number,
  gap: number,
): MeasuredLayoutBox {
  const thickness = fontSize * 0.06; // 草案拟值（待 QA 核准）
  const width = baseBox.width;
  baseBox.x = (width - baseBox.width) / 2;
  if (above) {
    baseBox.y = thickness + gap;
    box.width = width;
    box.height = baseBox.y + baseBox.height;
    box.ascent = baseBox.y + baseBox.ascent;
    box.marks = [{ role: 'overline', path: 'M 0 ' + thickness / 2 + ' H ' + width }];
  } else {
    baseBox.y = 0;
    const lineY = baseBox.height + gap + thickness / 2;
    box.width = width;
    box.height = baseBox.height + gap + thickness;
    box.ascent = baseBox.ascent;
    box.marks = [{ role: 'underline', path: 'M 0 ' + lineY + ' H ' + width }];
  }
  box.children = [baseBox];
  return box;
}

function layoutBrace(
  command: FormulaOverUnderNode['command'],
  above: boolean,
  glyphText: string,
  baseBox: MeasuredLayoutBox,
  noteBox: MeasuredLayoutBox | undefined,
  box: MeasuredLayoutBox,
  fontSize: number,
  metrics: FormulaMetrics,
  gap: number,
): MeasuredLayoutBox {
  const measured = measureGlyph(metrics, glyphText, {
    fontSize,
    fontFamily: FORMULA_FONT_FAMILY,
    fontStyle: 'normal',
  }, { role: 'accent', command });
  const width = Math.max(baseBox.width, noteBox?.width ?? 0);
  // 花括号字形盒：宽 = base 宽（拉满），竖直方向取字形自然高。
  const brace: MeasuredLayoutBox = {
    kind: 'symbol',
    nodeId: box.nodeId,
    x: (width - baseBox.width) / 2,
    y: 0,
    ...measured,
    width: baseBox.width,
    text: glyphText,
    fontSize,
    fontStyle: 'normal',
    stretch: true,
  };
  baseBox.x = (width - baseBox.width) / 2;
  if (above) {
    let top = 0;
    if (noteBox) {
      noteBox.y = 0;
      noteBox.x = (width - noteBox.width) / 2;
      top = noteBox.height + gap;
    }
    brace.y = top;
    // 上花括号与 base 之间保留 gap（0.05em），与下花括号/线一致（F3 一致化）。
    baseBox.y = brace.y + brace.height + gap;
    box.width = width;
    box.height = baseBox.y + baseBox.height;
    box.ascent = baseBox.y + baseBox.ascent;
    box.children = noteBox ? [noteBox, brace, baseBox] : [brace, baseBox];
  } else {
    baseBox.y = 0;
    brace.y = baseBox.height + gap;
    let height = brace.y + brace.height;
    if (noteBox) {
      noteBox.y = brace.y + brace.height + gap;
      noteBox.x = (width - noteBox.width) / 2;
      height = noteBox.y + noteBox.height;
    }
    box.width = width;
    box.height = height;
    box.ascent = baseBox.ascent;
    box.children = noteBox ? [baseBox, brace, noteBox] : [baseBox, brace];
  }
  return box;
}

function layoutStack(
  above: boolean,
  baseBox: MeasuredLayoutBox,
  noteBox: MeasuredLayoutBox | undefined,
  box: MeasuredLayoutBox,
  fontSize: number,
  gap: number,
): MeasuredLayoutBox {
  // stack 注记槽必填；防守性兜底零盒（正常路径不会命中）。
  const note: MeasuredLayoutBox = noteBox ?? {
    kind: 'row',
    nodeId: box.nodeId + ':note',
    x: 0,
    y: 0,
    width: 0,
    height: fontSize,
    ascent: fontSize / 2,
  };
  const width = Math.max(baseBox.width, note.width);
  baseBox.x = (width - baseBox.width) / 2;
  note.x = (width - note.width) / 2;
  if (above) {
    note.y = 0;
    baseBox.y = note.height + gap;
    box.width = width;
    box.height = baseBox.y + baseBox.height;
    box.ascent = baseBox.y + baseBox.ascent;
    box.children = [note, baseBox];
  } else {
    baseBox.y = 0;
    note.y = baseBox.height + gap;
    box.width = width;
    box.height = note.y + note.height;
    box.ascent = baseBox.ascent;
    box.children = [baseBox, note];
  }
  return box;
}
