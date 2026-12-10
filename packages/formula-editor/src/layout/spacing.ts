/**
 * EDITOR-005 间距与字形规则：数学类别判定、相邻原子间距表与字形倾斜。
 *
 * 纯函数模块（无 DOM、无状态）：布局与渲染共用同一份规则，
 * 保证度量与绘制使用的间距与 font-style 一致。
 */

import type { FormulaNode } from '../kernel/types';
import { getSymbol, greekLowercaseSymbols } from '../kernel/symbols';
import type { MathClass } from '../kernel/symbols';

/** thin 间距（1/6 em）。 */
const THIN_EM = 1 / 6;
/** medium 间距（2/9 em）。 */
const MEDIUM_EM = 2 / 9;
/** thick 间距（5/18 em）。 */
const THICK_EM = 5 / 18;

/** 键入字符的二元运算类（+、-）。 */
const TYPED_BIN = /^[+\-]$/;
/** 键入字符的关系类（=、<、>）。 */
const TYPED_REL = /^[=<>]$/;
/** 键入单字母变量的斜体判定。 */
const SINGLE_LETTER = /^[A-Za-z]$/;

/**
 * 相邻原子间距表（左类 → 右类 → em 值，0 表示不加间距），规则见
 * EDITOR-005「间距与字形规范」。行间不对称（open 行全为 0、bin|close
 * 为 0），因此按显式双行表实现，不做对称假设。
 */
const INTER_ATOM_GAP_TABLE: Record<MathClass, Record<MathClass, number>> = {
  ord: { ord: 0, op: THIN_EM, bin: MEDIUM_EM, rel: THICK_EM, open: 0, close: 0 },
  op: { ord: THIN_EM, op: THIN_EM, bin: MEDIUM_EM, rel: THICK_EM, open: 0, close: THIN_EM },
  bin: { ord: MEDIUM_EM, op: MEDIUM_EM, bin: MEDIUM_EM, rel: THICK_EM, open: MEDIUM_EM, close: 0 },
  rel: { ord: THICK_EM, op: THICK_EM, bin: THICK_EM, rel: THICK_EM, open: 0, close: 0 },
  open: { ord: 0, op: 0, bin: 0, rel: 0, open: 0, close: 0 },
  close: { ord: 0, op: THIN_EM, bin: MEDIUM_EM, rel: THICK_EM, open: 0, close: 0 },
};

/** 希腊小写命令集合：命令式符号中唯一取斜体的一类。 */
const GREEK_LOWERCASE_COMMANDS: ReadonlySet<string> = new Set(
  greekLowercaseSymbols.map((entry) => entry.command),
);

/** 数学间距类：规则见 EDITOR-005。定界符组（`(...)`、`[...]`）的左右缘
 * 类别不对称：左缘是开符号、右缘是闭符号；`mathClassOfNode` 的单一返回值
 * 取其左缘（开），行内相邻间距请改用 `leftMathClassOfNode`/
 * `rightMathClassOfNode` 这对边缘函数。 */
export function mathClassOfNode(node: FormulaNode): MathClass {
  switch (node.type) {
    case 'symbol':
      if (node.command !== undefined) {
        return getSymbol(node.command)?.mathClass ?? 'ord';
      }
      if (TYPED_BIN.test(node.value)) {
        return 'bin';
      }
      if (TYPED_REL.test(node.value)) {
        return 'rel';
      }
      return 'ord';
    case 'function':
    case 'operator':
      return 'op';
    case 'delimiters':
      return 'open';
    default:
      return 'ord';
  }
}

/** 节点左缘（与前行内容的接缝）的数学类：定界符组左缘是开符号。 */
export function leftMathClassOfNode(node: FormulaNode): MathClass {
  if (node.type === 'delimiters') {
    return 'open';
  }
  // 裁定 6（修订）：\color 隐式体节点间距类透传（KaTeX makeFragment 语义），
  // 对外前边界取体内首元素的有效左缘间距类，`\color{red} 2 + 3` 与 `2 + 3`
  // 间距同行为；\textcolor（显式体）与 colorBox 保持 Ord（落到默认）。
  if (node.type === 'color' && node.command === 'color') {
    const first = node.body.children[0];
    return first === undefined ? 'ord' : leftMathClassOfNode(first);
  }
  return mathClassOfNode(node);
}

/** 节点右缘（与后继项的接缝）的数学类：定界符组右缘是闭符号。 */
export function rightMathClassOfNode(node: FormulaNode): MathClass {
  if (node.type === 'delimiters') {
    return 'close';
  }
  if (node.type === 'color' && node.command === 'color') {
    const last = node.body.children[node.body.children.length - 1];
    return last === undefined ? 'ord' : rightMathClassOfNode(last);
  }
  return mathClassOfNode(node);
}

/** 相邻原子间距（em 值）：返回 0 表示不加间距。 */
export function interAtomGapEm(left: MathClass, right: MathClass): number {
  return INTER_ATOM_GAP_TABLE[left][right];
}

/** 字形倾斜规则：变量斜体，其余正体。 */
export function fontStyleOfNode(node: FormulaNode): 'italic' | 'normal' {
  if (node.type !== 'symbol') {
    return 'normal';
  }
  if (node.command !== undefined) {
    return GREEK_LOWERCASE_COMMANDS.has(node.command) ? 'italic' : 'normal';
  }
  return SINGLE_LETTER.test(node.value) ? 'italic' : 'normal';
}
