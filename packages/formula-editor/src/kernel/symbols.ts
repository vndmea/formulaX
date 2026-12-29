/**
 * Phase-3 symbol, function, and big-operator tables (EDITOR-005), extended in
 * phase-5 prep with the S5-A symbol families (greek variants, sets, logic,
 * relations, arrows, misc) per the KaTeX v0.19.1 support table.
 *
 * Pure data module: no imports, no DOM. Parse, serialize, and layout all
 * consume these tables so command spelling, rendered glyph, and math class
 * never drift apart. Aliases (e.g. \to / \rightarrow) map to the same glyph
 * while keeping their own command spelling for serialization.
 */

export type MathClass = 'ord' | 'op' | 'bin' | 'rel' | 'open' | 'close' | 'punct' | 'inner';

export interface FormulaSymbolEntry {
  readonly command: string;
  readonly glyph: string;
  readonly mathClass: MathClass;
}

export interface FormulaFunctionAtom {
  readonly name: string;
  readonly text: string;
  readonly mathClass: MathClass;
}

export type OperatorLimitsMode = 'sub-sup' | 'under-over' | 'under';

/** 运算符本体装饰标记（5-I14 M5）：随基座宽度绘制在字形上/下侧，限位仍挂同一盒子。 */
export type OperatorMark = 'overline' | 'underline' | 'underrightarrow' | 'underleftarrow';

export interface FormulaBigOperator {
  readonly command: string;
  readonly glyph: string;
  readonly limitsMode: OperatorLimitsMode;
  readonly glyphScale: number;
  /** 本体装饰（\var*lim 族）：线/箭头绘制在字形远离限位的一侧。缺省无装饰。 */
  readonly mark?: OperatorMark;
}

function symbolEntry(command: string, glyph: string, mathClass: MathClass): FormulaSymbolEntry {
  return Object.freeze({ command, glyph, mathClass });
}

function functionEntry(name: string): FormulaFunctionAtom {
  return Object.freeze({ name, text: name, mathClass: 'op' });
}

function operatorEntry<C extends string>(
  command: C,
  glyph: string,
  limitsMode: OperatorLimitsMode,
  glyphScale: number,
  mark?: OperatorMark,
): FormulaBigOperator & { readonly command: C } {
  return Object.freeze(mark === undefined
    ? { command, glyph, limitsMode, glyphScale }
    : { command, glyph, limitsMode, glyphScale, mark });
}

export const greekLowercaseSymbols: readonly FormulaSymbolEntry[] = Object.freeze([
  symbolEntry('alpha', 'α', 'ord'),
  symbolEntry('beta', 'β', 'ord'),
  symbolEntry('gamma', 'γ', 'ord'),
  symbolEntry('delta', 'δ', 'ord'),
  symbolEntry('epsilon', '\u03F5', 'ord'), // ϵ U+03F5 lunate，勿与 \varepsilon 的 ε U+03B5 对调
  symbolEntry('zeta', 'ζ', 'ord'),
  symbolEntry('eta', 'η', 'ord'),
  symbolEntry('theta', 'θ', 'ord'),
  symbolEntry('iota', 'ι', 'ord'),
  symbolEntry('kappa', 'κ', 'ord'),
  symbolEntry('lambda', 'λ', 'ord'),
  symbolEntry('mu', 'μ', 'ord'),
  symbolEntry('nu', 'ν', 'ord'),
  symbolEntry('xi', 'ξ', 'ord'),
  symbolEntry('pi', 'π', 'ord'),
  symbolEntry('rho', 'ρ', 'ord'),
  symbolEntry('sigma', 'σ', 'ord'),
  symbolEntry('tau', 'τ', 'ord'),
  symbolEntry('upsilon', 'υ', 'ord'),
  symbolEntry('phi', '\u03D5', 'ord'), // ϕ U+03D5，勿与 \varphi 的 φ U+03C6 对调
  symbolEntry('chi', 'χ', 'ord'),
  symbolEntry('psi', 'ψ', 'ord'),
  symbolEntry('omega', 'ω', 'ord'),
  // S5-A 希腊变体（KaTeX 支持表 Letters/Greek，类 ord）：
  symbolEntry('varepsilon', '\u03B5', 'ord'), // ε U+03B5，勿与 \epsilon 的 ϵ U+03F5 对调
  symbolEntry('vartheta', 'ϑ', 'ord'),
  symbolEntry('varphi', '\u03C6', 'ord'), // φ U+03C6，勿与 \phi 的 ϕ U+03D5 对调
  symbolEntry('varsigma', 'ς', 'ord'),
  // T7-B9: logic, mathematical letters, and geometry.
  symbolEntry('omicron', '\u03BF', 'ord'), // U+03BF
  symbolEntry('varpi', '\u03D6', 'ord'), // U+03D6
  symbolEntry('varrho', '\u03F1', 'ord'), // U+03F1
]);

export const greekUppercaseSymbols: readonly FormulaSymbolEntry[] = Object.freeze([
  symbolEntry('Gamma', 'Γ', 'ord'),
  symbolEntry('Delta', 'Δ', 'ord'),
  symbolEntry('Theta', 'Θ', 'ord'),
  symbolEntry('Lambda', 'Λ', 'ord'),
  symbolEntry('Xi', 'Ξ', 'ord'),
  symbolEntry('Pi', 'Π', 'ord'),
  symbolEntry('Sigma', 'Σ', 'ord'),
  symbolEntry('Upsilon', 'Υ', 'ord'),
  symbolEntry('Phi', 'Φ', 'ord'),
  symbolEntry('Psi', 'Ψ', 'ord'),
  symbolEntry('Omega', 'Ω', 'ord'),
]);

export const binarySymbols: readonly FormulaSymbolEntry[] = Object.freeze([
  symbolEntry('bmod', 'mod', 'bin'),
  symbolEntry('times', '×', 'bin'),
  symbolEntry('div', '÷', 'bin'),
  symbolEntry('cdot', '\u22C5', 'bin'), // ⋅ U+22C5 DOT OPERATOR，非 · U+00B7 MIDDLE DOT
  symbolEntry('pm', '±', 'bin'),
  symbolEntry('mp', '∓', 'bin'),
  // S5-A 集合/逻辑二元运算（KaTeX 支持表 Operators/Binary，类 bin）：
  symbolEntry('cap', '∩', 'bin'),
  symbolEntry('cup', '∪', 'bin'),
  symbolEntry('wedge', '∧', 'bin'),
  symbolEntry('vee', '∨', 'bin'),
  // 5-I14（P14）：\minuso —— KaTeX MathML 支 `\char`⦵`（U+29B5 PLIMSOLL，macros.ts:828），类 bin。
  symbolEntry('minuso', '⦵', 'bin'),
  // T7-B6: KaTeX 0.19.1 binary symbols.
  symbolEntry('ast', '\u2217', 'bin'), // U+2217
  symbolEntry('bullet', '\u2219', 'bin'), // U+2219
  symbolEntry('circ', '\u2218', 'bin'), // U+2218
  symbolEntry('bigcirc', '\u25EF', 'bin'), // U+25EF
  symbolEntry('centerdot', '\u22C5', 'bin'), // U+22C5
  symbolEntry('dotplus', '\u2214', 'bin'), // U+2214
  symbolEntry('odot', '\u2299', 'bin'), // U+2299
  symbolEntry('ominus', '\u2296', 'bin'), // U+2296
  symbolEntry('oplus', '\u2295', 'bin'), // U+2295
  symbolEntry('oslash', '\u2298', 'bin'), // U+2298
  symbolEntry('otimes', '\u2297', 'bin'), // U+2297
  symbolEntry('circledast', '\u229B', 'bin'), // U+229B
  symbolEntry('circledcirc', '\u229A', 'bin'), // U+229A
  symbolEntry('circleddash', '\u229D', 'bin'), // U+229D
  symbolEntry('boxdot', '\u22A1', 'bin'), // U+22A1
  symbolEntry('boxminus', '\u229F', 'bin'), // U+229F
  symbolEntry('boxplus', '\u229E', 'bin'), // U+229E
  symbolEntry('boxtimes', '\u22A0', 'bin'), // U+22A0
  symbolEntry('divideontimes', '\u22C7', 'bin'), // U+22C7
  symbolEntry('ltimes', '\u22C9', 'bin'), // U+22C9
  symbolEntry('rtimes', '\u22CA', 'bin'), // U+22CA
  symbolEntry('leftthreetimes', '\u22CB', 'bin'), // U+22CB
  symbolEntry('rightthreetimes', '\u22CC', 'bin'), // U+22CC
  symbolEntry('amalg', '\u2A3F', 'bin'), // U+2A3F
  symbolEntry('Cap', '\u22D2', 'bin'), // U+22D2
  symbolEntry('doublecap', '\u22D2', 'bin'), // U+22D2
  symbolEntry('Cup', '\u22D3', 'bin'), // U+22D3
  symbolEntry('doublecup', '\u22D3', 'bin'), // U+22D3
  symbolEntry('sqcap', '\u2293', 'bin'), // U+2293
  symbolEntry('sqcup', '\u2294', 'bin'), // U+2294
  symbolEntry('uplus', '\u228E', 'bin'), // U+228E
  symbolEntry('setminus', '\u2216', 'bin'), // U+2216
  symbolEntry('smallsetminus', '\u2216', 'bin'), // U+2216
  symbolEntry('barwedge', '\u22BC', 'bin'), // U+22BC
  symbolEntry('doublebarwedge', '\u2A5E', 'bin'), // U+2A5E
  symbolEntry('veebar', '\u22BB', 'bin'), // U+22BB
  symbolEntry('curlywedge', '\u22CF', 'bin'), // U+22CF
  symbolEntry('curlyvee', '\u22CE', 'bin'), // U+22CE
  symbolEntry('lhd', '\u22B2', 'bin'), // U+22B2
  symbolEntry('rhd', '\u22B3', 'bin'), // U+22B3
  symbolEntry('unlhd', '\u22B4', 'bin'), // U+22B4
  symbolEntry('unrhd', '\u22B5', 'bin'), // U+22B5
  symbolEntry('lessdot', '\u22D6', 'bin'), // U+22D6
  symbolEntry('gtrdot', '\u22D7', 'bin'), // U+22D7
  symbolEntry('intercal', '\u22BA', 'bin'), // U+22BA
  symbolEntry('wr', '\u2240', 'bin'), // U+2240
  symbolEntry('And', '\u0026', 'bin'), // U+0026
  // T7-B9: logic, mathematical letters, and geometry.
  symbolEntry('land', '\u2227', 'bin'), // U+2227
  symbolEntry('lor', '\u2228', 'bin'), // U+2228
  symbolEntry('bigtriangledown', '\u25BD', 'bin'), // U+25BD
  symbolEntry('bigtriangleup', '\u25B3', 'bin'), // U+25B3
  symbolEntry('dagger', '\u2020', 'bin'), // U+2020
  symbolEntry('ddagger', '\u2021', 'bin'), // U+2021
  symbolEntry('diamond', '\u22C4', 'bin'), // U+22C4
  symbolEntry('star', '\u22C6', 'bin'), // U+22C6
  symbolEntry('triangleleft', '\u25C3', 'bin'), // U+25C3
  symbolEntry('triangleright', '\u25B9', 'bin'), // U+25B9
]);

export const relationSymbols: readonly FormulaSymbolEntry[] = Object.freeze([
  symbolEntry('lt', '\u003C', 'rel'), // U+003C LESS-THAN SIGN
  symbolEntry('gt', '\u003E', 'rel'), // U+003E GREATER-THAN SIGN
  symbolEntry('leq', '≤', 'rel'),
  symbolEntry('geq', '≥', 'rel'),
  symbolEntry('neq', '≠', 'rel'),
  symbolEntry('approx', '≈', 'rel'),
  symbolEntry('equiv', '≡', 'rel'),
  symbolEntry('ll', '≪', 'rel'),
  symbolEntry('gg', '≫', 'rel'),
  // S5-A 集合关系与关系补全（KaTeX 支持表 Relations + Logic and Set Theory，类 rel）：
  symbolEntry('in', '∈', 'rel'),
  symbolEntry('ni', '∋', 'rel'),
  symbolEntry('subset', '⊂', 'rel'),
  symbolEntry('subseteq', '⊆', 'rel'),
  symbolEntry('sim', '∼', 'rel'),
  symbolEntry('cong', '≅', 'rel'),
  symbolEntry('propto', '∝', 'rel'),
  symbolEntry('perp', '⊥', 'rel'),
  symbolEntry('parallel', '∥', 'rel'),
  // 5-I16（T5-B2）`\set` 首个分隔竖线的展开目标：关系符、不可伸缩（KaTeX `\mid` 同口径）。
  // 区分三者，勿混同：源码字符仍是 `|`（U+007C）；展开后的渲染字形为 ∣（U+2223，与 `\mid` 同形）；
  // 定界符 `\vert`（`delimiters.ts`）同为 U+2223 但属可伸缩 ord，语义与伸缩性都不同。
  symbolEntry('mid', '∣', 'rel'), // U+2223
  symbolEntry('prec', '≺', 'rel'),
  symbolEntry('succ', '≻', 'rel'),
  // 5-I14（P14）冒号关系族（mathrel 语义；MathML 支为 \char 序列，macros.ts:670-718）：
  symbolEntry('ratio', '\u003A', 'rel'), // U+003A
  symbolEntry('vcentcolon', '\u003A', 'rel'), // U+003A
  symbolEntry('approxcolon', '\u2248\u003A', 'rel'), // U+2248 U+003A
  symbolEntry('approxcoloncolon', '\u2248\u003A\u003A', 'rel'), // U+2248 U+003A U+003A
  symbolEntry('simcolon', '\u223C\u003A', 'rel'), // U+223C U+003A
  symbolEntry('simcoloncolon', '\u223C\u003A\u003A', 'rel'), // U+223C U+003A U+003A
  symbolEntry('dblcolon', '∷', 'rel'), // U+2237
  symbolEntry('coloneqq', '≔', 'rel'), // ≔
  symbolEntry('coloneq', ':−', 'rel'), // U+003A U+2212
  symbolEntry('eqqcolon', '≕', 'rel'), // ≕
  symbolEntry('eqcolon', '∹', 'rel'), // ∹
  symbolEntry('colonapprox', ':≈', 'rel'), // U+003A U+2248
  symbolEntry('colonsim', ':∼', 'rel'), // U+003A U+223C
  symbolEntry('Coloneqq', '∷=', 'rel'), // U+2237 + '='
  symbolEntry('Coloneq', '∷−', 'rel'), // U+2237 U+2212
  symbolEntry('Eqqcolon', '=∷', 'rel'), // '=' + U+2237
  symbolEntry('Eqcolon', '−∷', 'rel'), // U+2212 U+2237
  symbolEntry('Colonapprox', '∷≈', 'rel'), // U+2237 U+2248
  symbolEntry('Colonsim', '∷∼', 'rel'), // U+2237 U+223C
  // 5-I14（P14）否定/变体关系（MathML 支为单码点，macros.ts:759-787）：
  symbolEntry('notni', '∌', 'rel'), // U+220C
  symbolEntry('gvertneqq', '≩', 'rel'), // U+2269
  symbolEntry('lvertneqq', '≨', 'rel'), // U+2268
  symbolEntry('ngeqq', '≱', 'rel'), // U+2271
  symbolEntry('ngeqslant', '≱', 'rel'), // U+2271（与 \ngeqq 同字形）
  symbolEntry('nleqq', '≰', 'rel'), // U+2270
  symbolEntry('nleqslant', '≰', 'rel'), // U+2270（与 \nleqq 同字形）
  symbolEntry('nshortmid', '∤', 'rel'), // U+2224
  symbolEntry('nshortparallel', '∦', 'rel'), // U+2226
  symbolEntry('nsubseteqq', '⊈', 'rel'), // U+2288
  symbolEntry('nsupseteqq', '⊉', 'rel'), // U+2289
  symbolEntry('varsubsetneq', '⊊', 'rel'), // U+228A
  symbolEntry('varsubsetneqq', '⫋', 'rel'), // ⫋
  symbolEntry('varsupsetneq', '⊋', 'rel'), // U+228B
  symbolEntry('varsupsetneqq', '⫌', 'rel'), // ⫌
  // 5-I14（P14）\not：KaTeX MathML 支 U+0338 组合长斜线（macros.ts:288）。
  // 按 L3 登记为独立组合符，不实现「叠加后一符号」；\not= 的叠加视觉不复刻。
  symbolEntry('not', '̸', 'rel'),
  symbolEntry('notin', '∉', 'rel'), // U+2209
  // T7-B5: KaTeX v0.19.1 negated relation symbols.
  symbolEntry('nless', '\u226E', 'rel'), // U+226E
  symbolEntry('ngtr', '\u226F', 'rel'), // U+226F
  symbolEntry('nleq', '\u2270', 'rel'), // U+2270
  symbolEntry('ngeq', '\u2271', 'rel'), // U+2271
  symbolEntry('lneq', '\u2A87', 'rel'), // U+2A87
  symbolEntry('gneq', '\u2A88', 'rel'), // U+2A88
  symbolEntry('lneqq', '\u2268', 'rel'), // U+2268
  symbolEntry('gneqq', '\u2269', 'rel'), // U+2269
  symbolEntry('lnsim', '\u22E6', 'rel'), // U+22E6
  symbolEntry('gnsim', '\u22E7', 'rel'), // U+22E7
  symbolEntry('lnapprox', '\u2A89', 'rel'), // U+2A89
  symbolEntry('gnapprox', '\u2A8A', 'rel'), // U+2A8A
  symbolEntry('nprec', '\u2280', 'rel'), // U+2280
  symbolEntry('nsucc', '\u2281', 'rel'), // U+2281
  symbolEntry('npreceq', '\u22E0', 'rel'), // U+22E0
  symbolEntry('nsucceq', '\u22E1', 'rel'), // U+22E1
  symbolEntry('precneqq', '\u2AB5', 'rel'), // U+2AB5
  symbolEntry('succneqq', '\u2AB6', 'rel'), // U+2AB6
  symbolEntry('precnsim', '\u22E8', 'rel'), // U+22E8
  symbolEntry('succnsim', '\u22E9', 'rel'), // U+22E9
  symbolEntry('precnapprox', '\u2AB9', 'rel'), // U+2AB9
  symbolEntry('succnapprox', '\u2ABA', 'rel'), // U+2ABA
  symbolEntry('nsubseteq', '\u2288', 'rel'), // U+2288
  symbolEntry('nsupseteq', '\u2289', 'rel'), // U+2289
  symbolEntry('subsetneq', '\u228A', 'rel'), // U+228A
  symbolEntry('supsetneq', '\u228B', 'rel'), // U+228B
  symbolEntry('subsetneqq', '\u2ACB', 'rel'), // U+2ACB
  symbolEntry('supsetneqq', '\u2ACC', 'rel'), // U+2ACC
  symbolEntry('nsim', '\u2241', 'rel'), // U+2241
  symbolEntry('ncong', '\u2246', 'rel'), // U+2246
  symbolEntry('nmid', '\u2224', 'rel'), // U+2224
  symbolEntry('nparallel', '\u2226', 'rel'), // U+2226
  symbolEntry('ntriangleleft', '\u22EA', 'rel'), // U+22EA
  symbolEntry('ntriangleright', '\u22EB', 'rel'), // U+22EB
  symbolEntry('ntrianglelefteq', '\u22EC', 'rel'), // U+22EC
  symbolEntry('ntrianglerighteq', '\u22ED', 'rel'), // U+22ED
  symbolEntry('nvdash', '\u22AC', 'rel'), // U+22AC
  symbolEntry('nvDash', '\u22AD', 'rel'), // U+22AD
  symbolEntry('nVdash', '\u22AE', 'rel'), // U+22AE
  symbolEntry('nVDash', '\u22AF', 'rel'), // U+22AF
  // T7-B7: KaTeX v0.19.1 order and comparison relations.
  symbolEntry('le', '\u2264', 'rel'), // U+2264
  symbolEntry('ge', '\u2265', 'rel'), // U+2265
  symbolEntry('leqq', '\u2266', 'rel'), // U+2266
  symbolEntry('geqq', '\u2267', 'rel'), // U+2267
  symbolEntry('leqslant', '\u2A7D', 'rel'), // U+2A7D
  symbolEntry('geqslant', '\u2A7E', 'rel'), // U+2A7E
  symbolEntry('eqslantless', '\u2A95', 'rel'), // U+2A95
  symbolEntry('eqslantgtr', '\u2A96', 'rel'), // U+2A96
  symbolEntry('lessapprox', '\u2A85', 'rel'), // U+2A85
  symbolEntry('gtrapprox', '\u2A86', 'rel'), // U+2A86
  symbolEntry('lesssim', '\u2272', 'rel'), // U+2272
  symbolEntry('gtrsim', '\u2273', 'rel'), // U+2273
  symbolEntry('lessgtr', '\u2276', 'rel'), // U+2276
  symbolEntry('gtrless', '\u2277', 'rel'), // U+2277
  symbolEntry('lesseqgtr', '\u22DA', 'rel'), // U+22DA
  symbolEntry('gtreqless', '\u22DB', 'rel'), // U+22DB
  symbolEntry('lesseqqgtr', '\u2A8B', 'rel'), // U+2A8B
  symbolEntry('gtreqqless', '\u2A8C', 'rel'), // U+2A8C
  symbolEntry('lll', '\u22D8', 'rel'), // U+22D8
  symbolEntry('llless', '\u22D8', 'rel'), // U+22D8
  symbolEntry('ggg', '\u22D9', 'rel'), // U+22D9
  symbolEntry('gggtr', '\u22D9', 'rel'), // U+22D9
  symbolEntry('preceq', '\u2AAF', 'rel'), // U+2AAF
  symbolEntry('succeq', '\u2AB0', 'rel'), // U+2AB0
  symbolEntry('preccurlyeq', '\u227C', 'rel'), // U+227C
  symbolEntry('succcurlyeq', '\u227D', 'rel'), // U+227D
  symbolEntry('curlyeqprec', '\u22DE', 'rel'), // U+22DE
  symbolEntry('curlyeqsucc', '\u22DF', 'rel'), // U+22DF
  symbolEntry('precsim', '\u227E', 'rel'), // U+227E
  symbolEntry('succsim', '\u227F', 'rel'), // U+227F
  symbolEntry('precapprox', '\u2AB7', 'rel'), // U+2AB7
  symbolEntry('succapprox', '\u2AB8', 'rel'), // U+2AB8
  symbolEntry('approxeq', '\u224A', 'rel'), // U+224A
  symbolEntry('asymp', '\u224D', 'rel'), // U+224D
  symbolEntry('backsim', '\u223D', 'rel'), // U+223D
  symbolEntry('backsimeq', '\u22CD', 'rel'), // U+22CD
  symbolEntry('Bumpeq', '\u224E', 'rel'), // U+224E
  symbolEntry('bumpeq', '\u224F', 'rel'), // U+224F
  symbolEntry('circeq', '\u2257', 'rel'), // U+2257
  symbolEntry('doteq', '\u2250', 'rel'), // U+2250
  symbolEntry('Doteq', '\u2251', 'rel'), // U+2251
  symbolEntry('doteqdot', '\u2251', 'rel'), // U+2251
  symbolEntry('eqcirc', '\u2256', 'rel'), // U+2256
  // T7-B8: collection, geometry, and logic relations.
  symbolEntry('eqsim', '\u2242', 'rel'), // U+2242
  symbolEntry('fallingdotseq', '\u2252', 'rel'), // U+2252
  symbolEntry('risingdotseq', '\u2253', 'rel'), // U+2253
  symbolEntry('simeq', '\u2243', 'rel'), // U+2243
  symbolEntry('thickapprox', '\u2248', 'rel'), // U+2248
  symbolEntry('thicksim', '\u223C', 'rel'), // U+223C
  symbolEntry('triangleq', '\u225C', 'rel'), // U+225C
  symbolEntry('backepsilon', '\u220D', 'rel'), // U+220D
  symbolEntry('owns', '\u220B', 'rel'), // U+220B
  symbolEntry('sqsubset', '\u228F', 'rel'), // U+228F
  symbolEntry('sqsubseteq', '\u2291', 'rel'), // U+2291
  symbolEntry('sqsupset', '\u2290', 'rel'), // U+2290
  symbolEntry('sqsupseteq', '\u2292', 'rel'), // U+2292
  symbolEntry('Subset', '\u22D0', 'rel'), // U+22D0
  symbolEntry('Supset', '\u22D1', 'rel'), // U+22D1
  symbolEntry('subseteqq', '\u2AC5', 'rel'), // U+2AC5
  symbolEntry('supseteq', '\u2287', 'rel'), // U+2287
  symbolEntry('supseteqq', '\u2AC6', 'rel'), // U+2AC6
  symbolEntry('frown', '\u2322', 'rel'), // U+2322
  symbolEntry('smallfrown', '\u2322', 'rel'), // U+2322
  symbolEntry('smile', '\u2323', 'rel'), // U+2323
  symbolEntry('smallsmile', '\u2323', 'rel'), // U+2323
  symbolEntry('bowtie', '\u22C8', 'rel'), // U+22C8
  symbolEntry('Join', '\u22C8', 'rel'), // U+22C8
  symbolEntry('between', '\u226C', 'rel'), // U+226C
  symbolEntry('pitchfork', '\u22D4', 'rel'), // U+22D4
  symbolEntry('varpropto', '\u221D', 'rel'), // U+221D
  symbolEntry('vartriangle', '\u25B3', 'rel'), // U+25B3
  symbolEntry('vartriangleleft', '\u22B2', 'rel'), // U+22B2
  symbolEntry('vartriangleright', '\u22B3', 'rel'), // U+22B3
  symbolEntry('trianglelefteq', '\u22B4', 'rel'), // U+22B4
  symbolEntry('trianglerighteq', '\u22B5', 'rel'), // U+22B5
  symbolEntry('dashv', '\u22A3', 'rel'), // U+22A3
  symbolEntry('vdash', '\u22A2', 'rel'), // U+22A2
  symbolEntry('vDash', '\u22A8', 'rel'), // U+22A8
  symbolEntry('Vdash', '\u22A9', 'rel'), // U+22A9
  symbolEntry('Vvdash', '\u22AA', 'rel'), // U+22AA
  symbolEntry('models', '\u22A8', 'rel'), // U+22A8
  symbolEntry('shortmid', '\u2223', 'rel'), // U+2223
  symbolEntry('shortparallel', '\u2225', 'rel'), // U+2225
  symbolEntry('origof', '\u22B6', 'rel'), // U+22B6
  symbolEntry('imageof', '\u22B7', 'rel'), // U+22B7
  symbolEntry('multimap', '\u22B8', 'rel'), // U+22B8
  // T7-B9: logic, mathematical letters, and geometry.
  symbolEntry('because', '\u2235', 'rel'), // U+2235
  symbolEntry('therefore', '\u2234', 'rel'), // U+2234
  symbolEntry('supset', '\u2283', 'rel'), // U+2283
  symbolEntry('blacktriangleleft', '\u25C0', 'rel'), // U+25C0
  symbolEntry('blacktriangleright', '\u25B6', 'rel'), // U+25B6
]);

export const arrowSymbols: readonly FormulaSymbolEntry[] = Object.freeze([
  symbolEntry('to', '→', 'rel'),
  symbolEntry('rightarrow', '→', 'rel'),
  symbolEntry('leftarrow', '←', 'rel'),
  symbolEntry('Rightarrow', '⇒', 'rel'),
  symbolEntry('Leftarrow', '⇐', 'rel'),
  symbolEntry('leftrightarrow', '↔', 'rel'),
  symbolEntry('Leftrightarrow', '⇔', 'rel'),
  // S5-A 箭头补全（KaTeX 支持表 Arrows，类 rel；\uparrow/\downarrow 页面双列于
  // Delimiters，按 TeX class 3 与本表箭头约定取 rel，pro0813 复核点）：
  symbolEntry('mapsto', '↦', 'rel'),
  // 5-I14（P14）：\mapsfrom —— MathML 支 U+21A4（macros.ts:815；814 为 U+21A4 的别名宏）。
  symbolEntry('mapsfrom', '↤', 'rel'),
  symbolEntry('uparrow', '↑', 'rel'),
  symbolEntry('downarrow', '↓', 'rel'),
  symbolEntry('longrightarrow', '⟶', 'rel'),
  symbolEntry('longleftarrow', '⟵', 'rel'),
  symbolEntry('longleftrightarrow', '⟷', 'rel'),
  symbolEntry('Longleftarrow', '⟸', 'rel'),
  symbolEntry('Longrightarrow', '⟹', 'rel'),
  symbolEntry('Longleftrightarrow', '⟺', 'rel'),
  // T7-B2: KaTeX v0.19.1 AMS relation arrows.
  symbolEntry('twoheadleftarrow', '\u219E', 'rel'), // U+219E
  symbolEntry('twoheadrightarrow', '\u21A0', 'rel'), // U+21A0
  symbolEntry('leftarrowtail', '\u21A2', 'rel'), // U+21A2
  symbolEntry('rightarrowtail', '\u21A3', 'rel'), // U+21A3
  symbolEntry('hookrightarrow', '↪', 'rel'),
  symbolEntry('hookleftarrow', '↩', 'rel'),
  // T7-B1: KaTeX v0.19.1 curved and circular relation arrows.
  symbolEntry('curvearrowleft', '\u21B6', 'rel'), // U+21B6
  symbolEntry('curvearrowright', '\u21B7', 'rel'), // U+21B7
  symbolEntry('circlearrowleft', '\u21BA', 'rel'), // U+21BA
  symbolEntry('circlearrowright', '\u21BB', 'rel'), // U+21BB
  // T7-B3: KaTeX v0.19.1 harpoon and diagonal relation arrows.
  symbolEntry('leftharpoondown', '\u21BD', 'rel'),
  symbolEntry('leftharpoonup', '\u21BC', 'rel'),
  symbolEntry('rightharpoondown', '\u21C1', 'rel'),
  symbolEntry('rightharpoonup', '\u21C0', 'rel'),
  symbolEntry('upharpoonleft', '\u21BF', 'rel'),
  symbolEntry('upharpoonright', '\u21BE', 'rel'),
  symbolEntry('downharpoonleft', '\u21C3', 'rel'),
  symbolEntry('downharpoonright', '\u21C2', 'rel'),
  symbolEntry('leftrightharpoons', '\u21CB', 'rel'),
  symbolEntry('rightleftharpoons', '\u21CC', 'rel'),
  symbolEntry('nearrow', '\u2197', 'rel'),
  symbolEntry('nwarrow', '\u2196', 'rel'),
  symbolEntry('searrow', '\u2198', 'rel'),
  symbolEntry('swarrow', '\u2199', 'rel'),
  // T7-B4: KaTeX v0.19.1 single-code-point relation arrows.
  symbolEntry('nleftarrow', '\u219A', 'rel'), // U+219A
  symbolEntry('nrightarrow', '\u219B', 'rel'), // U+219B
  symbolEntry('nLeftarrow', '\u21CD', 'rel'), // U+21CD
  symbolEntry('nRightarrow', '\u21CF', 'rel'), // U+21CF
  symbolEntry('nleftrightarrow', '\u21AE', 'rel'), // U+21AE
  symbolEntry('nLeftrightarrow', '\u21CE', 'rel'), // U+21CE
  symbolEntry('leftleftarrows', '\u21C7', 'rel'), // U+21C7
  symbolEntry('rightrightarrows', '\u21C9', 'rel'), // U+21C9
  symbolEntry('upuparrows', '\u21C8', 'rel'), // U+21C8
  symbolEntry('downdownarrows', '\u21CA', 'rel'), // U+21CA
  symbolEntry('leftrightarrows', '\u21C6', 'rel'), // U+21C6
  symbolEntry('rightleftarrows', '\u21C4', 'rel'), // U+21C4
  symbolEntry('dashleftarrow', '\u21E0', 'rel'), // U+21E0
  symbolEntry('dashrightarrow', '\u21E2', 'rel'), // U+21E2
  symbolEntry('Lleftarrow', '\u21DA', 'rel'), // U+21DA
  symbolEntry('Rrightarrow', '\u21DB', 'rel'), // U+21DB
  symbolEntry('looparrowleft', '\u21AB', 'rel'), // U+21AB
  symbolEntry('looparrowright', '\u21AC', 'rel'), // U+21AC
  symbolEntry('Lsh', '\u21B0', 'rel'), // U+21B0
  symbolEntry('Rsh', '\u21B1', 'rel'), // U+21B1
  symbolEntry('leftrightsquigarrow', '\u21AD', 'rel'), // U+21AD
  symbolEntry('rightsquigarrow', '\u21DD', 'rel'), // U+21DD
  symbolEntry('leadsto', '\u21DD', 'rel'), // U+21DD
  symbolEntry('restriction', '\u21BE', 'rel'), // U+21BE
  symbolEntry('longmapsto', '\u27FC', 'rel'), // U+27FC
  // T7-B9: logic, mathematical letters, and geometry.
  symbolEntry('gets', '\u2190', 'rel'), // U+2190
]);

export const miscSymbols: readonly FormulaSymbolEntry[] = Object.freeze([
  symbolEntry('#', '\u0023', 'ord'), // U+0023 NUMBER SIGN
  symbolEntry('$', '\u0024', 'ord'), // U+0024 DOLLAR SIGN
  symbolEntry('%', '\u0025', 'ord'), // U+0025 PERCENT SIGN
  symbolEntry('&', '\u0026', 'ord'), // U+0026 AMPERSAND
  symbolEntry('_', '\u005F', 'ord'), // U+005F LOW LINE
  symbolEntry('cdotp', '\u22C5', 'punct'), // U+22C5 DOT OPERATOR
  symbolEntry('ldotp', '\u002E', 'punct'), // U+002E FULL STOP
  symbolEntry('colon', '\u003A', 'punct'), // U+003A
  symbolEntry('dots', '\u2026', 'ord'), // U+2026 by default, U+22EF before certain atoms
  symbolEntry('dotsc', '\u2026', 'ord'), // U+2026
  symbolEntry('dotso', '\u2026', 'ord'), // U+2026
  symbolEntry('vdots', '\u22EE', 'ord'), // U+22EE
  symbolEntry('lq', '\u2018', 'ord'), // U+2018
  symbolEntry('copyright', '\u00A9', 'ord'), // U+00A9 COPYRIGHT SIGN
  symbolEntry('infty', '∞', 'ord'),
  symbolEntry('partial', '∂', 'ord'),
  symbolEntry('cdots', '⋯', 'ord'),
  symbolEntry('ldots', '…', 'ord'),
  // S5-A 空集/逻辑量词/misc（KaTeX 支持表 Logic and Set Theory + Other Letters，类 ord）：
  symbolEntry('varnothing', '∅', 'ord'),
  symbolEntry('emptyset', '∅', 'ord'),
  symbolEntry('forall', '∀', 'ord'),
  symbolEntry('exists', '∃', 'ord'),
  symbolEntry('neg', '¬', 'ord'),
  symbolEntry('nabla', '∇', 'ord'),
  symbolEntry('hbar', 'ℏ', 'ord'),
  symbolEntry('ell', 'ℓ', 'ord'),
  symbolEntry('aleph', 'ℵ', 'ord'),
  symbolEntry('Re', 'ℜ', 'ord'),
  symbolEntry('Im', 'ℑ', 'ord'),
  // 5-I14（P14）：无点字母（MathML 支 U+0131/U+0237，macros.ts:788-789），类 ord。
  symbolEntry('imath', 'ı', 'ord'), // ı
  symbolEntry('jmath', 'ȷ', 'ord'), // ȷ
  // 5-I14（P14）：\textregistered —— MathML 支 `\char`®`（U+00AE，macros.ts:253），类 ord。
  symbolEntry('textregistered', '®', 'ord'),
  // 5-I14（P14）：徽标按文本符号登记（KaTeX MathML 支原样文字，macros.ts:624/644/649），
  // 不复刻 \kern/\raisebox 字距（L1）。
  symbolEntry('TeX', 'TeX', 'ord'),
  symbolEntry('LaTeX', 'LaTeX', 'ord'),
  symbolEntry('KaTeX', 'KaTeX', 'ord'),
  // T7-B9: logic, mathematical letters, and geometry.
  symbolEntry('complement', '\u2201', 'ord'), // U+2201
  symbolEntry('lnot', '\u00AC', 'ord'), // U+00AC
  symbolEntry('nexists', '\u2204', 'ord'), // U+2204
  symbolEntry('varkappa', '\u03F0', 'ord'), // U+03F0
  symbolEntry('digamma', '\u03DD', 'ord'), // U+03DD
  symbolEntry('beth', '\u2136', 'ord'), // U+2136
  symbolEntry('daleth', '\u2138', 'ord'), // U+2138
  symbolEntry('gimel', '\u2137', 'ord'), // U+2137
  symbolEntry('eth', '\u00F0', 'ord'), // U+00F0
  symbolEntry('Finv', '\u2132', 'ord'), // U+2132
  symbolEntry('Game', '\u2141', 'ord'), // U+2141
  symbolEntry('hslash', '\u210F', 'ord'), // U+210F
  symbolEntry('wp', '\u2118', 'ord'), // U+2118
  symbolEntry('angle', '\u2220', 'ord'), // U+2220
  symbolEntry('measuredangle', '\u2221', 'ord'), // U+2221
  symbolEntry('sphericalangle', '\u2222', 'ord'), // U+2222
  symbolEntry('Box', '\u25A1', 'ord'), // U+25A1
  symbolEntry('square', '\u25A1', 'ord'), // U+25A1
  symbolEntry('blacksquare', '\u25A0', 'ord'), // U+25A0
  symbolEntry('Diamond', '\u25CA', 'ord'), // U+25CA
  symbolEntry('lozenge', '\u25CA', 'ord'), // U+25CA
  symbolEntry('blacklozenge', '\u29EB', 'ord'), // U+29EB
  symbolEntry('triangle', '\u25B3', 'ord'), // U+25B3
  symbolEntry('triangledown', '\u25BD', 'ord'), // U+25BD
  symbolEntry('blacktriangle', '\u25B2', 'ord'), // U+25B2
  symbolEntry('blacktriangledown', '\u25BC', 'ord'), // U+25BC
  symbolEntry('bigstar', '\u2605', 'ord'), // U+2605
  // T7-B10: ordinary miscellaneous symbols and ellipses.
  symbolEntry('backprime', '\u2035', 'ord'), // U+2035
  symbolEntry('bot', '\u22A5', 'ord'), // U+22A5
  symbolEntry('checkmark', '\u2713', 'ord'), // U+2713
  symbolEntry('circledR', '\u00AE', 'ord'), // U+00AE
  symbolEntry('circledS', '\u24C8', 'ord'), // U+24C8
  symbolEntry('clubsuit', '\u2663', 'ord'), // U+2663
  symbolEntry('dag', '\u2020', 'ord'), // U+2020
  symbolEntry('ddag', '\u2021', 'ord'), // U+2021
  symbolEntry('ddots', '\u22F1', 'ord'), // U+22F1
  symbolEntry('degree', '\u00B0', 'ord'), // U+00B0
  symbolEntry('diagdown', '\u2572', 'ord'), // U+2572
  symbolEntry('diagup', '\u2571', 'ord'), // U+2571
  symbolEntry('diamondsuit', '\u2662', 'ord'), // U+2662
  symbolEntry('flat', '\u266D', 'ord'), // U+266D
  symbolEntry('heartsuit', '\u2661', 'ord'), // U+2661
  symbolEntry('maltese', '\u2720', 'ord'), // U+2720
  symbolEntry('mathellipsis', '\u2026', 'ord'), // U+2026
  symbolEntry('mathsterling', '\u00A3', 'ord'), // U+00A3
  symbolEntry('mho', '\u2127', 'ord'), // U+2127
  symbolEntry('natural', '\u266E', 'ord'), // U+266E
  symbolEntry('P', '\u00B6', 'ord'), // U+00B6
  symbolEntry('pounds', '\u00A3', 'ord'), // U+00A3
  symbolEntry('prime', '\u2032', 'ord'), // U+2032
  symbolEntry('S', '\u00A7', 'ord'), // U+00A7
  symbolEntry('sharp', '\u266F', 'ord'), // U+266F
  symbolEntry('spadesuit', '\u2660', 'ord'), // U+2660
  symbolEntry('surd', '\u221A', 'ord'), // U+221A
  symbolEntry('top', '\u22A4', 'ord'), // U+22A4
  symbolEntry('yen', '\u00A5', 'ord'), // U+00A5
]);

export const SYMBOLS: readonly FormulaSymbolEntry[] = Object.freeze([
  ...greekLowercaseSymbols,
  ...greekUppercaseSymbols,
  ...binarySymbols,
  ...relationSymbols,
  ...arrowSymbols,
  ...miscSymbols,
]);

export const FUNCTION_ATOMS: readonly FormulaFunctionAtom[] = Object.freeze([
  functionEntry('sin'),
  functionEntry('cos'),
  functionEntry('tan'),
  functionEntry('log'),
  functionEntry('ln'),
  functionEntry('exp'),
  functionEntry('max'),
  functionEntry('min'),
  functionEntry('arccos'),
  functionEntry('arcctg'),
  functionEntry('arcsin'),
  functionEntry('arctan'),
  functionEntry('arctg'),
  functionEntry('arg'),
  functionEntry('ch'),
  functionEntry('cosec'),
  functionEntry('cosh'),
  functionEntry('cot'),
  functionEntry('cotg'),
  functionEntry('coth'),
  functionEntry('csc'),
  functionEntry('ctg'),
  functionEntry('cth'),
  functionEntry('deg'),
  functionEntry('dim'),
  functionEntry('hom'),
  functionEntry('ker'),
  functionEntry('lg'),
  functionEntry('sec'),
  functionEntry('sh'),
  functionEntry('sinh'),
  functionEntry('tanh'),
  functionEntry('tg'),
  functionEntry('th'),
]);

/**
 * 大运算符表（5-I14 M4/M5 扩展）：命令 → 字形 + 限位模式 + 字形缩放 + 可选本体装饰。
 * 解析、布局与命令插入统一查本表（parse.ts 不再硬编码 int/sum/prod/lim 分支）。
 */
const BIG_OPERATOR_ENTRIES = [
  operatorEntry('int', '∫', 'sub-sup', 1),
  operatorEntry('sum', '∑', 'under-over', 1.4),
  operatorEntry('prod', '∏', 'under-over', 1.4),
  operatorEntry('lim', 'lim', 'under', 1),
  // 5-I14（P14）：KaTeX \operatorname* / \limits 语义 → 一律 under-over（L5/L6）。
  operatorEntry('argmax', 'arg max', 'under-over', 1),
  operatorEntry('argmin', 'arg min', 'under-over', 1),
  operatorEntry('injlim', 'inj lim', 'under-over', 1),
  operatorEntry('liminf', 'lim inf', 'under-over', 1),
  operatorEntry('limsup', 'lim sup', 'under-over', 1),
  operatorEntry('projlim', 'proj lim', 'under-over', 1),
  operatorEntry('plim', 'plim', 'under-over', 1),
  // 5-I14（P14）M5：\var*lim = `lim` + 运算符本体装饰（macros.ts:767-770）；
  // 不用 \overline{\lim} 宏包裹，避免脚本挂到外层注记（L7）。
  operatorEntry('varlimsup', 'lim', 'under-over', 1, 'overline'),
  operatorEntry('varliminf', 'lim', 'under-over', 1, 'underline'),
  operatorEntry('varinjlim', 'lim', 'under-over', 1, 'underrightarrow'),
  operatorEntry('varprojlim', 'lim', 'under-over', 1, 'underleftarrow'),
  operatorEntry('det', 'det', 'under-over', 1),
  operatorEntry('gcd', 'gcd', 'under-over', 1),
  operatorEntry('inf', 'inf', 'under-over', 1),
  operatorEntry('Pr', 'Pr', 'under-over', 1),
  operatorEntry('sup', 'sup', 'under-over', 1),
  operatorEntry('bigcap', '\u22C2', 'under-over', 1.4), // U+22C2
  operatorEntry('bigcup', '\u22C3', 'under-over', 1.4), // U+22C3
  operatorEntry('bigodot', '\u2A00', 'under-over', 1.4), // U+2A00
  operatorEntry('bigoplus', '\u2A01', 'under-over', 1.4), // U+2A01
  operatorEntry('bigotimes', '\u2A02', 'under-over', 1.4), // U+2A02
  operatorEntry('bigsqcup', '\u2A06', 'under-over', 1.4), // U+2A06
  operatorEntry('biguplus', '\u2A04', 'under-over', 1.4), // U+2A04
  operatorEntry('bigvee', '\u22C1', 'under-over', 1.4), // U+22C1
  operatorEntry('bigwedge', '\u22C0', 'under-over', 1.4), // U+22C0
  operatorEntry('coprod', '\u2210', 'under-over', 1.4), // U+2210
  operatorEntry('intop', '\u222B', 'under-over', 1), // U+222B
  operatorEntry('smallint', '\u222B', 'under-over', 0.85), // U+222B
  operatorEntry('iint', '\u222C', 'sub-sup', 1), // U+222C
  operatorEntry('iiint', '\u222D', 'sub-sup', 1), // U+222D
  operatorEntry('oint', '\u222E', 'sub-sup', 1), // U+222E
  operatorEntry('oiint', '\u222F', 'sub-sup', 1), // U+222F
  operatorEntry('oiiint', '\u2230', 'sub-sup', 1), // U+2230
] as const;

/** 运算符命令联合类型：由本表推导（types.ts 的 FormulaOperatorCommand 复用）。 */
export type BigOperatorCommand = (typeof BIG_OPERATOR_ENTRIES)[number]['command'];

/** 单条运算符表项（command 为字面量，含可选 mark）。 */
export type BigOperatorEntry = (typeof BIG_OPERATOR_ENTRIES)[number];

export const BIG_OPERATORS: readonly FormulaBigOperator[] = Object.freeze(BIG_OPERATOR_ENTRIES);

const symbolByCommand = new Map<string, FormulaSymbolEntry>(
  SYMBOLS.map((entry) => [entry.command, entry] as const),
);

const functionByName = new Map<string, FormulaFunctionAtom>(
  FUNCTION_ATOMS.map((entry) => [entry.name, entry] as const),
);

const bigOperatorByCommand = new Map<string, BigOperatorEntry>(
  BIG_OPERATOR_ENTRIES.map((entry) => [entry.command, entry] as const),
);

export function getSymbol(command: string): FormulaSymbolEntry | undefined {
  return symbolByCommand.get(command);
}

export function getFunctionAtom(name: string): FormulaFunctionAtom | undefined {
  return functionByName.get(name);
}

export function getBigOperator(command: string): BigOperatorEntry | undefined {
  return bigOperatorByCommand.get(command);
}
