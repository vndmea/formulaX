/**
 * Phase-3 symbol, function, and big-operator tables (EDITOR-005).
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
  symbolEntry('epsilon', 'ε', 'ord'),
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
  symbolEntry('phi', 'φ', 'ord'),
  symbolEntry('chi', 'χ', 'ord'),
  symbolEntry('psi', 'ψ', 'ord'),
  symbolEntry('omega', 'ω', 'ord'),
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
  symbolEntry('cdot', '·', 'bin'),
  symbolEntry('pm', '±', 'bin'),
  symbolEntry('mp', '∓', 'bin'),
]);

export const relationSymbols: readonly FormulaSymbolEntry[] = Object.freeze([
  symbolEntry('leq', '≤', 'rel'),
  symbolEntry('geq', '≥', 'rel'),
  symbolEntry('neq', '≠', 'rel'),
  symbolEntry('approx', '≈', 'rel'),
  symbolEntry('equiv', '≡', 'rel'),
  symbolEntry('ll', '≪', 'rel'),
  symbolEntry('gg', '≫', 'rel'),
]);

export const arrowSymbols: readonly FormulaSymbolEntry[] = Object.freeze([
  symbolEntry('to', '→', 'rel'),
  symbolEntry('rightarrow', '→', 'rel'),
  symbolEntry('leftarrow', '←', 'rel'),
  symbolEntry('Rightarrow', '⇒', 'rel'),
  symbolEntry('Leftarrow', '⇐', 'rel'),
  symbolEntry('leftrightarrow', '↔', 'rel'),
  symbolEntry('Leftrightarrow', '⇔', 'rel'),
]);

export const miscSymbols: readonly FormulaSymbolEntry[] = Object.freeze([
  symbolEntry('infty', '∞', 'ord'),
  symbolEntry('partial', '∂', 'ord'),
  symbolEntry('cdots', '⋯', 'ord'),
  symbolEntry('ldots', '…', 'ord'),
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
