import { readCharCode } from './char-code';
import type { SymbolScanResult } from './char-code';
import { readHorizontalSpacing } from './horizontal-spacing';
import { createCommandSymbol, createSymbol } from './nodes';
import type { FormulaNode, FormulaSpacingNode, FormulaSymbolNode, TextFontCommand } from './types';

export type TextFontFamily = 'serif' | 'sans' | 'mono';

/** Omitted font properties inherit from the enclosing text node. */
export interface FormulaTextCommandEntry {
  command: TextFontCommand;
  fontFamily?: TextFontFamily;
  fontStyle?: 'italic' | 'normal';
  fontWeight?: number;
}

const textCommands = [
  { command: 'text' },
  { command: 'textbf', fontWeight: 700 },
  { command: 'textit', fontStyle: 'italic' },
  { command: 'textnormal', fontFamily: 'serif' },
  { command: 'textrm', fontFamily: 'serif' },
  { command: 'textsf', fontFamily: 'sans' },
  { command: 'texttt', fontFamily: 'mono' },
  { command: 'textmd', fontWeight: 400 },
  { command: 'textup', fontStyle: 'normal' },
] as const satisfies readonly FormulaTextCommandEntry[];

export const TEXT_COMMANDS: readonly FormulaTextCommandEntry[] = Object.freeze(
  textCommands.map((entry) => Object.freeze(entry)),
);

const TEXT_COMMAND_MAP: ReadonlyMap<TextFontCommand, FormulaTextCommandEntry> = new Map(
  TEXT_COMMANDS.map((item) => [item.command, item]),
);

/** 按命令名取文本模式注册项；未知命令返回 undefined。 */
export function getText(command: string): FormulaTextCommandEntry | undefined {
  return TEXT_COMMAND_MAP.get(command as TextFontCommand);
}

/** 文本字面集：单个可键入/可解析字符。 */
const TEXT_LITERAL = /^[A-Za-z0-9 ,.;:!?()'"-]$/;

/** 是否为文本字面集内的合法字符（含空格）。 */
export function isTextCharacter(value: string): boolean {
  return TEXT_LITERAL.test(value);
}

/** Text font commands accept these as control symbols in LaTeX and as literals in the editor. */
export function isEscapedTextCharacter(value: string): boolean {
  return /^[#$%&_]$/.test(value);
}

const TEXT_WORDS: ReadonlyMap<string, string> = new Map([
  ['AE', '\u00C6'], // U+00C6 LATIN CAPITAL LETTER AE
  ['ae', '\u00E6'], // U+00E6 LATIN SMALL LETTER AE
  ['i', '\u0131'], // U+0131 LATIN SMALL LETTER DOTLESS I
  ['j', '\u0237'], // U+0237 LATIN SMALL LETTER DOTLESS J
  ['O', '\u00D8'], // U+00D8 LATIN CAPITAL LETTER O WITH STROKE
  ['o', '\u00F8'], // U+00F8 LATIN SMALL LETTER O WITH STROKE
  ['OE', '\u0152'], // U+0152 LATIN CAPITAL LIGATURE OE
  ['oe', '\u0153'], // U+0153 LATIN SMALL LIGATURE OE
  ['ss', '\u00DF'], // U+00DF LATIN SMALL LETTER SHARP S
  ['AA', '\u00C5'], // U+00C5 LATIN CAPITAL LETTER A WITH RING ABOVE
  ['aa', '\u00E5'], // U+00E5 LATIN SMALL LETTER A WITH RING ABOVE
  ['copyright', '\u00A9'], // U+00A9 COPYRIGHT SIGN
  ['lq', '\u2018'], // U+2018 LEFT SINGLE QUOTATION MARK
  ['rq', '\u2019'], // U+2019 RIGHT SINGLE QUOTATION MARK
  ['dots', '\u2026'], // U+2026 HORIZONTAL ELLIPSIS
  ['dotsc', '\u2026'], // U+2026 HORIZONTAL ELLIPSIS
  ['dotso', '\u2026'], // U+2026 HORIZONTAL ELLIPSIS
  ['vdots', '\u22EE'], // U+22EE VERTICAL ELLIPSIS
  ['space', ' '],
]);
const TEXT_WORD_BY_GLYPH: ReadonlyMap<string, string> = new Map(
  Array.from(TEXT_WORDS, ([command, glyph]) => [glyph, command] as const)
    .filter(([, command]) => command !== 'space' && command !== 'dotsc' && command !== 'dotso'),
);
const TEXT_CONTROL_WORD = /^\\([A-Za-z]+)[ \t\r\n]*/;

export function isTextInputCharacter(value: string): boolean {
  return isTextCharacter(value) || isEscapedTextCharacter(value) || TEXT_WORD_BY_GLYPH.has(value);
}

export function createTextSymbol(value: string): FormulaSymbolNode {
  const command = TEXT_WORD_BY_GLYPH.get(value) ?? (isEscapedTextCharacter(value) ? value : undefined);
  return command === undefined ? createSymbol(value) : createCommandSymbol(value, command);
}

/** Read one text atom at its original offset, preserving explicit spaces as command atoms. */
export function readTextAtom(
  source: string,
  offset: number,
  mode: 'literal' | 'latex' | 'paste',
): SymbolScanResult | { node: FormulaSpacingNode; end: number } | undefined {
  const glyph = source[offset];
  if (isTextCharacter(glyph)) {
    return { node: createSymbol(glyph), end: offset + 1 };
  }
  if (mode === 'literal') return undefined;
  const spacing = readHorizontalSpacing(source, offset, mode);
  if (spacing) return spacing;
  if (glyph === '\\') {
    const escaped = source[offset + 1] ?? '';
    if (isEscapedTextCharacter(escaped)) {
      return { node: createTextSymbol(escaped), end: offset + 2 };
    }
    const match = TEXT_CONTROL_WORD.exec(source.slice(offset));
    if (match?.[1] === 'char') return readCharCode(source, offset + match[0].length);
    const value = match ? TEXT_WORDS.get(match[1]) : undefined;
    if (match && value !== undefined) {
      return { node: createCommandSymbol(value, match[1]), end: offset + match[0].length };
    }
    return undefined;
  }
  if (TEXT_WORD_BY_GLYPH.has(glyph) || (mode === 'paste' && isEscapedTextCharacter(glyph))) {
    return { node: createTextSymbol(glyph), end: offset + 1 };
  }
  return undefined;
}

export function isOrdinaryTextSpace(node: FormulaNode | undefined): boolean {
  return node?.type === 'symbol' && node.command === undefined && node.value === ' ';
}

/** Fold ordinary spaces without trimming or coalescing \space atoms. */
export function foldTextAtoms<T extends FormulaNode>(nodes: readonly T[], keepEdges = false): T[] {
  const result: T[] = [];
  let pendingSpace: T | undefined;
  for (const node of nodes) {
    if (isOrdinaryTextSpace(node)) {
      pendingSpace ??= node;
      continue;
    }
    if (pendingSpace && (keepEdges || result.length > 0)) result.push(pendingSpace);
    pendingSpace = undefined;
    result.push(node);
  }
  if (keepEdges && pendingSpace) result.push(pendingSpace);
  return result;
}

/**
 * 色盒序列化沿用字面文本空白规则：首尾去除，连续空格折成一个。
 */
export function foldTextWhitespace(value: string): string {
  return value.trim().replace(/ +/g, ' ');
}