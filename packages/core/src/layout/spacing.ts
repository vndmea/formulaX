/**
 * EDITOR-005 间距与字形规则：数学类别判定、相邻原子间距表与字形倾斜。
 *
 * 纯函数模块（无 DOM、无状态）：布局与渲染共用同一份规则，
 * 保证度量与绘制使用的间距与 font-style 一致。
 */

import type { FormulaNode, FormulaRow } from '../kernel/types';
import { bracketNoteRole } from '../kernel/accents';
import { wrappedMathClass } from '../kernel/math-class';
import { getSymbol, greekLowercaseSymbols } from '../kernel/symbols';
import { getDelimiter, getSizeCommand } from '../kernel/delimiters';
import type { MathClass } from '../kernel/symbols';
import { isRowTransparent } from './break-controls';

/** thin 间距（1/6 em）。 */
const THIN_EM = 1 / 6;
/** medium 间距（2/9 em）。 */
const MEDIUM_EM = 2 / 9;
/** thick 间距（5/18 em）。 */
const THICK_EM = 5 / 18;

/** 键入字符的二元运算类（+、-）。 */
const TYPED_BIN = /^[+\-]$/;
/** 键入字符的关系类（=、<、>）。 */
const TYPED_REL = /^[=<>:]$/;
/** 键入单字母变量的斜体判定。 */
const SINGLE_LETTER = /^[A-Za-z]$/;

const RAISED_COLON_COMMANDS = new Set([
  'ratio', 'vcentcolon', 'approxcolon', 'approxcoloncolon', 'simcolon', 'simcoloncolon',
]);

export function isRaisedColon(command: string | undefined): boolean {
  return command !== undefined && RAISED_COLON_COMMANDS.has(command);
}

/** A declaration carries style state without contributing a math atom. */
export function onlyMathAtom(row: FormulaRow): FormulaNode | undefined {
  let atom: FormulaNode | undefined;
  for (const node of row.children) {
    if (isRowTransparent(node)) continue;
    if (atom !== undefined) return undefined;
    atom = node;
  }
  return atom;
}

/** Script wrappers can preserve the math class of their single base atom. */
function baseAtom(node: FormulaNode): FormulaNode {
  return node.type === 'scripts' ? onlyMathAtom(node.base) ?? node : node;
}

function isColonRelation(node: FormulaNode): boolean {
  const base = baseAtom(node);
  return base.type === 'symbol'
    && (base.command === undefined ? base.value === ':' : isRaisedColon(base.command));
}

function isBinaryMod(node: FormulaNode): boolean {
  const base = baseAtom(node);
  return base.type === 'symbol' && base.command === 'bmod';
}

function isBinaryWrapper(node: FormulaNode): boolean {
  const base = baseAtom(node);
  return base.type === 'mathClass' && base.command === 'mathbin';
}

/** Resolve eligible binary atoms against their previous effective and next initial class. */
export function demotedBinaryIndices(nodes: readonly FormulaNode[]): ReadonlySet<number> {
  const ord = new Set<number>();
  if (!nodes.some((node) => isBinaryMod(node) || isBinaryWrapper(node))) return ord;

  const following: (MathClass | undefined)[] = [];
  let next: MathClass | undefined;
  for (let index = nodes.length - 1; index >= 0; index -= 1) {
    const node = nodes[index];
    following[index] = next;
    if (node.type === 'spacing' || isRowTransparent(node)) continue;
    next = node.type === 'cr' ? undefined : leftMathClassOfNode(node);
  }

  let previous: MathClass | undefined;
  for (const [index, node] of nodes.entries()) {
    if (node.type === 'spacing' || isRowTransparent(node)) continue;
    if (node.type === 'cr') {
      previous = undefined;
      continue;
    }
    next = following[index];
    const canFollow = previous === 'ord' || previous === 'close';
    const canPrecede = next !== undefined && next !== 'rel' && next !== 'close' && next !== 'punct';
    const isWrapper = isBinaryWrapper(node);
    const demote = isWrapper
      ? (!previous || previous === 'bin' || previous === 'rel' || previous === 'open'
        || previous === 'op' || previous === 'punct' || !canPrecede)
      : (isBinaryMod(node) && (!canFollow || !canPrecede));
    if (demote) {
      ord.add(index);
      previous = 'ord';
    } else {
      previous = rightMathClassOfNode(node);
    }
  }
  return ord;
}

export function mathRowGapEm(
  left: FormulaNode | undefined,
  right: FormulaNode,
  leftClass: MathClass,
  rightClass: MathClass,
  scriptStyle: boolean,
): number {
  if (scriptStyle && (isColonRelation(right) || baseAtom(right).type === 'stretchyArrow'
    || (left && (isColonRelation(left) || baseAtom(left).type === 'stretchyArrow')))) return 0;
  const gap = interAtomGapEm(leftClass, rightClass, scriptStyle);
  if (scriptStyle && gap === MEDIUM_EM && ((left && isBinaryMod(left)) || isBinaryMod(right))) return 0;
  return gap;
}

/**
 * 相邻原子间距表（左类 → 右类 → em 值，0 表示不加间距），规则见
 * EDITOR-005「间距与字形规范」。行间不对称（open 行全为 0、bin|close
 * 为 0），因此按显式双行表实现，不做对称假设。
 */
const INTER_ATOM_GAP_TABLE: Record<MathClass, Record<MathClass, number>> = {
  ord: { ord: 0, op: THIN_EM, bin: MEDIUM_EM, rel: THICK_EM, open: 0, close: 0, punct: 0, inner: THIN_EM },
  op: { ord: THIN_EM, op: THIN_EM, bin: MEDIUM_EM, rel: THICK_EM, open: 0, close: THIN_EM, punct: 0, inner: THIN_EM },
  bin: { ord: MEDIUM_EM, op: MEDIUM_EM, bin: MEDIUM_EM, rel: THICK_EM, open: MEDIUM_EM, close: 0, punct: 0, inner: MEDIUM_EM },
  rel: { ord: THICK_EM, op: THICK_EM, bin: THICK_EM, rel: THICK_EM, open: 0, close: 0, punct: 0, inner: THICK_EM },
  open: { ord: 0, op: 0, bin: 0, rel: 0, open: 0, close: 0, punct: 0, inner: 0 },
  close: { ord: 0, op: THIN_EM, bin: MEDIUM_EM, rel: THICK_EM, open: 0, close: 0, punct: 0, inner: THIN_EM },
  punct: { ord: THIN_EM, op: THIN_EM, bin: THIN_EM, rel: THICK_EM, open: THIN_EM, close: THIN_EM, punct: THIN_EM, inner: THIN_EM },
  inner: { ord: THIN_EM, op: THIN_EM, bin: MEDIUM_EM, rel: THICK_EM, open: THIN_EM, close: 0, punct: THIN_EM, inner: THIN_EM },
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
      // 5-I12：字面竖线按定界符表取类（ord），先于命令拼写查表。
      if (node.literal !== undefined) {
        return getDelimiter(node.literal)?.mathClass ?? 'ord';
      }
      if (node.command !== undefined) {
        // 5-I11：定界符命令（\langle/\lVert 等）不在 symbols 表，类别读定界符表。
        const entry = getSymbol(node.command) ?? getDelimiter('\\' + node.command);
        return entry?.mathClass ?? 'ord';
      }
      if (TYPED_BIN.test(node.value)) {
        return 'bin';
      }
      if (TYPED_REL.test(node.value)) {
        return 'rel';
      }
      return node.value === '!' ? 'close' : 'ord';
    case 'scripts': {
      const base = onlyMathAtom(node.base);
      if (base?.type === 'stretchyArrow' || base?.type === 'overunder') return mathClassOfNode(base);
      if (base?.type === 'mathClass') return wrappedMathClass(base.command);
      if (base?.type === 'symbol') {
        // Preserve the classes introduced in T7-B14 without changing older scripted atoms.
        if (base.value === '!' && base.command === undefined) {
          return 'close';
        }
        const mathClass = mathClassOfNode(base);
        if (mathClass === 'punct' || base.command === 'lt' || base.command === 'gt'
          || isColonRelation(base) || isBinaryMod(base)) {
          return mathClass;
        }
      }
      return 'ord';
    }
    case 'stretchyArrow':
      return 'rel';
    case 'overunder':
      if (bracketNoteRole(node.command)) return 'inner';
      return node.command === 'stackrel' ? 'rel' : 'ord';
    case 'mathClass':
      return wrappedMathClass(node.command);
    case 'delimiterSize':
      // 尺寸定界符的间距类由命令族决定（l→open、r→close、m→rel、裸→ord）。
      return getSizeCommand(node.command)?.mathClass ?? 'ord';
    case 'middle':
      // T5-B1：`\middle` 默认按 Ord 参与类间距；两侧固定 0.05em 由 layoutRow
      // 局部特判给出（不扩 MathClass 表），此处保持表驱动口径。
      return 'ord';
    case 'function':
    case 'operator':
    case 'customOperator':
      return 'op';
    case 'delimiters':
      return 'open';
    case 'font': {
      if (node.form === 'switch') {
        // 开关形：整体 Ord（KaTeX ordgroup 包裹）。
        return 'ord';
      }
      if (node.form === 'binrel') {
        // \boldsymbol/\bm：binrelClass 间距（单 atom bin/rel → 该类，否则 Ord）。
        return binrelClass(node.body);
      }
      // 参数形：体有效类透传——解包后单原子 → 其类（\mathrm{+}=bin），多元素/空 = Ord。
      const atom = onlyMathAtom(node.body);
      return atom ? mathClassOfNode(atom) : 'ord';
    }
    case 'pmb':
      // \pmb：binrelClass 间距（pmb.ts 口径）。
      return binrelClass(node.body);
    default:
      return 'ord';
  }
}

/** 节点左缘（与前行内容的接缝）的数学类：定界符组左缘是开符号。 */
export function leftMathClassOfNode(node: FormulaNode): MathClass {
  if (node.type === 'delimiters') {
    return 'open';
  }
  // 参数形 font 单原子透传：左缘取体内单元素的左缘类（含定界符组的开符号）。
  // 多元素组 = Ord（落到 mathClassOfNode 的 font argument 分支）。
  if (node.type === 'font' && node.form === 'argument') {
    const atom = onlyMathAtom(node.body);
    return atom ? leftMathClassOfNode(atom) : 'ord';
  }
  // 裁定 6（修订）：\color 隐式体节点间距类透传（KaTeX makeFragment 语义），
  // 对外前边界取体内首元素的有效左缘间距类，`\color{red} 2 + 3` 与 `2 + 3`
  // 间距同行为；\textcolor（显式体）与 colorBox 保持 Ord（落到默认）。
  if ((node.type === 'color' && node.command === 'color') || (node.type === 'box' && node.command === 'phantom')) {
    const first = node.body.children.find((child) => !isRowTransparent(child));
    return first === undefined ? 'ord' : leftMathClassOfNode(first);
  }
  return mathClassOfNode(node);
}

/** 节点右缘（与后继项的接缝）的数学类：定界符组右缘是闭符号。 */
export function rightMathClassOfNode(node: FormulaNode): MathClass {
  if (node.type === 'delimiters') {
    return 'close';
  }
  if (node.type === 'font' && node.form === 'argument') {
    const atom = onlyMathAtom(node.body);
    return atom ? rightMathClassOfNode(atom) : 'ord';
  }
  if ((node.type === 'color' && node.command === 'color') || (node.type === 'box' && node.command === 'phantom')) {
    for (let index = node.body.children.length - 1; index >= 0; index -= 1) {
      const child = node.body.children[index];
      if (!isRowTransparent(child)) return rightMathClassOfNode(child);
    }
    return 'ord';
  }
  return mathClassOfNode(node);
}

/** binrelClass（mclass.ts 口径）：体首元素类——bin/rel 取该类，否则 Ord。
 * 参数括号已由 parseArgument 消费，无需再解 group 层（A3 更正：\boldsymbol{{+}} = Ord）。 */
function binrelClass(body: FormulaRow): MathClass {
  const node = body.children.find((child) => child.type !== 'declaration');
  const cls = node === undefined ? 'ord' : mathClassOfNode(node);
  return cls === 'bin' || cls === 'rel' ? cls : 'ord';
}

/** 相邻原子间距（em 值）：返回 0 表示不加间距。 */
export function interAtomGapEm(left: MathClass, right: MathClass, scriptStyle = false): number {
  if (scriptStyle) {
    if (left === 'inner') return right === 'op' ? THIN_EM : 0;
    if (right === 'inner' || left === 'punct' || right === 'punct') return 0;
  }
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

export function isLowEllipsisCommand(command: string | undefined): boolean {
  return command === 'dots' || command === 'dotsc' || command === 'dotso';
}
