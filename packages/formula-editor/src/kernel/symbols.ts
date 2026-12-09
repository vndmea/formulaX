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

export type MathClass = 'ord' | 'op' | 'bin' | 'rel' | 'open' | 'close';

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

export interface FormulaBigOperator {
  readonly command: string;
  readonly glyph: string;
  readonly limitsMode: OperatorLimitsMode;
  readonly glyphScale: number;
}

function symbolEntry(command: string, glyph: string, mathClass: MathClass): FormulaSymbolEntry {
  return Object.freeze({ command, glyph, mathClass });
}

function functionEntry(name: string): FormulaFunctionAtom {
  return Object.freeze({ name, text: name, mathClass: 'op' });
}

function operatorEntry(
  command: string,
  glyph: string,
  limitsMode: OperatorLimitsMode,
  glyphScale: number,
): FormulaBigOperator {
  return Object.freeze({ command, glyph, limitsMode, glyphScale });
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
]);

export const relationSymbols: readonly FormulaSymbolEntry[] = Object.freeze([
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
  symbolEntry('prec', '≺', 'rel'),
  symbolEntry('succ', '≻', 'rel'),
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
  symbolEntry('uparrow', '↑', 'rel'),
  symbolEntry('downarrow', '↓', 'rel'),
  symbolEntry('longrightarrow', '⟶', 'rel'),
  symbolEntry('longleftarrow', '⟵', 'rel'),
  symbolEntry('longleftrightarrow', '⟷', 'rel'),
  symbolEntry('Longleftarrow', '⟸', 'rel'),
  symbolEntry('Longrightarrow', '⟹', 'rel'),
  symbolEntry('Longleftrightarrow', '⟺', 'rel'),
  symbolEntry('hookrightarrow', '↪', 'rel'),
  symbolEntry('hookleftarrow', '↩', 'rel'),
]);

export const miscSymbols: readonly FormulaSymbolEntry[] = Object.freeze([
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
]);

export const BIG_OPERATORS: readonly FormulaBigOperator[] = Object.freeze([
  operatorEntry('int', '∫', 'sub-sup', 1),
  operatorEntry('sum', '∑', 'under-over', 1.4),
  operatorEntry('prod', '∏', 'under-over', 1.4),
  operatorEntry('lim', 'lim', 'under', 1),
]);

const symbolByCommand = new Map<string, FormulaSymbolEntry>(
  SYMBOLS.map((entry) => [entry.command, entry] as const),
);

const functionByName = new Map<string, FormulaFunctionAtom>(
  FUNCTION_ATOMS.map((entry) => [entry.name, entry] as const),
);

const bigOperatorByCommand = new Map<string, FormulaBigOperator>(
  BIG_OPERATORS.map((entry) => [entry.command, entry] as const),
);

export function getSymbol(command: string): FormulaSymbolEntry | undefined {
  return symbolByCommand.get(command);
}

export function getFunctionAtom(name: string): FormulaFunctionAtom | undefined {
  return functionByName.get(name);
}

export function getBigOperator(command: string): FormulaBigOperator | undefined {
  return bigOperatorByCommand.get(command);
}
