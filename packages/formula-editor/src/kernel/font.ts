/**
 * Phase-5 第三包（5-P7）数学字族注册表与 Unicode 映射。
 *
 * 纯数据模块（同 symbols.ts）：无 DOM、无副作用。parse/serialize/layout 共享，
 * 保证命令拼写、字族解析、Unicode 投影三处口径不漂移。
 *
 * 22 命令拆两型：
 *  - font 节点（21 条，FormulaFontNode）：参数形 10 + 别名 3 + bold 形 2 + 开关形 6。
 *  - \pmb（1 条，FormulaPmbNode）：独立节点，textShadow 叠影伪粗体。
 *
 * Unicode 映射族（mathbb/mathcal/mathscr/mathfrak）按「base + 字母 0 基序号」规则的
 * Mathematical Alphanumeric Symbols 块确定性投影；块内洞（reserved/缺形）回退 Letterlike
 * 符号块（已由 unicodedata 逐码点核对，与 QA 的 unicode.org 参考同源）。
 * 无映射字符（数字/标点/非 ASCII 字母）回退正体衬线原字形。
 */

import type { MathFontFamily, MathFontForm } from './types';

export interface FormulaFontEntry {
  readonly command: string;
  /** 序列化保拼写：别名（\Bbb/\bold/\frak/\bm）、开关（\rm…）与参数形原拼写。 */
  readonly family: MathFontFamily;
  readonly form: MathFontForm;
}

function fontEntry(command: string, family: MathFontFamily, form: MathFontForm): FormulaFontEntry {
  return Object.freeze({ command, family, form });
}

export const FONT_COMMANDS: readonly FormulaFontEntry[] = Object.freeze([
  // 参数形（10）：
  fontEntry('mathrm', 'mathrm', 'argument'),
  fontEntry('mathit', 'mathit', 'argument'),
  fontEntry('mathbf', 'mathbf', 'argument'),
  fontEntry('mathnormal', 'mathnormal', 'argument'),
  fontEntry('mathbb', 'mathbb', 'argument'),
  fontEntry('mathcal', 'mathcal', 'argument'),
  fontEntry('mathfrak', 'mathfrak', 'argument'),
  fontEntry('mathscr', 'mathscr', 'argument'),
  fontEntry('mathsf', 'mathsf', 'argument'),
  fontEntry('mathtt', 'mathtt', 'argument'),
  // 别名（3）：拼写入目标族（KaTeX 同口径）。
  fontEntry('Bbb', 'mathbb', 'argument'),
  fontEntry('bold', 'mathbf', 'argument'),
  fontEntry('frak', 'mathfrak', 'argument'),
  // bold 形（2）：binrelClass 间距。
  fontEntry('boldsymbol', 'boldsymbol', 'binrel'),
  fontEntry('bm', 'boldsymbol', 'binrel'),
  // 开关形（6）：隐式体到组边界，整体 Ord。（\cal→mathcal，KaTeX 同口径）
  fontEntry('rm', 'mathrm', 'switch'),
  fontEntry('it', 'mathit', 'switch'),
  fontEntry('bf', 'mathbf', 'switch'),
  fontEntry('sf', 'mathsf', 'switch'),
  fontEntry('tt', 'mathtt', 'switch'),
  fontEntry('cal', 'mathcal', 'switch'),
]);

/** \pmb 伪粗体命令名（独立节点型，不入 font 注册表）。 */
export const PMB_COMMAND = 'pmb';

const fontByCommand = new Map<string, FormulaFontEntry>(
  FONT_COMMANDS.map((entry) => [entry.command, entry] as const),
);

export function getFontEntry(command: string): FormulaFontEntry | undefined {
  return fontByCommand.get(command);
}

export function isFontCommand(command: string): boolean {
  return fontByCommand.has(command);
}

export function isPmbCommand(command: string): boolean {
  return command === PMB_COMMAND;
}

/** Unicode 映射族集合：仅这 4 族走 Mathematical Alphanumeric Symbols 投影。 */
const UNICODE_MAP_FAMILIES = new Set<MathFontFamily>(['mathbb', 'mathcal', 'mathscr', 'mathfrak']);

export function isUnicodeMapFamily(family: MathFontFamily): boolean {
  return UNICODE_MAP_FAMILIES.has(family);
}

/** ASCII 单字符 → 映射码点 的投影表。 */
type CharMap = Record<string, string>;

/**
 * 按「base + 字符相对 range 起点偏移」规则生成连续块映射；
 * 块内洞字符改取 holes 中指定的 Letterlike 码点。
 */
function letterMap(base: number, holes: Record<string, number>, start: string, end: string): CharMap {
  const map: CharMap = {};
  const startCode = start.charCodeAt(0);
  const endCode = end.charCodeAt(0);
  for (let code = startCode; code <= endCode; code += 1) {
    const char = String.fromCharCode(code);
    const hole = holes[char];
    map[char] =
      hole === undefined ? String.fromCodePoint(base + (code - startCode)) : String.fromCodePoint(hole);
  }
  return map;
}

/** mathbb（double-struck，U+1D538 起大写）：洞 C/H/N/P/Q/R/Z → Letterlike。 */
const MATHBB_MAP: CharMap = {
  ...letterMap(0x1d538, {
    C: 0x2102,
    H: 0x210d,
    N: 0x2115,
    P: 0x2119,
    Q: 0x211a,
    R: 0x211d,
    Z: 0x2124,
  }, 'A', 'Z'),
  ...letterMap(0x1d552, {}, 'a', 'z'),
  ...letterMap(0x1d7d8, {}, '0', '9'),
};

/**
 * mathcal / mathscr 共享同一脚本投影（Unicode Script 块无「书法/手写」双形，KaTeX 同）。
 * 大写 U+1D49C 起（洞 B/E/F/H/I/L/M/R）、小写 U+1D4B6 起（洞 e/g/o）、无数字。
 */
const SCRIPT_MAP: CharMap = {
  ...letterMap(0x1d49c, {
    B: 0x212c,
    E: 0x2130,
    F: 0x2131,
    H: 0x210b,
    I: 0x2110,
    L: 0x2112,
    M: 0x2133,
    R: 0x211b,
  }, 'A', 'Z'),
  ...letterMap(0x1d4b6, {
    e: 0x212f,
    g: 0x210a,
    o: 0x2134,
  }, 'a', 'z'),
};

/** mathfrak（fraktur / Black-letter，U+1D504 起大写）：洞 C/H/I/R/Z → Letterlike。 */
const MATHFRAK_MAP: CharMap = {
  ...letterMap(0x1d504, {
    C: 0x212d,
    H: 0x210c,
    I: 0x2111,
    R: 0x211c,
    Z: 0x2128,
  }, 'A', 'Z'),
  ...letterMap(0x1d51e, {}, 'a', 'z'),
};

const UNICODE_FONT_MAPS: Record<MathFontFamily, CharMap | undefined> = {
  mathrm: undefined,
  mathit: undefined,
  mathbf: undefined,
  mathnormal: undefined,
  mathbb: MATHBB_MAP,
  mathcal: SCRIPT_MAP,
  mathscr: SCRIPT_MAP,
  mathfrak: MATHFRAK_MAP,
  mathsf: undefined,
  mathtt: undefined,
  boldsymbol: undefined,
};

/** 单字符映射（映射族）。返回 undefined 表示无映射（回退原字形正体衬线）。 */
export function mapUnicodeLetter(family: MathFontFamily, char: string): string | undefined {
  return UNICODE_FONT_MAPS[family]?.[char];
}