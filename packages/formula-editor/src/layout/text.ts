import type { FormulaTextCommandEntry, TextFontFamily } from '../kernel/text';
import { FORMULA_FONT_FAMILY } from './constants';

/**
 * 文本模式字体族映射（草稿拟值，待 QA 核准）：
 *  - serif：沿用公式正文 Cambria/Georgia/Times 栈。
 *  - sans：草案 Arial/Helvetica/sans-serif。
 *  - mono：草案 Consolas/Menlo/monospace。
 * 逻辑字体族（serif/sans/mono）定义在 kernel/text.ts，避免内核引用布局常量。
 */
export const SANS_FAMILY = 'Arial, Helvetica, sans-serif';
export const MONO_FAMILY = 'Consolas, Menlo, monospace';

/** 文本模式样式覆盖：字体族 + 可选字重 + 体式。 */
export interface TextStyle {
  fontFamily: string;
  fontWeight?: number;
  fontStyle: 'italic' | 'normal';
}

/** 把文本命令注册项映射为具体样式（字体族/字重/体式）。 */
export function textFamilyOf(style: Pick<TextStyle, 'fontFamily'>): TextFontFamily {
  if (style.fontFamily === SANS_FAMILY) return 'sans';
  return style.fontFamily === MONO_FAMILY ? 'mono' : 'serif';
}

export function textStyleOf(entry: FormulaTextCommandEntry, parent?: TextStyle): TextStyle {
  const fontFamily = entry.fontFamily === 'sans' ? SANS_FAMILY
    : entry.fontFamily === 'mono' ? MONO_FAMILY
    : entry.fontFamily === 'serif' ? FORMULA_FONT_FAMILY
    : parent?.fontFamily ?? FORMULA_FONT_FAMILY;
  return {
    fontFamily,
    fontWeight: entry.fontWeight ?? parent?.fontWeight,
    fontStyle: entry.command === 'emph'
      ? parent?.fontStyle === 'italic' ? 'normal' : 'italic'
      : entry.fontStyle ?? parent?.fontStyle ?? 'normal',
  };
}