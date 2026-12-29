import { createCommandSymbol, createSymbol } from './nodes';
import type { TextFontCommand } from './types';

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

export function createTextSymbol(value: string) {
  return isEscapedTextCharacter(value) ? createCommandSymbol(value, value) : createSymbol(value);
}

/**
 * 折叠文本空白（空格语义口径）：首尾去除 + 连续空白折叠为一个空格。
 * 载入（parse）与保存（serialize）共用，保证“保存往返按折叠后形态稳定”。
 */
export function foldTextWhitespace(value: string): string {
  return value.trim().replace(/ +/g, ' ');
}