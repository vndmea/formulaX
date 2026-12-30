import { readCharCode } from './char-code';
import { createNodeId } from './ids';
import { readHorizontalSpacing } from './horizontal-spacing';
import { createCommandSymbol, createSymbol } from './nodes';
import type { FormulaDiagnostic, FormulaNode, FormulaSpacingNode, FormulaSymbolNode, TextCommand } from './types';

export type TextFontFamily = 'serif' | 'sans' | 'mono';

/** Omitted font properties inherit from the enclosing text node. */
export interface FormulaTextCommandEntry {
  command: TextCommand;
  textOnly?: true;
  bareArgument?: true;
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

const textArgumentCommands = [
  { command: 'textcircled', textOnly: true, bareArgument: true },
  { command: 'emph', bareArgument: true },
  { command: 'fbox', bareArgument: true },
  { command: 'sout', textOnly: true, bareArgument: true },
] as const satisfies readonly FormulaTextCommandEntry[];

export const TEXT_COMMANDS: readonly FormulaTextCommandEntry[] = Object.freeze(
  textCommands.map((entry) => Object.freeze(entry)),
);

const TEXT_COMMAND_MAP: ReadonlyMap<TextCommand, FormulaTextCommandEntry> = new Map(
  [...TEXT_COMMANDS, ...textArgumentCommands.map((entry) => Object.freeze(entry))].map((item) => [item.command, item]),
);

/** 按命令名取文本模式注册项；未知命令返回 undefined。 */
export function getText(command: string): FormulaTextCommandEntry | undefined {
  return TEXT_COMMAND_MAP.get(command as TextCommand);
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

const TEXT_SYMBOLS: ReadonlyMap<string, string> = new Map([
  ['textasciicircum', '\u005E'], // U+005E CIRCUMFLEX ACCENT
  ['textasciitilde', '\u007E'], // U+007E TILDE
  ['textbackslash', '\u005C'], // U+005C REVERSE SOLIDUS
  ['textbar', '\u007C'], // U+007C VERTICAL LINE
  ['textbardbl', '\u2225'], // U+2225 PARALLEL TO
  ['textbraceleft', '\u007B'], // U+007B LEFT CURLY BRACKET
  ['textbraceright', '\u007D'], // U+007D RIGHT CURLY BRACKET
  ['textdagger', '\u2020'], // U+2020 DAGGER
  ['textdaggerdbl', '\u2021'], // U+2021 DOUBLE DAGGER
  ['textdegree', '\u00B0'], // U+00B0 DEGREE SIGN
  ['textdollar', '\u0024'], // U+0024 DOLLAR SIGN
  ['textellipsis', '\u2026'], // U+2026 HORIZONTAL ELLIPSIS
  ['textemdash', '\u2014'], // U+2014 EM DASH
  ['textendash', '\u2013'], // U+2013 EN DASH
  ['textgreater', '\u003E'], // U+003E GREATER-THAN SIGN
  ['textless', '\u003C'], // U+003C LESS-THAN SIGN
  ['textquotedblleft', '\u201C'], // U+201C LEFT DOUBLE QUOTATION MARK
  ['textquotedblright', '\u201D'], // U+201D RIGHT DOUBLE QUOTATION MARK
  ['textquoteleft', '\u2018'], // U+2018 LEFT SINGLE QUOTATION MARK
  ['textquoteright', '\u2019'], // U+2019 RIGHT SINGLE QUOTATION MARK
  ['textsterling', '\u00A3'], // U+00A3 POUND SIGN
  ['textunderscore', '\u005F'], // U+005F LOW LINE
]);

export function isTextSymbolCommand(command: string): boolean {
  return TEXT_SYMBOLS.has(command);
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
  return isTextCharacter(value) || isEscapedTextCharacter(value) || TEXT_WORD_BY_GLYPH.has(value)
    || value === '~' || value === '\u00A0';
}

export function createTextSymbol(value: string): FormulaSymbolNode | FormulaSpacingNode {
  if (value === '~' || value === '\u00A0') {
    return { type: 'spacing', id: createNodeId('spacing'), command: 'nobreakspace', shorthand: '~' };
  }
  const command = TEXT_WORD_BY_GLYPH.get(value) ?? (isEscapedTextCharacter(value) ? value : undefined);
  return command === undefined ? createSymbol(value) : createCommandSymbol(value, command);
}

/** Read one text atom at its original offset, preserving explicit spaces as command atoms. */
export function readTextAtom(
  source: string,
  offset: number,
  mode: 'literal' | 'latex' | 'paste',
): { node: FormulaSymbolNode | FormulaSpacingNode; end: number } | { diagnostic: FormulaDiagnostic } | undefined {
  const glyph = source[offset];
  if (isTextCharacter(glyph)) {
    return { node: createSymbol(glyph), end: offset + 1 };
  }
  if (glyph === '~' || glyph === '\u00A0') {
    return { node: createTextSymbol(glyph), end: offset + 1 };
  }
  const word = TEXT_CONTROL_WORD.exec(source.slice(offset));
  const textSymbol = word ? TEXT_SYMBOLS.get(word[1]) : undefined;
  if (word && textSymbol !== undefined) {
    const end = offset + word[0].length;
    return {
      node: createCommandSymbol(textSymbol, word[1]),
      end: word[1] === 'textbackslash' && source.startsWith('{}', end) ? end + 2 : end,
    };
  }
  if (source.startsWith('\\%', offset)) {
    return { node: createTextSymbol('%'), end: offset + 2 };
  }
  if (mode === 'literal') return undefined;
  const spacing = readHorizontalSpacing(source, offset, mode);
  if (spacing) return spacing;
  if (glyph === '\\') {
    const escaped = source[offset + 1] ?? '';
    if (isEscapedTextCharacter(escaped)) {
      return { node: createTextSymbol(escaped), end: offset + 2 };
    }
    const match = word;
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

/** Formula labels preserve their text and support escaped TeX punctuation. */
export function isFormulaTagCharacter(value: string): boolean {
  return isTextCharacter(value) || /^(?:\p{Script=Han}|[{}%#$&_\\])$/u.test(value);
}
