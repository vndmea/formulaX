/**
 * P11 delimiter tables (EDITOR-008 · 5-I11), aligned with KaTeX v0.19.1.
 *
 * Pure data module: no imports, no DOM. Parse, serialize, layout, and spacing all
 * consume these tables so delimiter spelling, rendered glyph, and math class never
 * drift apart (same discipline as symbols.ts).
 *
 * Two groups, 56 rows total:
 * - 40 delimiter commands (`\langle` …) — usable as standalone atoms, as
 *   `\left` / `\right` arguments, and (32 of them) as `\big*` size arguments.
 * - 16 size commands (`\big` … `\Biggm`) — each takes one delimiter argument.
 *
 * Spellings follow the KaTeX `delimiters` map: a delimiter is stored in a node as
 * its source spelling — a literal char (`(`, `[`, `)`, `]`) or `\` + command name —
 * so serialization round-trips the user's spelling (`\lbrack` stays `\lbrack`).
 *
 * Glyphs are the literal characters; the codepoints are the QA contract (EDITOR-008
 * discipline 2) — codepoint locks live in the tests, extracted independently from
 * KaTeX source. `\lBrace`/`\rBrace`/
 * `\llbracket`/`\rrbracket` carry the single MathML codepoint; KaTeX's browser HTML
 * rendering composes them from two glyphs, which is a registered limitation.
 * `\lBrace`, `\rBrace`, `\llbracket`, `\rrbracket`, `\ulcorner`, `\urcorner`,
 * `\llcorner`, `\lrcorner` are NOT in KaTeX's `delimiters` map, so they cannot be
 * size arguments (`sizeable: false`).
 */

export type DelimiterMathClass = 'ord' | 'open' | 'close' | 'rel';

export interface FormulaDelimiterEntry {
  /** Command name without the leading backslash; literal chars keep the char. */
  readonly command: string;
  readonly glyph: string;
  readonly mathClass: DelimiterMathClass;
  /** Sizeable by `\left`/`\right` and `\big*` (KaTeX `delimiters` map membership). */
  readonly sizeable: boolean;
}

export const DELIMITER_ENTRIES = [
  // 关系类（KaTeX delimiters，class mrel）
  { command: 'Downarrow', glyph: '⇓', mathClass: 'rel', sizeable: true },
  { command: 'Uparrow', glyph: '⇑', mathClass: 'rel', sizeable: true },
  { command: 'Updownarrow', glyph: '⇕', mathClass: 'rel', sizeable: true },
  { command: 'updownarrow', glyph: '↕', mathClass: 'rel', sizeable: true },
  // 普通类（class mord）
  { command: 'Vert', glyph: '∥', mathClass: 'ord', sizeable: true },
  { command: 'backslash', glyph: String.fromCharCode(0x5c), mathClass: 'ord', sizeable: true },
  { command: 'vert', glyph: '∣', mathClass: 'ord', sizeable: true },
  { command: '|', glyph: '∥', mathClass: 'ord', sizeable: true },
  // 开类（class mopen）
  { command: 'lBrace', glyph: '⦃', mathClass: 'open', sizeable: false },
  { command: 'lt', glyph: '\u27E8', mathClass: 'open', sizeable: true }, // U+27E8 LEFT ANGLE BRACKET
  { command: 'lVert', glyph: '∥', mathClass: 'open', sizeable: true },
  { command: 'lang', glyph: '⟨', mathClass: 'open', sizeable: true },
  { command: 'langle', glyph: '⟨', mathClass: 'open', sizeable: true },
  { command: 'lbrace', glyph: '{', mathClass: 'open', sizeable: true },
  { command: 'lbrack', glyph: '[', mathClass: 'open', sizeable: true },
  { command: 'lceil', glyph: '⌈', mathClass: 'open', sizeable: true },
  { command: 'lfloor', glyph: '⌊', mathClass: 'open', sizeable: true },
  { command: 'lgroup', glyph: '⟮', mathClass: 'open', sizeable: true },
  { command: 'llbracket', glyph: '⟦', mathClass: 'open', sizeable: false },
  { command: 'llcorner', glyph: '└', mathClass: 'open', sizeable: false },
  { command: 'lmoustache', glyph: '⎰', mathClass: 'open', sizeable: true },
  { command: 'lparen', glyph: '(', mathClass: 'open', sizeable: true },
  { command: 'lvert', glyph: '∣', mathClass: 'open', sizeable: true },
  { command: '{', glyph: '{', mathClass: 'open', sizeable: true },
  // 闭类（class mclose）
  { command: 'lrcorner', glyph: '┘', mathClass: 'close', sizeable: false },
  { command: 'rBrace', glyph: '⦄', mathClass: 'close', sizeable: false },
  { command: 'gt', glyph: '\u27E9', mathClass: 'close', sizeable: true }, // U+27E9 RIGHT ANGLE BRACKET
  { command: 'rVert', glyph: '∥', mathClass: 'close', sizeable: true },
  { command: 'rang', glyph: '⟩', mathClass: 'close', sizeable: true },
  { command: 'rangle', glyph: '⟩', mathClass: 'close', sizeable: true },
  { command: 'rbrace', glyph: '}', mathClass: 'close', sizeable: true },
  { command: 'rbrack', glyph: ']', mathClass: 'close', sizeable: true },
  { command: 'rceil', glyph: '⌉', mathClass: 'close', sizeable: true },
  { command: 'rfloor', glyph: '⌋', mathClass: 'close', sizeable: true },
  { command: 'rgroup', glyph: '⟯', mathClass: 'close', sizeable: true },
  { command: 'rmoustache', glyph: '⎱', mathClass: 'close', sizeable: true },
  { command: 'rparen', glyph: ')', mathClass: 'close', sizeable: true },
  { command: 'rrbracket', glyph: '⟧', mathClass: 'close', sizeable: false },
  { command: 'rvert', glyph: '∣', mathClass: 'close', sizeable: true },
  { command: 'ulcorner', glyph: '┌', mathClass: 'open', sizeable: false },
  { command: 'urcorner', glyph: '┐', mathClass: 'close', sizeable: false },
  { command: '}', glyph: '}', mathClass: 'close', sizeable: true },
] as const;

/** A delimiter spelling as stored in a node: literal char or `\` + command. */
export type DelimiterCommand = (typeof DELIMITER_ENTRIES)[number]['command'];

export type FormulaDelimiter =
  | '('
  | '['
  | ')'
  | ']'
  | '|'
  | '<'
  | '>'
  | '/'
  | '.'
  | `\\${DelimiterCommand}`;

/** Literal-char delimiters: the legacy `(`/`[` group and their `\right` partners,
 * plus the P12 typed bar `|` (KaTeX: math textord U+2223, sizeable in the delimiters set),
 * and the T5-A literals `<` `>` `/` `.` (KaTeX `delimsizing.ts` delimiter set: `<`/`>`
 * render as `⟨`/`⟩` in the HTML path, `.` is the null delimiter with no glyph). */
const LITERAL_DELIMITERS: readonly FormulaDelimiterEntry[] = Object.freeze([
  { command: '(', glyph: '(', mathClass: 'open', sizeable: true },
  { command: '[', glyph: '[', mathClass: 'open', sizeable: true },
  { command: ')', glyph: ')', mathClass: 'close', sizeable: true },
  { command: ']', glyph: ']', mathClass: 'close', sizeable: true },
  { command: '|', glyph: '∣', mathClass: 'ord', sizeable: true },
  { command: '<', glyph: '⟨', mathClass: 'open', sizeable: true },
  { command: '>', glyph: '⟩', mathClass: 'close', sizeable: true },
  { command: '/', glyph: '/', mathClass: 'ord', sizeable: true },
  { command: '.', glyph: '', mathClass: 'ord', sizeable: true },
]);

const delimiterBySpelling = new Map<string, FormulaDelimiterEntry>([
  ...LITERAL_DELIMITERS.map((entry) => [entry.command, entry] as const),
  ...DELIMITER_ENTRIES.map((entry) => ['\\' + entry.command, entry as FormulaDelimiterEntry] as const),
]);

/** Lookup by node spelling (`(`, `[`, `)`, `]`, `\langle`, `\{`, …). */
export function getDelimiter(spelling: string): FormulaDelimiterEntry | undefined {
  return delimiterBySpelling.get(spelling);
}

export function isFormulaDelimiter(value: unknown): value is FormulaDelimiter {
  return typeof value === 'string' && delimiterBySpelling.has(value);
}

/** Legacy pairing `(`→`)`, `[`→`]`; undefined for non-literal spellings. */
export function legacyCloseDelimiter(open: FormulaDelimiter): ')' | ']' | undefined {
  return open === '(' ? ')' : open === '[' ? ']' : undefined;
}

export type SizeCommandLevel = 1 | 2 | 3 | 4;

export interface FormulaSizeCommandEntry {
  /** Command name without the leading backslash. */
  readonly command: string;
  readonly level: SizeCommandLevel;
  /** Math class given by the command family (`l`→open, `r`→close, `m`→rel, bare→ord). */
  readonly mathClass: DelimiterMathClass;
}

export const SIZE_COMMAND_ENTRIES: readonly FormulaSizeCommandEntry[] = Object.freeze([
  { command: 'big', level: 1, mathClass: 'ord' },
  { command: 'Big', level: 2, mathClass: 'ord' },
  { command: 'bigg', level: 3, mathClass: 'ord' },
  { command: 'Bigg', level: 4, mathClass: 'ord' },
  { command: 'bigl', level: 1, mathClass: 'open' },
  { command: 'Bigl', level: 2, mathClass: 'open' },
  { command: 'biggl', level: 3, mathClass: 'open' },
  { command: 'Biggl', level: 4, mathClass: 'open' },
  { command: 'bigr', level: 1, mathClass: 'close' },
  { command: 'Bigr', level: 2, mathClass: 'close' },
  { command: 'biggr', level: 3, mathClass: 'close' },
  { command: 'Biggr', level: 4, mathClass: 'close' },
  { command: 'bigm', level: 1, mathClass: 'rel' },
  { command: 'Bigm', level: 2, mathClass: 'rel' },
  { command: 'biggm', level: 3, mathClass: 'rel' },
  { command: 'Biggm', level: 4, mathClass: 'rel' },
]);

/** KaTeX `sizeToMaxHeight` (delimiter.ts): max height in em, indexed by level. */
export const SIZE_TO_MAX_HEIGHT_EM: readonly number[] = Object.freeze([0, 1.2, 1.8, 2.4, 3.0]);

const sizeCommandByName = new Map<string, FormulaSizeCommandEntry>(
  SIZE_COMMAND_ENTRIES.map((entry) => [entry.command, entry] as const),
);

export function getSizeCommand(command: string): FormulaSizeCommandEntry | undefined {
  return sizeCommandByName.get(command);
}