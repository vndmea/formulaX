import type { MeasuredLayoutBox } from './types';

type MathAnnotationCommand = 'boxed' | 'cancel' | 'bcancel' | 'xcancel' | 'angl' | 'angln' | 'phase';

export function layoutMathAnnotation(
  nodeId: string,
  command: MathAnnotationCommand,
  content: MeasuredLayoutBox,
  fontSize: number,
): MeasuredLayoutBox {
  const strokeWidth = 0.04 * fontSize;
  const inset = strokeWidth / 2;
  let width: number;
  let height: number;
  let contentX: number;
  let contentY: number;
  let path: string;

  switch (command) {
    case 'boxed': {
      const padding = 0.30 * fontSize + strokeWidth;
      width = content.width + 2 * padding;
      height = content.height + 2 * padding;
      contentX = padding;
      contentY = padding;
      path = `M ${inset} ${inset} H ${width - inset} V ${height - inset} H ${inset} Z`;
      break;
    }
    case 'cancel':
    case 'bcancel':
    case 'xcancel': {
      const padding = 0.06 * fontSize;
      width = content.width + 2 * padding;
      height = content.height + 2 * padding;
      contentX = padding;
      contentY = padding;
      const right = width - inset;
      const bottom = height - inset;
      const up = `M ${inset} ${bottom} L ${right} ${inset}`;
      const down = `M ${inset} ${inset} L ${right} ${bottom}`;
      path = command === 'xcancel' ? `${up} ${down}` : command === 'cancel' ? up : down;
      break;
    }
    case 'angl':
    case 'angln': {
      contentX = 0.04 * fontSize;
      contentY = 0.12 * fontSize + strokeWidth;
      const descent = Math.max(content.height - content.ascent, 0.25 * fontSize);
      width = content.width + 2 * contentX + strokeWidth;
      height = contentY + content.ascent + descent;
      path = `M ${inset} ${inset} H ${width - inset} V ${height - inset}`;
      break;
    }
    case 'phase': {
      height = content.height + 0.15 * fontSize + strokeWidth;
      const angleRun = (height - strokeWidth) / 2;
      contentX = angleRun + strokeWidth + 0.05 * fontSize;
      contentY = 0;
      width = contentX + content.width;
      path = `M ${inset + angleRun} ${inset} L ${inset} ${height - inset} H ${width - inset}`;
      break;
    }
  }

  content.x = contentX;
  content.y = contentY;
  return {
    kind: 'mathAnnotation',
    nodeId,
    x: 0,
    y: 0,
    width,
    height,
    ascent: contentY + content.ascent,
    children: [content],
    marks: [{ role: command, path, strokeWidth }],
  };
}

export function layoutRule(
  nodeId: string,
  width: number,
  height: number,
  raise: number,
  baselineOffset: number,
): MeasuredLayoutBox {
  // The baseline offset includes the SVG glyph shift and is relative to the parent row's alignment line.
  const bottomOffset = baselineOffset - raise;
  const topOffset = bottomOffset - height;
  const ascent = Math.max(0, -topOffset);
  const descent = Math.max(0, bottomOffset);
  const box: MeasuredLayoutBox = {
    kind: 'rule',
    nodeId,
    x: 0,
    y: 0,
    width,
    height: ascent + descent,
    ascent,
  };
  if (width > 0 && height > 0) {
    box.marks = [{
      role: 'rule',
      path: `M 0 ${ascent + topOffset} H ${width} V ${ascent + bottomOffset} H 0 Z`,
    }];
  }
  return box;
}
