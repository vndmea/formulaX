import type { FormulaDisplay, FormulaLeader, FormulaNumberingLabel } from '../numbering/core';
import type { FontPaint } from './font-types';
import type { AccentCommand, FormulaNode, FormulaRowRole, OverUnderCommand } from '../kernel/types';

export interface FormulaMetricsStyle {
  fontSize: number;
  fontFamily?: string;
  fontStyle?: 'italic' | 'normal';
  /** 字重（如 \textbf 的 700）。真实度量按此渲染以得到正确字宽。 */
  fontWeight?: number;
}

export interface FormulaMeasuredText {
  width: number;
  height: number;
}

export interface FormulaMetrics {
  measureText(text: string, style: FormulaMetricsStyle): FormulaMeasuredText;
  /** Vertical distance from the SVG middle anchor to the alphabetic baseline, before applying the glyph shift. */
  measureBaselineOffset?(style: FormulaMetricsStyle): number | undefined;
  /** Visible ink offsets from the glyph's vertical center, when available. */
  measureInk?(text: string, style: FormulaMetricsStyle): { top: number; bottom: number } | undefined;
}

export type FormulaBoxKind = 'row' | 'placeholder' | 'equationNumber' | 'numberingLeader' | FormulaNode['type'];

export interface FormulaVisualLine {
  start: number;
  end: number;
  y: number;
  height: number;
}

export interface FormulaLayoutMark {
  role:
    | 'numbering-leader'
    | 'frac-rule'
    | 'radical-sign'
    | 'delimiter-open'
    | 'delimiter-close'
    | 'overline'
    | 'underline'
    | 'stretchy-arrow'
    | 'strikethrough'
    | 'boxed' | 'cancel' | 'bcancel' | 'xcancel' | 'angl' | 'angln' | 'phase' | 'rule'
    /** 矩阵/array 行级横线（\hline 实线 / \hdashline 虚线，批次四 5-P8）。 */
    | 'hline'
    | 'hdashline'
    /** 矩阵/array 列分隔竖线（`|` 实线 / `:` 虚线，批次四 5-P8）。 */
    | 'vline'
    | 'vdashline';
  path: string;
  /** 线宽（px）。hline/vline 等规则线 = MATRIX_RULE_EM(0.04)×字号；缺省按 draw 默认。 */
  strokeWidth?: number;
  /** 虚线记号（hdashline / `:` 列分隔）置 true，draw 侧加 stroke-dasharray。 */
  dashed?: boolean;
  strokeLinecap?: 'round';
  /** 字形记号（5-I11 定界符）：非空时 draw 绘制 text 而非 path（path 置空串）。 */
  glyph?: string;
  /** 字形记号中心点（盒内坐标）。 */
  glyphX?: number;
  glyphY?: number;
  /** 字形记号字号（伸缩定界符按目标高度同比放大）。 */
  glyphFontSize?: number;
  glyphFontFamily?: string;
  fontPaint?: FontPaint;
}

/** Geometry inside a decoration box, using local pixel coordinates. */
export type FormulaDecorationShape =
  | { kind: 'circle'; cx: number; cy: number; radius: number; strokeWidth?: number }
  | { kind: 'rect'; x: number; y: number; width: number; height: number }
  | { kind: 'path'; path: string; strokeWidth: number };

export interface FormulaLayoutDecoration {
  command: AccentCommand | OverUnderCommand | 'textcircled';
  /** Offset from the containing node's layout box. */
  x: number;
  y: number;
  width: number;
  height: number;
  fontSize: number;
  shapes: readonly FormulaDecorationShape[];
}

export interface FormulaLayoutBox {
  kind: FormulaBoxKind;
  nodeId: string;
  x: number;
  y: number;
  width: number;
  height: number;
  text?: string;
  /** Horizontal glyph center when a glyph spans neighboring caret positions. */
  textX?: number;
  /** Vertical glyph center in box coordinates when the box reserves extra ascent. */
  textY?: number;
  /** Centers of the individually positioned glyphs in one text atom. */
  glyphs?: readonly { text: string; x: number; y: number; fontPaint?: FontPaint }[];
  fontPaint?: FontPaint;
  fontSize?: number;
  fontStyle?: 'italic' | 'normal';
  /** 字体族覆盖（文本模式），缺省时 draw 用公式正文 FORMULA_FONT_FAMILY。 */
  fontFamily?: string;
  /** 字重覆盖（\textbf = 700），缺省时继承默认字重。 */
  fontWeight?: number;
  children?: FormulaLayoutBox[];
  /** Imported box command retained for renderer inspection and editor geometry probes. */
  boxCommand?: string;
  /** Preserve child layout and editing without rendering the child's ink. */
  hiddenContent?: boolean;
  /** Visible descendants can extend beyond the wrapper's logical advance or height. */
  paintOverflow?: boolean;
  /** Reflect the child coordinate system across the wrapper's horizontal midpoint. */
  mirrorX?: boolean;
  placeholderRole?: FormulaRowRole;
  /** Editable horizontal glue may have a signed advance and no glyph. */
  horizontalSpacing?: boolean;
  ruleY?: number;
  marks?: FormulaLayoutMark[];
  /** An SVG mark with its own geometry box and no editable rows. */
  decoration?: FormulaLayoutDecoration;
  /** Draw text directly on the alphabetic baseline. */
  alphabeticBaseline?: number;
  /** 宽体重音/花括号：字形按盒宽伸缩（draw 用 textLength 拉满）。 */
  stretch?: boolean;
  /** 前景色（color 节点）：后代 glyph/记号 fill 继承此色。 */
  fill?: string;
  /** 背景色（colorBox 节点）：绘制背景矩形填充色。 */
  background?: string;
  /** 边框（fcolorbox 节点）：边框色 + 线宽（px）。存在即表 fcolorbox。 */
  border?: { color?: string; width: number };
  /** 文本投影（pmb 节点）：后代字形 text 元素叠加 text-shadow 近似粗体；不参与布局度量。 */
  textShadow?: string;
}

/** 布局内部使用的盒子：在公共盒子之上附加基线高度（ascent）。 */
export interface MeasuredLayoutBox extends FormulaLayoutBox {
  ascent: number;
  children?: MeasuredLayoutBox[];
  visualLines?: readonly FormulaRowFragment[];
}

export interface FormulaRowFragment extends FormulaVisualLine {
  readonly sourceRow: number;
  readonly baseline: number;
  readonly bodyRight: number;
  readonly labelOnSeparateLine?: boolean;
}

export interface FormulaSoftWrapOptions {
  readonly continuationIndent?: number;
}

export type FormulaSoftWrap = false | FormulaSoftWrapOptions;

export interface FormulaLayoutWrapOptions {
  readonly wrap?: FormulaSoftWrap;
}

export interface FormulaNumberingPlacement {
  readonly numbered?: boolean;
  readonly numberingLabels?: readonly FormulaNumberingLabel[];
  readonly leader?: FormulaLeader;
  readonly numberPlacement?: 'svg' | 'external';
}

export interface FormulaNumberingGeometryRow {
  readonly rowIndex: number;
  readonly bodyRight: number;
  readonly baseline: number;
  readonly mathAxis: number;
  readonly labelLeft: number | null;
  readonly labelBaseline: number | null;
  readonly labelOnSeparateLine: boolean;
}

export interface FormulaNumberingGeometry {
  readonly width: number;
  readonly placement: 'svg' | 'external';
  readonly rows: readonly FormulaNumberingGeometryRow[];
}

export interface FormulaLayout {
  root: FormulaLayoutBox;
  width: number;
  height: number;
  lines: FormulaVisualLine[];
  readonly numberingGeometry?: FormulaNumberingGeometry;
  /** Out-of-flow drawing shared with the mounted read-only host. */
  readonly externalDecoration?: FormulaLayoutBox;
}

export interface FormulaLayoutOptions extends FormulaNumberingPlacement, FormulaLayoutWrapOptions {
  display?: FormulaDisplay;
  displayMode?: boolean;
  fontSize?: number;
  maxWidth?: number;
}
