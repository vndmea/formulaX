import type { FractionInfixCommand, FractionLength } from './fraction';
import type { FormulaDelimiter, SizeCommandLevel } from './delimiters';
import type { BigOperatorCommand } from './symbols';

export type { FormulaDelimiter } from './delimiters';

export type FormulaNodeId = string;

export interface FormulaDoc {
  type: 'doc';
  id: FormulaNodeId;
  root: FormulaRow;
}

export interface FormulaRow {
  type: 'row';
  id: FormulaNodeId;
  children: FormulaNode[];
}

export interface FormulaSymbolNode {
  type: 'symbol';
  id: FormulaNodeId;
  value: string;
  /** 命令式符号（\times、\to 等）的原始拼写；序列化时优先于 value 输出以保留别名。 */
  command?: string;
  /** 5-I12：可直接键入字面（目前仅 `|`）的源拼写；value 存渲染字形（U+2223），
   * 序列化优先输出本字段，保证 `|` 原样往返（与命令 `\|` 的 U+2225 区分）。 */
  literal?: string;
}

/** 函数原子（\sin、\log 等）：单个原子，可作为上下标底数。 */
export interface FormulaFunctionNode {
  type: 'function';
  id: FormulaNodeId;
  name: string;
}

export type FormulaFractionVariant =
  | { command: 'binom' | 'dbinom' | 'tbinom' }
  | { command: 'cfrac'; alignment?: 'l' | 'r' | 'c' }
  | { command: 'genfrac'; open?: FormulaDelimiter; close?: FormulaDelimiter; length?: FractionLength; style?: '0' | '1' | '2' | '3' }
  | { command: Exclude<FractionInfixCommand, 'above'> }
  | { command: 'above'; length: FractionLength };

export interface FormulaFractionNode {
  variant?: FormulaFractionVariant;
  type: 'frac';
  id: FormulaNodeId;
  numerator: FormulaRow;
  denominator: FormulaRow;
  /** 显式变体档位（\dfrac→display、\tfrac→text）；缺省 \frac 按 display 档（1.0×）。 */
  style?: 'display' | 'text';
}

export interface FormulaRadicalNode {
  type: 'radical';
  id: FormulaNodeId;
  index?: FormulaRow;
  body: FormulaRow;
}

export type FormulaScriptRole = 'sub' | 'sup';

export interface FormulaScriptsNode {
  type: 'scripts';
  id: FormulaNodeId;
  base: FormulaRow;
  /** A parsed empty group is a real prescript base, not an unfilled editor slot. */
  explicitEmptyBase?: true;
  sub?: FormulaRow;
  sup?: FormulaRow;
}

export interface FormulaDelimitersNode {
  type: 'delimiters';
  id: FormulaNodeId;
  /** 左定界符拼写：字面 `(`/`[` 或命令式 `\langle` 等（5-I11）。 */
  open: FormulaDelimiter;
  /** 右定界符拼写：与 open 独立（`\left( … \right]` 合法，KaTeX 同口径）。 */
  close: FormulaDelimiter;
  stretchy: boolean;
  body: FormulaRow;
}

/**
 * `\middle` 中缀定界符（T5-B1）：只允许出现在未闭合的 `\left` 内，与左右定界符
 * 同高拉伸、两侧各 0.05em。`\middle.` 为空定界符（无字形、不拉伸、无间距），
 * 序列化保留原拼写（不反推字形）。
 */
export interface FormulaMiddleNode {
  type: 'middle';
  id: FormulaNodeId;
  /** 定界符拼写，与 open/close 同口径（字面字符或 `\` + 命令）。 */
  delimiter: FormulaDelimiter;
}

/** 尺寸定界符（`\bigl(` 等）：单个定界符原子，尺寸档 1–4 取自命令族。 */
export interface FormulaDelimiterSizeNode {
  type: 'delimiterSize';
  id: FormulaNodeId;
  /** 尺寸命令名（不含反斜杠）：big/Big/bigg/Bigg + l/r/m 后缀。 */
  command: string;
  level: SizeCommandLevel;
  /** 定界符拼写（限 sizeable 条目）。 */
  delimiter: FormulaDelimiter;
}

export interface FormulaGroupNode {
  type: 'group';
  id: FormulaNodeId;
  body: FormulaRow;
}

/** 大运算符命令：由 kernel/symbols.ts 的 BIG_OPERATOR_ENTRIES 表推导（5-I14 M4），
 *  新增运算符只改表，不再逐条改本类型。 */
export type FormulaOperatorCommand = BigOperatorCommand;

/** 显式限位后缀：\limits 强制上下堆叠、\nolimits 强制右侧上下标。 */
export type FormulaLimitsOverride = 'limits' | 'nolimits';

/** 大运算符：上下限是节点的直接子行（\lim 仅有下限位 sub）。 */
export interface FormulaOperatorNode {
  type: 'operator';
  id: FormulaNodeId;
  command: FormulaOperatorCommand;
  /** 显式限位后缀覆盖该运算符默认限位模式；缺省按表内 limitsMode。 */
  limits?: FormulaLimitsOverride;
  sub?: FormulaRow;
  sup?: FormulaRow;
}

export type MathClassCommand =
  | 'mathord' | 'mathbin' | 'mathrel' | 'mathopen' | 'mathclose' | 'mathpunct' | 'mathinner';

export interface FormulaMathClassNode {
  type: 'mathClass';
  id: FormulaNodeId;
  command: MathClassCommand;
  body: FormulaRow;
}

export interface FormulaCustomOperatorNode {
  type: 'customOperator';
  id: FormulaNodeId;
  command: 'mathop' | 'operatorname*' | 'operatornamewithlimits';
  body: FormulaRow;
  limits?: FormulaLimitsOverride;
  sub?: FormulaRow;
  sup?: FormulaRow;
}

export interface FormulaModNode {
  type: 'mod';
  id: FormulaNodeId;
  command?: 'pmod' | 'pod';
  body: FormulaRow;
}

export type FormulaMathAnnotationNode = { type: 'mathAnnotation'; id: FormulaNodeId } & (
  | { command: 'angln' }
  | { command: 'boxed' | 'cancel' | 'bcancel' | 'xcancel' | 'angl' | 'phase'; body: FormulaRow }
);

export interface FormulaRuleNode {
  type: 'rule';
  id: FormulaNodeId;
  raise?: FractionLength;
  width: FractionLength;
  height: FractionLength;
}

export type FormulaBoxNode = { type: 'box'; id: FormulaNodeId } & (
  | { command: 'mathstrut' }
  | { command: 'smash'; body: FormulaRow; bodyMode: 'math' | 'text'; option?: string }
  | { command: 'raisebox'; body: FormulaRow; bodyMode: 'text'; distance: FractionLength }
  | {
    command: 'phantom' | 'hphantom' | 'vphantom' | 'mathllap' | 'mathrlap' | 'mathclap' | 'llap' | 'rlap'
      | 'hbox' | 'vcenter' | 'reflectbox' | 'mathreflectbox';
    body: FormulaRow;
    bodyMode: 'math' | 'text';
  }
);

export interface FormulaBreakControlNode {
  type: 'breakControl';
  id: FormulaNodeId;
  command: 'allowbreak' | 'nobreak';
}

export type FormulaMatrixEnv =
  | 'matrix' | 'pmatrix' | 'bmatrix' | 'cases'
  | 'Bmatrix' | 'vmatrix' | 'Vmatrix'
  | 'matrix*' | 'pmatrix*' | 'bmatrix*' | 'Bmatrix*' | 'vmatrix*' | 'Vmatrix*'
  | 'dcases' | 'drcases' | 'rcases'
  | 'smallmatrix'
  | 'array';

/** 列对齐档位：* 变体可选取参 [l|c|r]、array 列规格逐列。 */
export type MatrixAlign = 'l' | 'c' | 'r';

/** 行级横线记号种类（\hline 实线 / \hdashline 虚线）。 */
export type MatrixHline = 'hline' | 'hdashline';

/** 环境内行分隔符拼写（\cr 与 \\ 语义等价，保拼写 roundtrip）。 */
export type MatrixRowSeparator = 'linebreak' | 'cr';

/** 显式间距命令：\, \: \; \! \quad \qquad \enspace（单字符为 ',', ':', ';', '!'）。 */
export type SpacingCommand =
  | ',' | ':' | ';' | '!' | 'quad' | 'qquad' | 'enspace'
  | ' ' | '>' | 'space' | 'nobreakspace' | 'negmedspace' | 'negthickspace'
  | 'kern' | 'mkern' | 'mskip' | 'hskip' | 'hspace';

/** 显式间距原子：无字形、宽度为显式间距，占用位置但优先于六类自动间距。 */
export interface FormulaSpacingNode {
  type: 'spacing';
  id: FormulaNodeId;
  command: SpacingCommand;
  length?: FractionLength;
  shorthand?: '~';
}

/**
 * 重音命令（\hat \tilde \bar \breve \acute \grave \check \mathring \dot \ddot \vec）
 * 与宽体重音（\widehat \widetilde）。base 为单一子行，重音字形位于其上方；
 * 宽体（\widehat/\widetilde）随 base 宽度伸缩。整体按 Ord 参与六类自动间距。
 */
export type AccentCommand =
  | 'hat' | 'tilde' | 'bar' | 'breve' | 'acute' | 'grave'
  | 'check' | 'mathring' | 'dot' | 'ddot' | 'vec'
  | 'widehat' | 'widetilde'
  | 'dddot' | 'ddddot' | 'widecheck' | 'utilde';

export type TextAccentCommand = '"' | "'" | '.' | '=' | '^' | '`' | '~' | 'H' | 'r' | 'u' | 'v';

export interface FormulaAccentNode {
  type: 'accent';
  id: FormulaNodeId;
  command: AccentCommand | TextAccentCommand;
  base: FormulaRow;
}

/**
 * over/under 族命令：线（\overline/\underline，无注记）、花括号
 * （\overbrace/\underbrace，可选注记）、注记（\overset/\underset，
 * 注记 + base 双槽，注记必填）。base 可为复合行；整体按 Ord 参与六类自动间距。
 */
export type OverUnderCommand =
  | 'overline' | 'underline'
  | 'overbrace' | 'underbrace'
  | 'overset' | 'underset' | 'stackrel'
  | 'underbar' | 'overbracket' | 'underbracket'
  | 'overgroup' | 'undergroup' | 'overlinesegment' | 'underlinesegment'
  | 'overleftarrow' | 'overrightarrow' | 'overleftrightarrow' | 'Overrightarrow'
  | 'overleftharpoon' | 'overrightharpoon'
  | 'underleftarrow' | 'underrightarrow' | 'underleftrightarrow';

export interface FormulaOverUnderNode {
  type: 'overunder';
  id: FormulaNodeId;
  command: OverUnderCommand;
  base: FormulaRow;
  /** 注记槽：方括号与花括号可缺省，叠排命令必填。 */
  note?: FormulaRow;
}

/**
 * 文本模式命令（\text 及显式字体变体）。
 * content 为单一子行，按文本模式语义处理（空格显著、文本字面集独立于数学模式）。
 */
export type TextFontCommand =
  | 'text' | 'textbf' | 'textit' | 'textnormal'
  | 'textrm' | 'textsf' | 'texttt' | 'textmd' | 'textup';

export type TextCommand = TextFontCommand | 'textcircled' | 'emph' | 'fbox' | 'sout';

/** 文本模式节点：内容为单一子行，整体按 Ord 参与六类间距。 */
export interface FormulaTextNode {
  type: 'text';
  id: FormulaNodeId;
  command: TextCommand;
  content: FormulaRow;
}

export interface FormulaInlineMathNode {
  type: 'inlineMath';
  id: FormulaNodeId;
  body: FormulaRow;
}

export interface FormulaVerbatimNode {
  type: 'verbatim';
  id: FormulaNodeId;
  delimiter: string;
  starred: boolean;
  value: string;
}

/**
 * 颜色命令（\textcolor 显式体 / \color 隐式体，批次三第二包）。
 * color 串按 parseColorGroup 同口径规范存储（保拼写，裸 6 位补 `#`）。
 * body 为数学模式子行。间距类：\textcolor（显式体）整体按 Ord；\color（隐式体）
 * 按间距类透传（修订裁定 6——对外边界取体内首/末元素的有效间距类）。
 */
export interface FormulaColorNode {
  type: 'color';
  id: FormulaNodeId;
  /** \textcolor（显式体）与 \color（隐式体到组边界）区分，序列化口径不同。 */
  command: 'textcolor' | 'color';
  color: string;
  body: FormulaRow;
  textBody?: true;
}

/**
 * 色盒命令（\colorbox 背景 / \fcolorbox 背景 + 边框，批次三第二包）。
 * border 缺省 = \colorbox；存在 = \fcolorbox（首颜色参数为边框色）。
 * body 为文本模式子行（KaTeX hbox 同口径：字面集 + 空格折叠，嵌套命令拒绝）。
 */
export interface FormulaColorBoxNode {
  type: 'colorBox';
  id: FormulaNodeId;
  background: string;
  border?: string;
  body: FormulaRow;
}

/**
 * 数学字体族（批次三第三包）。11 族：
 * 系统栈族 7（mathrm/mathit/mathbf/mathnormal/mathsf/mathtt/boldsymbol）复用
 * 5-P5 字体栈 + fontStyle/fontWeight；Unicode 映射族 4（mathbb/mathcal/mathfrak/
 * mathscr）按 kernel/font.ts 的 ASCII→Mathematical Alphanumeric Symbols 确定性映射，
 * 无映射字符回退正体衬线。
 */
export type MathFontFamily =
  | 'mathrm'
  | 'mathit'
  | 'mathbf'
  | 'mathnormal'
  | 'mathbb'
  | 'mathcal'
  | 'mathfrak'
  | 'mathscr'
  | 'mathsf'
  | 'mathtt'
  | 'boldsymbol';

/** font 节点形态：argument = 显式体（parseArgument）、switch = 隐式体到组边界（\rm 系）、binrel = \boldsymbol/\bm。 */
export type MathFontForm = 'argument' | 'switch' | 'binrel';

/**
 * 数学字体命令（\mathrm/\mathit/…/\boldsymbol/\rm/\bf/… 及别名 \Bbb/\bold/\frak/\bm，批次三第三包）。
 * command 存原始拼写（序列化保拼写）；family 存解析后目标族（别名解析入族，渲染/间距判定用）；
 * form 决定序列化与间距类（参数形透传 / 开关形 Ord / binrel）。
 * body 为数学模式子行。
 */
export interface FormulaFontNode {
  type: 'font';
  id: FormulaNodeId;
  command: string;
  family: MathFontFamily;
  form: MathFontForm;
  body: FormulaRow;
}

/**
 * 多行对齐环境（批次四第二包 5-P9）：aligned/alignedat/gather/gather*、gathered/split。
 * alignedat 带必选取参 {n}（正整数列对数）；gather/gather*、split 仅公式顶层合法。
 */
export type MultilineEnv =
  | 'aligned'
  | 'alignedat'
  | 'gather'
  | 'gather*'
  | 'gathered'
  | 'split'
  | NumberingEnv;

export type NumberingEnv = 'align' | 'align*' | 'alignat' | 'alignat*' | 'equation' | 'equation*';

/**
 * 多行对齐节点（5-P9）：rows 为行序列，行 = 对齐单元格序列（`&` 切换对齐单元，
 * 与矩阵列分隔语义分叉，故不复用 matrix 节点）。对齐模式列 0=r、1=l 交替，
 * 对间列距 1em、对内 0em（alignedat 全 0em）；gather 系单列居中。行距 0.25em
 * （AMS 多行族）。整体按 Ord 参与六类自动间距。空体合法（单空行结构）。
 */
export interface FormulaMultilineNode {
  type: 'multiline';
  id: FormulaNodeId;
  env: MultilineEnv;
  rows: FormulaRow[][];
  /** alignedat 取参 {n}（正整数列对数）；仅 alignedat 环境存在该字段。 */
  pairs?: number;
  /** Declared column-pair spelling in alignat and alignat*. */
  pairsSource?: string;
  /** Additional gap on each internal row boundary, including its source unit. */
  rowGaps?: (string | null)[];
  /** Source-only final row separator, optionally followed by a size. */
  trailingBreak?: { gap?: string };
  /** 行分隔符拼写（\cr 语义同 \\，保拼写——宏批 D7；矩阵同构口径）。仅含 \cr 时存储。 */
  rowSeparators?: MatrixRowSeparator[];
  /** 行距缩放（\arraystretch 值 × 族基准 0.25em）；缺省 = 1（布局 ?? 1）。 */
  arraystretch?: number;
}

/**
 * \substack 节点（5-P9）：脚本尺寸（字号 ×0.7）、单列居中、行距 0.05em，
 * 体为行序列按 `\\` 分行。整体按 Ord（算符上下限典型位，脚本档不改变间距类）。
 */
export interface FormulaSubstackNode {
  type: 'substack';
  id: FormulaNodeId;
  rows: FormulaRow[];
}

/** 顶层 `\\` 换行节点（5-P9）：行流内联、无子槽、无间距类（break 节点），布局折行无附加间距。 */
export interface FormulaCrNode {
  type: 'cr';
  id: FormulaNodeId;
  command?: 'newline';
}

export interface FormulaTagNode {
  type: 'formulaTag';
  id: FormulaNodeId;
  starred: boolean;
  content: FormulaRow;
}

export interface FormulaNumberSuppressionNode {
  type: 'numberSuppression';
  id: FormulaNodeId;
  command: 'nonumber' | 'notag';
}

/**
 * \pmb 伪粗体（批次三第三包）。体为显式参数（parseArgument）。
 * 渲染以 textShadow "0.02em 0.01em 0.04px" 叠影近似粗体，体盒度量不变（影不参与布局）。
 * 间距类 = binrelClass（取 body 首元素的有效间距类——参数括号已由 parseArgument 消费，体原样）。
 */
export interface FormulaPmbNode {
  type: 'pmb';
  id: FormulaNodeId;
  body: FormulaRow;
}

/**
 * 矩阵/分段环境（批次四第一包扩展）：cells 按行主序扁平存储，行数 = cells.length / columns。
 * align = * 变体可选取参（显式 [l|c|r] 才存，缺省 c 不序列化 [c]）；
 * colSpec = array 列规格原始串（保拼写 roundtrip）；hlines = 行级横线记号串
 * （hlines[i] 为第 i 行上边界、hlines[rows] 为末行下边界）；rowSeparators =
 * 行分隔符拼写（\cr 语义同 \\，保拼写）。缺省字段均 undefined，序列化回退旧口径。
 */
export interface FormulaMatrixNode {
  type: 'matrix';
  id: FormulaNodeId;
  env: FormulaMatrixEnv;
  columns: number;
  cells: FormulaRow[];
  align?: MatrixAlign;
  colSpec?: string;
  hlines?: MatrixHline[][];
  rowSeparators?: MatrixRowSeparator[];
  /** 行距缩放（\arraystretch 值 × 族基准 0.1em）；缺省 = 1（布局 ?? 1）。 */
  arraystretch?: number;
}

export interface FormulaStretchyArrowNode {
  type: 'stretchyArrow';
  id: FormulaNodeId;
  command:
    | 'xtwoheadleftarrow' | 'xtwoheadrightarrow'
    | 'xhookleftarrow' | 'xhookrightarrow'
    | 'xLeftarrow' | 'xleftarrow' | 'xLeftrightarrow' | 'xleftrightarrow' | 'xRightarrow' | 'xrightarrow'
    | 'xleftharpoondown' | 'xleftharpoonup' | 'xrightharpoondown' | 'xrightharpoonup'
    | 'xleftrightharpoons' | 'xrightleftharpoons' | 'xlongequal' | 'xmapsto' | 'xtofrom';
  above: FormulaRow;
  below?: FormulaRow;
}

export type FormulaDeclarationCommand =
  | 'displaystyle' | 'textstyle' | 'scriptstyle' | 'scriptscriptstyle'
  | 'tiny' | 'sixptsize' | 'scriptsize' | 'footnotesize' | 'small' | 'normalsize'
  | 'large' | 'Large' | 'LARGE' | 'huge' | 'Huge';

/** A layout-state switch for the remainder of its row. */
export interface FormulaDeclarationNode {
  type: 'declaration';
  id: FormulaNodeId;
  command: FormulaDeclarationCommand;
}

type LabeledDelimiter = '>' | '<' | 'V' | 'A';
type UnlabeledDelimiter = '=' | '|' | '.';
type CdSeparator = '\\\\' | '\\cr' | '&';

type CdArrow = { kind: 'arrow'; id: string } & (
  | { delimiter: LabeledDelimiter; labels: [FormulaRow, FormulaRow] }
  | { delimiter: UnlabeledDelimiter; labels?: undefined }
);

type CdCell = { kind: 'object'; row: FormulaRow } | CdArrow;

interface FormulaCdNode {
  type: 'cd';
  id: string;
  rows: CdCell[][];
  separators: CdSeparator[];
}

export type FormulaNode =
  | FormulaDeclarationNode
  | FormulaSymbolNode
  | FormulaFunctionNode
  | FormulaFractionNode
  | FormulaRadicalNode
  | FormulaScriptsNode
  | FormulaDelimitersNode
  | FormulaDelimiterSizeNode
  | FormulaMiddleNode
  | FormulaGroupNode
  | FormulaOperatorNode
  | FormulaMathClassNode
  | FormulaCustomOperatorNode
  | FormulaModNode
  | FormulaMathAnnotationNode
  | FormulaRuleNode
  | FormulaBoxNode
  | FormulaBreakControlNode
  | FormulaCdNode
  | FormulaMatrixNode
  | FormulaSpacingNode
  | FormulaAccentNode
  | FormulaOverUnderNode
  | FormulaStretchyArrowNode
  | FormulaTextNode
  | FormulaVerbatimNode
  | FormulaInlineMathNode
  | FormulaColorNode
  | FormulaColorBoxNode
  | FormulaFontNode
  | FormulaPmbNode
  | FormulaMultilineNode
  | FormulaSubstackNode
  | FormulaCrNode
  | FormulaTagNode
  | FormulaNumberSuppressionNode;

export type FormulaRowRole =
  | 'root'
  | 'numerator'
  | 'denominator'
  | 'base'
  | FormulaScriptRole
  | 'body'
  | 'index'
  | 'cell'
  | 'note'
  | 'above'
  | 'below'
  | 'content';

export type FormulaStructure =
  | { type: 'frac' }
  | { type: 'radical'; indexed?: boolean }
  | { type: 'scripts'; role: FormulaScriptRole }
  | { type: 'delimiters'; open: FormulaDelimiter; close?: FormulaDelimiter; stretchy?: boolean }
  | { type: 'delimiterSize'; command: string; delimiter: FormulaDelimiter }
  | { type: 'function'; name: string }
  | { type: 'symbol'; command: string }
  | { type: 'operator'; command: FormulaOperatorCommand }
  | { type: 'matrix'; env: FormulaMatrixEnv; rows: number; columns: number }
  | { type: 'multilineEdit'; action: 'insertRow' | 'deleteRow' | 'insertColumn' | 'deleteColumn' }
  | { type: 'formulaTag'; starred?: boolean };

export interface FormulaCaretSelection {
  rowId: FormulaNodeId;
  offset: number;
}

export interface FormulaSelection extends FormulaCaretSelection {
  anchor?: FormulaCaretSelection;
}

export type FormulaDiagnosticType =
  | 'unclosed-group'
  | 'unexpected-close'
  | 'unsupported-command'
  | 'invalid-character'
  | 'missing-base'
  | 'duplicate-script'
  | 'unclosed-environment'
  | 'mismatched-environment'
  | 'invalid-color'
  | 'invalid-macro-definition'
  | 'macro-expansion-limit';

export interface FormulaDiagnostic {
  type: FormulaDiagnosticType;
  position: number;
  message: string;
}

export type FormulaLoadResult =
  | { ok: true }
  | { ok: false; diagnostics: FormulaDiagnostic[] };

export type FormulaSaveResult =
  | { ok: true; latex: string }
  | { ok: false; reason: 'empty' }
  | { ok: false; reason: 'incomplete'; target: FormulaCaretSelection };

export type FormulaHistoryReason = 'insert' | 'structure' | 'delete';

export interface FormulaHistorySnapshot {
  doc: FormulaDoc;
  selection: FormulaSelection;
}

export interface FormulaHistoryEntry {
  before: FormulaHistorySnapshot;
  after: FormulaHistorySnapshot;
  reason: FormulaHistoryReason;
  timestamp: number;
}

export interface FormulaCommandResult {
  doc: FormulaDoc;
  selection: FormulaSelection;
  changed: boolean;
}
