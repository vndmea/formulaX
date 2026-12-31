import type { BraketHelperKind, Namespace } from './scope';
import { tokenizeLatex } from './tokens';

/**
 * 预定义宏（5-I10 首批 + 5-I12 带参）：\R/\Z/\N/\cnums/\Complex → \mathbb{X}；
 * \bra/\ket/\braket/\Bra/\Ket 为带参宏（numArgs = 1，body 用 #1）。
 * body tokens 为展开目标的 token 化（pos 相对字面量，展开时重定位到调用处）。
 * \mathinner 不实现（5-P10 裁定 6：不新增节点、丢弃包装，内容按 Ord），
 * 故 bra/ket 展开体直接给 \langle … | 序列。
 */
interface BuiltinMacroSpec {
  readonly name: string;
  readonly literal: string;
  readonly numArgs: number;
  /** T5-B2：\Braket/\Set/\set 走专用助手，literal 仅占位不参与展开。 */
  readonly helper?: BraketHelperKind;
}

const PREDEFINED_MACROS: readonly BuiltinMacroSpec[] = [
  { name: 'R', literal: '\\mathbb{R}', numArgs: 0 },
  { name: 'Z', literal: '\\mathbb{Z}', numArgs: 0 },
  { name: 'N', literal: '\\mathbb{N}', numArgs: 0 },
  { name: 'cnums', literal: '\\mathbb{C}', numArgs: 0 },
  { name: 'Complex', literal: '\\mathbb{C}', numArgs: 0 },
  // 5-I12 bra/ket（KaTeX macros.ts:920-924；mathinner 包装按裁定 6 丢弃）。
  // 实参用花括号包裹：展开后是文本流，`\langle` 后直接接字母会被读成 `\langlex`。
  { name: 'bra', literal: '\\langle{#1}|', numArgs: 1 },
  { name: 'ket', literal: '|{#1}\\rangle', numArgs: 1 },
  { name: 'braket', literal: '\\langle{#1}\\rangle', numArgs: 1 },
  { name: 'Bra', literal: '\\left\\langle{#1}\\right|', numArgs: 1 },
  { name: 'Ket', literal: '\\left|{#1}\\right\\rangle', numArgs: 1 },
  // 5-I13 零参纯别名 63 条（KaTeX v0.19.1 src/macros.ts 逐条原样提取）。
  // 剔除 \lq（反引号）与 \rq（prime 语义，非别名）；序列化保存展开后形式。
  // T5-B2（KaTeX macros.ts:925-976 braketHelper）：\Braket/\Set/\set 为 JS 函数宏，
  // 实参须按分隔竖线改写，字符串宏表无法表达，改由 expandBraketHelper 展开。
  // 三者 literal 仅占位；\bra@ket/\bra@set 不登记（用户直接写报 invalid-character，派单 §6 第 3 条）。
  { name: 'Braket', literal: '', numArgs: 1, helper: 'braket' },
  { name: 'Set', literal: '', numArgs: 1, helper: 'set' },
  { name: 'set', literal: '', numArgs: 1, helper: 'smallset' },
  // -- 正体希腊大写 → \mathrm（13 条）
  { name: 'Alpha', literal: '\\mathrm{A}', numArgs: 0 },
  { name: 'Beta', literal: '\\mathrm{B}', numArgs: 0 },
  { name: 'Chi', literal: '\\mathrm{X}', numArgs: 0 },
  { name: 'Epsilon', literal: '\\mathrm{E}', numArgs: 0 },
  { name: 'Eta', literal: '\\mathrm{H}', numArgs: 0 },
  { name: 'Iota', literal: '\\mathrm{I}', numArgs: 0 },
  { name: 'Kappa', literal: '\\mathrm{K}', numArgs: 0 },
  { name: 'Mu', literal: '\\mathrm{M}', numArgs: 0 },
  { name: 'Nu', literal: '\\mathrm{N}', numArgs: 0 },
  { name: 'Omicron', literal: '\\mathrm{O}', numArgs: 0 },
  { name: 'Rho', literal: '\\mathrm{P}', numArgs: 0 },
  { name: 'Tau', literal: '\\mathrm{T}', numArgs: 0 },
  { name: 'Zeta', literal: '\\mathrm{Z}', numArgs: 0 },
  // -- 变体希腊 → \mathit（11 条）
  { name: 'varDelta', literal: '\\mathit{\\Delta}', numArgs: 0 },
  { name: 'varGamma', literal: '\\mathit{\\Gamma}', numArgs: 0 },
  { name: 'varLambda', literal: '\\mathit{\\Lambda}', numArgs: 0 },
  { name: 'varOmega', literal: '\\mathit{\\Omega}', numArgs: 0 },
  { name: 'varPhi', literal: '\\mathit{\\Phi}', numArgs: 0 },
  { name: 'varPi', literal: '\\mathit{\\Pi}', numArgs: 0 },
  { name: 'varPsi', literal: '\\mathit{\\Psi}', numArgs: 0 },
  { name: 'varSigma', literal: '\\mathit{\\Sigma}', numArgs: 0 },
  { name: 'varTheta', literal: '\\mathit{\\Theta}', numArgs: 0 },
  { name: 'varUpsilon', literal: '\\mathit{\\Upsilon}', numArgs: 0 },
  { name: 'varXi', literal: '\\mathit{\\Xi}', numArgs: 0 },
  // -- 箭头（14 条）
  { name: 'Harr', literal: '\\Leftrightarrow', numArgs: 0 },
  { name: 'Larr', literal: '\\Leftarrow', numArgs: 0 },
  { name: 'Lrarr', literal: '\\Leftrightarrow', numArgs: 0 },
  { name: 'Rarr', literal: '\\Rightarrow', numArgs: 0 },
  { name: 'darr', literal: '\\downarrow', numArgs: 0 },
  { name: 'hArr', literal: '\\Leftrightarrow', numArgs: 0 },
  { name: 'harr', literal: '\\leftrightarrow', numArgs: 0 },
  { name: 'lArr', literal: '\\Leftarrow', numArgs: 0 },
  { name: 'larr', literal: '\\leftarrow', numArgs: 0 },
  { name: 'lrArr', literal: '\\Leftrightarrow', numArgs: 0 },
  { name: 'lrarr', literal: '\\leftrightarrow', numArgs: 0 },
  { name: 'rArr', literal: '\\Rightarrow', numArgs: 0 },
  { name: 'rarr', literal: '\\rightarrow', numArgs: 0 },
  { name: 'uarr', literal: '\\uparrow', numArgs: 0 },
  // -- 集合与数集（3 条）
  { name: 'Reals', literal: '\\mathbb{R}', numArgs: 0 },
  { name: 'natnums', literal: '\\mathbb{N}', numArgs: 0 },
  { name: 'reals', literal: '\\mathbb{R}', numArgs: 0 },
  // -- 符号与关系（17 条）
  { name: 'Bbbk', literal: '\\Bbb{k}', numArgs: 0 },
  { name: 'alef', literal: '\\aleph', numArgs: 0 },
  { name: 'alefsym', literal: '\\aleph', numArgs: 0 },
  { name: 'empty', literal: '\\emptyset', numArgs: 0 },
  { name: 'exist', literal: '\\exists', numArgs: 0 },
  { name: 'image', literal: '\\Im', numArgs: 0 },
  { name: 'infin', literal: '\\infty', numArgs: 0 },
  { name: 'isin', literal: '\\in', numArgs: 0 },
  { name: 'ne', literal: '\\neq', numArgs: 0 },
  { name: 'plusmn', literal: '\\pm', numArgs: 0 },
  { name: 'real', literal: '\\Re', numArgs: 0 },
  { name: 'sdot', literal: '\\cdot', numArgs: 0 },
  { name: 'sub', literal: '\\subset', numArgs: 0 },
  { name: 'sube', literal: '\\subseteq', numArgs: 0 },
  { name: 'thetasym', literal: '\\vartheta', numArgs: 0 },
  { name: 'dotsb', literal: '\\cdots', numArgs: 0 },
  { name: 'dotsm', literal: '\\cdots', numArgs: 0 },
  // -- 点与间距（5 条）
  { name: 'dotsi', literal: '\\!\\cdots', numArgs: 0 },
  { name: 'medspace', literal: '\\:', numArgs: 0 },
  { name: 'thinspace', literal: '\\,', numArgs: 0 },
  { name: 'thickspace', literal: '\\;', numArgs: 0 },
  { name: 'negthinspace', literal: '\\!', numArgs: 0 },
  // T7-B13：P13 零参宏机制下的符号、双线箭头与复合关系别名。
  { name: 'weierp', literal: '\\wp', numArgs: 0 },
  { name: 'supe', literal: '\\supseteq', numArgs: 0 },
  { name: 'Darr', literal: '\\Downarrow', numArgs: 0 },
  { name: 'dArr', literal: '\\Downarrow', numArgs: 0 },
  { name: 'Uarr', literal: '\\Uparrow', numArgs: 0 },
  { name: 'uArr', literal: '\\Uparrow', numArgs: 0 },
  { name: 'bull', literal: '\\bullet', numArgs: 0 },
  { name: 'clubs', literal: '\\clubsuit', numArgs: 0 },
  { name: 'diamonds', literal: '\\diamondsuit', numArgs: 0 },
  { name: 'hearts', literal: '\\heartsuit', numArgs: 0 },
  { name: 'spades', literal: '\\spadesuit', numArgs: 0 },
  { name: 'Dagger', literal: '\\ddagger', numArgs: 0 },
  { name: 'sect', literal: '\\S', numArgs: 0 },
  { name: 'colonequals', literal: '\\coloneqq', numArgs: 0 },
  { name: 'coloncolon', literal: '\\dblcolon', numArgs: 0 },
  { name: 'coloncolonapprox', literal: '\\Colonapprox', numArgs: 0 },
  { name: 'coloncolonequals', literal: '\\Coloneqq', numArgs: 0 },
  { name: 'coloncolonminus', literal: '\\Coloneq', numArgs: 0 },
  { name: 'coloncolonsim', literal: '\\Colonsim', numArgs: 0 },
  { name: 'colonminus', literal: '\\coloneq', numArgs: 0 },
  { name: 'equalscolon', literal: '\\eqqcolon', numArgs: 0 },
  { name: 'equalscoloncolon', literal: '\\Eqqcolon', numArgs: 0 },
  { name: 'minuscolon', literal: '\\eqcolon', numArgs: 0 },
  { name: 'minuscoloncolon', literal: '\\Eqcolon', numArgs: 0 },
  // 5-I14（P14）逻辑蕴含宏（KaTeX macros.ts:383-385 原样展开体）：
  // \DOTSB 为零宽标记不复刻（L4）；展开后保存为 `\;\Longleftrightarrow\;` 形式。
  { name: 'iff', literal: '\\;\\Longleftrightarrow\\;', numArgs: 0 },
  { name: 'implies', literal: '\\;\\Longrightarrow\\;', numArgs: 0 },
  { name: 'impliedby', literal: '\\;\\Longleftarrow\\;', numArgs: 0 },
];

/** 把预定义宏注入 namespace 全局层。 */
export function installBuiltinMacros(ns: Namespace): void {
  for (const spec of PREDEFINED_MACROS) {
    ns.set(
      spec.name,
      {
        tokens: tokenizeLatex(spec.literal),
        numArgs: spec.numArgs,
        builtin: true,
        helper: spec.helper,
      },
      true,
    );
  }
}
