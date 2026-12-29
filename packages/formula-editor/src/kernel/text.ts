import { readCharCode } from './char-code';
import type { SymbolScanResult } from './char-code';
import { readHorizontalSpacing } from './horizontal-spacing';
import { createCommandSymbol, createSymbol } from './nodes';
import type { FormulaNode, FormulaSpacingNode, FormulaSymbolNode, TextFontCommand } from './types';

/**
 * 文本模式命令注册表（7 条）。
 *
 * 语义裁定（批次三第一包，glm）：
 * - 字面集（可键入 + 可解析）：[A-Za-z0-9] + 空格 + `, . ; : ! ? ( ) ' " -`。
 * - 文本内容空白显著：连续空白折叠为一个空格、首尾空白去除（见 foldTextWhitespace）。
 * - 保拼写：语义不同的命令不折叠（\textbf{a} 与 \text{a} 不同；\text 与 \textrm 不同）。
 * - 字体族为逻辑档（serif/sans/mono），具体字形栈在 layout/text.ts 映射（sans/mono 为草案拟值，待 QA 核准）。
 */
export type TextFontFamily = 'serif' | 'sans' | 'mono';

export interface FormulaTextCommandEntry {
  command: TextFontCommand;
  /** 逻辑字体族：serif（正文默认，\text \textbf \textit \textnormal \textrm）、sans（草案）、mono（草案）。 */
  fontFamily: TextFontFamily;
  /** 体式：textnormal 显式正体默认；textit 斜体；其余正体。 */
  fontStyle: 'italic' | 'normal';
  /** 字重：textbf 为 700（粗体），其余缺省（继承默认 400）。 */
  fontWeight?: number;
}

const entry = (
  command: TextFontCommand,
  fontFamily: TextFontFamily,
  fontStyle: 'italic' | 'normal',
  fontWeight?: number,
): FormulaTextCommandEntry => Object.freeze({ command, fontFamily, fontStyle, fontWeight });

/**
 * 逐命令台账（7 条）：
 * - \text       正体默认（renders 同 \textnormal，但命令拼写保留 → 不折叠）
 * - \textbf     粗体（字重 700）
 * - \textit     斜体
 * - \textnormal 正体默认
 * - \textrm     衬线（沿用公式正文 Cambria/Georgia/Times 栈）
 * - \textsf     无衬线（草案 Arial/Helvetica/sans-serif，待 QA 核准）
 * - \texttt     等宽（草案 Consolas/Menlo/monospace，待 QA 核准）
 */
export const TEXT_COMMANDS: readonly FormulaTextCommandEntry[] = Object.freeze([
  entry('text', 'serif', 'normal'),
  entry('textbf', 'serif', 'normal', 700),
  entry('textit', 'serif', 'italic'),
  entry('textnormal', 'serif', 'normal'),
  entry('textrm', 'serif', 'normal'),
  entry('textsf', 'sans', 'normal'),
  entry('texttt', 'mono', 'normal'),
]);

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