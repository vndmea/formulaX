/**
 * 矩阵/分段环境数据与口径（批次四第一包 5-P8）。
 *
 * 纯数据模块（无 DOM、无状态）：环境分类、定界符映射、列距/行距/cases
 * postgap/array 列规格解析，供 parse（校验 env 与 array 规格）、layout
 * （网格与标记）、serialize / commands（env 清单）共用同一份规则。
 *
 * 语义裁定：R1 smallmatrix arraystretch 0.5（行距 0.05em）；R2 cases 族
 * arraystretch 1.2（行距 0.12em）+ 首列后 postgap 1em；R4 array 外沿
 * hskip 0.25em + 横/竖线宽 0.04em + `:` 虚线列分隔。
 */

import type { FormulaMatrixEnv, MatrixAlign } from './types';

/** 全部矩阵环境（既有 4 + 新增 14 = 18）。 */
export const MATRIX_ENVS: readonly FormulaMatrixEnv[] = [
  'matrix', 'pmatrix', 'bmatrix', 'cases',
  'Bmatrix', 'vmatrix', 'Vmatrix',
  'matrix*', 'pmatrix*', 'bmatrix*', 'Bmatrix*', 'vmatrix*', 'Vmatrix*',
  'dcases', 'drcases', 'rcases',
  'smallmatrix',
  'array',
];

const CASES_FAMILY: ReadonlySet<FormulaMatrixEnv> = new Set<FormulaMatrixEnv>([
  'cases', 'dcases', 'rcases', 'drcases',
]);

/** 定界符种类（渲染路径）。 */
export type MatrixDelimiterKind = 'paren' | 'bracket' | 'brace' | 'bar' | 'doublebar';

export interface MatrixDelimiterSpec {
  left?: MatrixDelimiterKind;
  right?: MatrixDelimiterKind;
}

export function isMatrixEnv(env: string): env is FormulaMatrixEnv {
  return (MATRIX_ENVS as readonly string[]).includes(env);
}

/** * 变体：环境名以 * 结尾且基名在矩阵族。 */
export function isStarEnv(env: FormulaMatrixEnv): boolean {
  return env.endsWith('*');
}

/** 基名（去 *）：pmatrix* → pmatrix；非 * 环境原样返回。 */
export function baseEnvOf(env: FormulaMatrixEnv): FormulaMatrixEnv {
  return isStarEnv(env) ? (env.slice(0, -1) as FormulaMatrixEnv) : env;
}

export function isCasesFamily(env: FormulaMatrixEnv): boolean {
  return CASES_FAMILY.has(env);
}

/** 定界符（按基名）：* 变体同基名（裁定 2）。 */
export function delimiterSpecOf(env: FormulaMatrixEnv): MatrixDelimiterSpec {
  if (env === 'cases' || env === 'dcases') {
    return { left: 'brace' };
  }
  if (env === 'rcases' || env === 'drcases') {
    return { right: 'brace' };
  }
  switch (baseEnvOf(env)) {
    case 'pmatrix':
      return { left: 'paren', right: 'paren' };
    case 'bmatrix':
      return { left: 'bracket', right: 'bracket' };
    case 'Bmatrix':
      return { left: 'brace', right: 'brace' };
    case 'vmatrix':
      return { left: 'bar', right: 'bar' };
    case 'Vmatrix':
      return { left: 'doublebar', right: 'doublebar' };
    default:
      return {};
  }
}

/** 列距：smallmatrix arraycolsep 0.2778em（R1）；cases 族首列后 postgap 1em（R2）；其余 0.25em。 */
export function columnGapEm(env: FormulaMatrixEnv, columnIndex: number): number {
  if (isCasesFamily(env)) {
    return columnIndex === 0 ? 1 : 0.25;
  }
  if (env === 'smallmatrix') {
    return 0.2778;
  }
  return 0.25;
}

/** 行距 = 基线 0.1em × arraystretch（cases 1.2 / smallmatrix 0.5 / 其余 1.0）。 */
export function rowGapEm(env: FormulaMatrixEnv): number {
  if (isCasesFamily(env)) {
    return 0.12;
  }
  if (env === 'smallmatrix') {
    return 0.05;
  }
  return 0.1;
}

/** 外沿 hskip（R4：仅 array 0.25em，与列距同值）。 */
export function outerHskipEm(env: FormulaMatrixEnv): number {
  return env === 'array' ? 0.25 : 0;
}

/** 横/竖线宽（R4：0.04em）。 */
export const MATRIX_RULE_EM = 0.04;

/**
 * array 列规格解析：l/c/r 序列（列）+ `|`（实线）/`:`（虚线）竖线记号。
 * 竖线位置按「当前列数」记 gap 索引：0 = 左沿、i = 第 i 与 i+1 列之间、
 * columns = 右沿。`@`（及任何非 lc r|: 字符）→ 失败（`@{…}` 登记限制）。
 */
export interface ArrayColSpec {
  /** 逐列对齐（长度 = 列数 = lcr 计数）。 */
  aligns: MatrixAlign[];
  /** 竖线记号：index ∈ 0..columns。 */
  vlines: Array<{ index: number; dash: boolean }>;
  /** 列数（规格中 l/c/r 计数）。 */
  columns: number;
}

export function parseColSpec(
  spec: string,
): { ok: true; result: ArrayColSpec } | { ok: false; position: number } {
  const aligns: MatrixAlign[] = [];
  const vlines: Array<{ index: number; dash: boolean }> = [];
  for (let position = 0; position < spec.length; position += 1) {
    const char = spec[position];
    if (char === 'l' || char === 'c' || char === 'r') {
      aligns.push(char);
    } else if (char === '|' || char === ':') {
      vlines.push({ index: aligns.length, dash: char === ':' });
    } else {
      return { ok: false, position };
    }
  }
  return { ok: true, result: { aligns, vlines, columns: aligns.length } };
}