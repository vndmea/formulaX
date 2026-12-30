/**
 * 多行对齐环境数据与口径（批次四第二包 5-P9）。
 *
 * 纯数据模块（无 DOM、无状态）：环境分类、语境限制、列对齐/列距/行距常量，
 * 供 parse（环境识别与取参校验）、layout（对齐列管道与网格定位）、
 * serialize（env 清单与取参回写）共用同一份规则。
 *
 * 语义裁定（glm 5-P9 派单）：
 * - 节点模型：multiline（aligned/alignedat/gather/gather*、gathered/split）——
 *   rows 行序列，行 = 对齐单元格序列，`&` 为对齐点切换；matrix 不复用。
 * - 列口径：对齐模式列 0=r、1=l 交替，对间（l→下一 r）1em、对内（r→l）0em；
 *   alignedat 对间 0em；gather 系单列 c。
 * - 行距 0.25em（AMS 多行族，与矩阵 0.1em 基准分叉口径）。
 * - 语境：gather/gather*、split 仅公式顶层合法；余者任意处。
 */

import type { FormulaNode, MultilineEnv, NumberingEnv } from './types';

/** 全部多行对齐环境（6）。 */
const NUMBERING_ENVS = ['align', 'align*', 'alignat', 'alignat*', 'equation', 'equation*'] as const;
const NUMBERING_ENV_SET: ReadonlySet<MultilineEnv> = new Set(NUMBERING_ENVS);

export function isNumberingEnv(env: MultilineEnv): env is NumberingEnv {
  return NUMBERING_ENV_SET.has(env);
}

export function isNumberingControl(node: FormulaNode): boolean {
  return node.type === 'formulaTag' || node.type === 'numberSuppression';
}

export function isEquationEnv(env: MultilineEnv): boolean {
  return env === 'equation' || env === 'equation*';
}

export const MULTILINE_ENVS: readonly MultilineEnv[] = [
  'aligned', 'alignedat', 'gather', 'gather*', 'gathered', 'split', ...NUMBERING_ENVS,
];

export function isMultilineEnv(env: string): env is MultilineEnv {
  return (MULTILINE_ENVS as readonly string[]).includes(env);
}

const TOP_LEVEL_ONLY: ReadonlySet<MultilineEnv> = new Set<MultilineEnv>(['gather', 'gather*', 'split']);

/** 仅公式顶层合法（KaTeX validateAmsEnvironmentContext display 口径）：gather/gather*、split。 */
export function isTopLevelOnlyEnv(env: MultilineEnv): boolean {
  return TOP_LEVEL_ONLY.has(env) || isNumberingEnv(env);
}

const CENTERED_ENVS: ReadonlySet<MultilineEnv> = new Set<MultilineEnv>(['gather', 'gather*', 'gathered']);

/** 单列居中（无对齐点 `&`）：gather/gather*、gathered。 */
export function isCenteredEnv(env: MultilineEnv): boolean {
  return CENTERED_ENVS.has(env) || isEquationEnv(env);
}

/** alignedat：带必选取参 {n}（正整数列对数），列数 = 2×n。 */
export function isPairsArgEnv(env: MultilineEnv): boolean {
  return env === 'alignedat' || env === 'alignat' || env === 'alignat*';
}

/** AMS 多行族行距 0.25em（= KaTeX gap 公式 0.16 + arraystretch−1 + 0.09×(jot=0.3) 实测口径）。 */
export const MULTILINE_ROW_GAP_EM = 0.25;
/** substack 行距 0.05em（subarray arraystretch 0.5，R1 smallmatrix 同款）。 */
export const SUBSTACK_ROW_GAP_EM = 0.05;
/** substack 字号缩放 0.7。 */
export const SUBSTACK_FONT_SCALE = 0.7;
/** 对齐模式对间列距 1em（l→下一 r）。 */
export const ALIGN_PAIR_GAP_EM = 1;
/** 对齐模式对内列距 0em（r→l）。 */
export const ALIGN_INNER_GAP_EM = 0;
/** alignedat 全部列距 0em。 */
export const ALIGNAT_GAP_EM = 0;
