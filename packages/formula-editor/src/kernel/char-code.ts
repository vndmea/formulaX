import { createCommandSymbol } from './nodes';
import type { FormulaDiagnostic, FormulaSymbolNode } from './types';

export type SymbolScanResult = { node: FormulaSymbolNode; end: number } | { diagnostic: FormulaDiagnostic };

const ASCII_SPACE = /^[ \t\r\n]$/;
const DECIMAL_DIGIT = /^[0-9]$/;
const OCTAL_DIGIT = /^[0-7]$/;
const HEX_DIGIT = /^[0-9A-Fa-f]$/;
const VISIBLE_CATEGORY = /^[\p{Letter}\p{Number}\p{Punctuation}\p{Symbol}]$/u;
const DEFAULT_IGNORABLE = /\p{Default_Ignorable_Code_Point}/u;
const MAX_CODE_POINT = 0x10FFFF;

function skipAsciiSpace(source: string, offset: number): number {
  while (offset < source.length && ASCII_SPACE.test(source[offset])) offset += 1;
  return offset;
}

function invalidCharacter(position: number, message: string): SymbolScanResult {
  return { diagnostic: { type: 'invalid-character', position, message } };
}

/** Read the value after \char. Offsets remain in the caller's original input coordinates. */
export function readCharCode(source: string, offset: number): SymbolScanResult {
  let end = skipAsciiSpace(source, offset);
  const prefix = source[end];
  const base = prefix === "'" ? 8 : prefix === '"' ? 16 : 10;
  const digit = base === 8 ? OCTAL_DIGIT : base === 16 ? HEX_DIGIT : DECIMAL_DIGIT;
  if (base !== 10) end += 1;

  const start = end;
  let codePoint = 0;
  while (digit.test(source[end] ?? '')) {
    // Saturate once out of range, but continue scanning so octal 8/9 takes precedence.
    if (codePoint <= MAX_CODE_POINT) {
      codePoint = codePoint * base + Number.parseInt(source[end], base);
    }
    end += 1;
  }
  if (end === start || (base === 8 && /^[89]$/.test(source[end] ?? ''))) {
    return invalidCharacter(end, 'expected a digit in the specified base after \\char');
  }
  if (codePoint > MAX_CODE_POINT || (codePoint >= 0xD800 && codePoint <= 0xDFFF)) {
    return invalidCharacter(start, '\\char requires a Unicode scalar value');
  }

  const glyph = String.fromCodePoint(codePoint);
  if (glyph === '\u2800' || DEFAULT_IGNORABLE.test(glyph) || !VISIBLE_CATEGORY.test(glyph)) {
    return invalidCharacter(start, '\\char requires a visible letter, number, punctuation mark or symbol');
  }
  return { node: createCommandSymbol(glyph, 'char'), end: skipAsciiSpace(source, end) };
}
