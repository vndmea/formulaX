
import type { FormulaLayoutOptions, FormulaMetrics, FormulaNumberingGeometry, MeasuredLayoutBox } from './types';

// CSS named colors and the two allowed color keywords, checked without a DOM.
const leaderColorNames = new Set(`
  aliceblue antiquewhite aqua aquamarine azure beige bisque black blanchedalmond blue blueviolet brown burlywood
  cadetblue chartreuse chocolate coral cornflowerblue cornsilk crimson cyan darkblue darkcyan darkgoldenrod
  darkgray darkgreen darkgrey darkkhaki darkmagenta darkolivegreen darkorange darkorchid darkred darksalmon
  darkseagreen darkslateblue darkslategray darkslategrey darkturquoise darkviolet deeppink deepskyblue dimgray dimgrey
  dodgerblue firebrick floralwhite forestgreen fuchsia gainsboro ghostwhite gold goldenrod gray green greenyellow
  grey honeydew hotpink indianred indigo ivory khaki lavender lavenderblush lawngreen lemonchiffon lightblue lightcoral
  lightcyan lightgoldenrodyellow lightgray lightgreen lightgrey lightpink lightsalmon lightseagreen lightskyblue
  lightslategray lightslategrey lightsteelblue lightyellow lime limegreen linen magenta maroon mediumaquamarine
  mediumblue mediumorchid mediumpurple mediumseagreen mediumslateblue mediumspringgreen mediumturquoise mediumvioletred
  midnightblue mintcream mistyrose moccasin navajowhite navy oldlace olive olivedrab orange orangered orchid
  palegoldenrod palegreen paleturquoise palevioletred papayawhip peachpuff peru pink plum powderblue purple rebeccapurple
  red rosybrown royalblue saddlebrown salmon sandybrown seagreen seashell sienna silver skyblue slateblue slategray
  slategrey snow springgreen steelblue tan teal thistle tomato turquoise violet wheat white whitesmoke yellow yellowgreen
  currentcolor transparent
`.trim().split(/\s+/u));

function validLeaderColor(color: string | undefined): string {
  if (typeof color === 'string' && (leaderColorNames.has(color.toLowerCase())
    || /^#(?:[\da-f]{3,4}|[\da-f]{6}|[\da-f]{8})$/iu.test(color))) return color;
  return 'currentColor';
}

export interface NumberedBodyRow {
  readonly fragments: number;
  readonly baseline: number;
  readonly right: number;
  readonly bottom: number;
  readonly boxes: readonly MeasuredLayoutBox[];
  readonly separateLabel?: boolean;
}

export interface NumberLabel {
  readonly box: MeasuredLayoutBox;
  readonly anchor?: { x: number; y: number };
}

export function labelLeader(
  id: string, leader: FormulaLayoutOptions['leader'], left: number, right: number, axis: number,
  fontSize: number, metrics: FormulaMetrics, fontFamily: string,
): MeasuredLayoutBox | undefined {
  if (!leader || leader === 'none') return undefined;
  const spec = typeof leader === 'string' ? {} : leader;
  const graphemes = spec.char && Array.from(new Intl.Segmenter().segment(spec.char));
  const char = graphemes && graphemes.length === 1 && /[^\p{C}\p{Z}\p{M}]/u.test(spec.char!) ? spec.char! : '·';
  const started = left + fontSize / 4;
  const available = right - fontSize / 4 - started;
  const gap = Number.isFinite(spec.gap) ? Math.max(0, Math.min(32, spec.gap!)) : 4;
  const isText = typeof leader !== 'string';
  const mark = isText ? metrics.measureText(char, { fontSize, fontFamily })
    : { width: leader === 'dots' ? 2 : 5, height: leader === 'dots' ? 2 : 1 };
  const count = Math.min(2048, Math.floor((available + gap) / (mark.width + gap)));
  if (!(count >= 2) || !(mark.width > 0)) return undefined;
  const width = count * (mark.width + gap) - gap;
  const result: MeasuredLayoutBox = {
    kind: 'numberingLeader', nodeId: id, x: started + (available - width) / 2, y: axis - mark.height / 2,
    width, height: mark.height, ascent: mark.height / 2, fill: validLeaderColor(spec.color),
  };
  if (isText) {
    result.children = Array.from({ length: count }, (_, i) => ({
      kind: 'symbol', nodeId: id + ':' + i, x: i * (mark.width + gap), y: 0,
      width: mark.width, height: mark.height, ascent: mark.height / 2, text: char, fontSize, fontFamily,
    }));
  } else {
    const path = Array.from({ length: count }, (_, i) =>
      'M ' + (i * (mark.width + gap) + mark.height / 2) + ' ' + mark.height / 2
      + ' h ' + (leader === 'dots' ? 0.01 : mark.width - mark.height)).join(' ');
    result.marks = [{ role: 'numbering-leader', path, strokeWidth: mark.height, strokeLinecap: 'round' }];
  }
  return result;
}

export function placeNumbering(
  box: MeasuredLayoutBox, rows: readonly NumberedBodyRow[], labels: readonly (NumberLabel | undefined)[],
  options: FormulaLayoutOptions, maxWidth: number, fontSize: number, metrics: FormulaMetrics, fontFamily: string,
): { geometry: FormulaNumberingGeometry; external?: MeasuredLayoutBox; rowShifts: readonly number[] } {
  const minimumGap = fontSize / 2;
  const hasLabels = labels.some(Boolean);
  const rightEdge = rows.reduce((width, row, index) => {
    const label = labels[index]?.box;
    if (!label) return Math.max(width, row.right);
    const desired = row.right + minimumGap + label.width;
    return Math.max(width, Number.isFinite(maxWidth) ? Math.max(row.right, label.width) : desired);
  }, Number.isFinite(maxWidth) && options.display !== 'inline' && hasLabels ? maxWidth : box.width);
  const decorations: MeasuredLayoutBox[] = [];
  const first = labels[0];
  const external = options.numberPlacement === 'external' && options.display === 'block' && rows.length === 1
    && !rows[0].separateLabel && rows[0].fragments === 1 && first && !first.anchor
    && rightEdge - first.box.width - rows[0].right >= minimumGap;
  let shift = 0;
  const rowShifts: number[] = [];
  const geometryRows = rows.map((row, rowIndex) => {
    rowShifts.push(shift);
    for (const body of row.boxes) body.y += shift;
    const label = labels[rowIndex];
    const baseline = row.baseline + shift;
    const mathAxis = baseline - fontSize / 4;
    let labelLeft: number | null = null;
    let labelBaseline: number | null = null;
    let labelOnSeparateLine = false;
    if (label) {
      const glyph = label.box;
      labelLeft = rightEdge - glyph.width;
      labelOnSeparateLine = row.separateLabel === true || labelLeft - row.right + 0.00001 < minimumGap;
      const labelY = labelOnSeparateLine ? row.bottom + shift + fontSize / 4 : Math.max(0, baseline - glyph.ascent);
      labelBaseline = labelY + glyph.ascent;
      const bottom = labelY + glyph.height;
      shift += Math.max(0, bottom - (row.bottom + shift));
      glyph.x = labelLeft - (label.anchor?.x ?? 0);
      glyph.y = labelY - (label.anchor ? label.anchor.y + rowShifts[rowIndex] : 0);
      if (!label.anchor) decorations.push(glyph);
      if (!labelOnSeparateLine && options.display !== 'inline') {
        const leader = labelLeader(box.nodeId + ':leader:' + rowIndex, options.leader, row.right, labelLeft,
          mathAxis, fontSize, metrics, fontFamily);
        if (leader) decorations.push(leader);
      }
    }
    return { rowIndex, bodyRight: row.right, baseline, mathAxis, labelLeft, labelBaseline, labelOnSeparateLine };
  });
  box.width = Math.max(box.width, rightEdge);
  box.height += shift;
  if (!external) box.children?.push(...decorations);
  return {
    geometry: { width: box.width, placement: external ? 'external' : 'svg', rows: geometryRows },
    external: external ? { ...box, children: decorations } : undefined,
    rowShifts,
  };
}
