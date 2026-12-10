import { mapUnicodeLetter } from '../kernel/font';
import type { FormulaSymbolNode, MathFontFamily } from '../kernel/types';
import { fontStyleOfNode } from './spacing';
import { MONO_FAMILY, SANS_FAMILY } from './text';

/**
 * 数学字族语境（5-P7）的字形解析：把 mathFamily 语境 + 符号节点解析为
 * 渲染所需的 { glyph（Unicode 映射后字形）/ fontFamily / fontStyle / fontWeight }。
 *
 * 系统栈族 7（mathrm/mathit/mathbf/mathnormal/mathsf/mathtt/boldsymbol）沿用 5-P5
 * 核准字体栈 + fontStyle/fontWeight 覆盖；Unicode 映射族 4（mathbb/mathcal/mathscr/
 * mathfrak）走 kernel/font.ts 的 ASCII→Mathematical Alphanumeric Symbols 投影。
 * 无映射字符按 A2 裁定原样保留、以「无字体上下文」口径（自然体式）渲染。
 */

export interface ResolvedGlyph {
  glyph: string;
  /** 字体族覆盖；undefined = 沿用公式正文衬线栈。 */
  fontFamily?: string;
  fontStyle: 'italic' | 'normal';
  fontWeight?: number;
}

/** 符号（单字符/命令字形）在字体语境下的渲染解析。 */
export function resolveSymbolGlyph(node: FormulaSymbolNode, mathFamily?: MathFontFamily): ResolvedGlyph {
  const naturalStyle = fontStyleOfNode(node);
  if (mathFamily === undefined) {
    return { glyph: node.value, fontStyle: naturalStyle };
  }
  switch (mathFamily) {
    case 'mathrm':
      return { glyph: node.value, fontStyle: 'normal' };
    case 'mathit':
      return { glyph: node.value, fontStyle: 'italic' };
    case 'mathbf':
      return { glyph: node.value, fontStyle: 'normal', fontWeight: 700 };
    case 'mathnormal':
      return { glyph: node.value, fontStyle: naturalStyle };
    case 'mathsf':
      return { glyph: node.value, fontFamily: SANS_FAMILY, fontStyle: 'normal' };
    case 'mathtt':
      return { glyph: node.value, fontFamily: MONO_FAMILY, fontStyle: 'normal' };
    case 'boldsymbol':
      return { glyph: node.value, fontStyle: naturalStyle, fontWeight: 700 };
    default: {
      // 映射族：mathbb/mathcal/mathscr/mathfrak。
      const mapped = mapUnicodeLetter(mathFamily, node.value);
      if (mapped === undefined) {
        // A2：无映射字符原样保留、按「无字体上下文」口径（自然体式）渲染。
        return { glyph: node.value, fontStyle: naturalStyle };
      }
      return { glyph: mapped, fontStyle: 'normal' };
    }
  }
}

export interface ResolvedFunctionFont {
  fontFamily?: string;
  fontWeight?: number;
}

/** 函数原子（\sin…）在字体语境下：系统栈族覆盖族/字重（函数名恒正体），映射族回退衬线。 */
export function resolveFunctionFont(mathFamily?: MathFontFamily): ResolvedFunctionFont {
  switch (mathFamily) {
    case 'mathsf':
      return { fontFamily: SANS_FAMILY };
    case 'mathtt':
      return { fontFamily: MONO_FAMILY };
    case 'mathbf':
    case 'boldsymbol':
      return { fontWeight: 700 };
    default:
      return {};
  }
}