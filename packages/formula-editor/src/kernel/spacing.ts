/**
 * 显式间距原子表（EDITOR-008 批次二 5-P3）：\, \: \; \! \quad \qquad \enspace。
 *
 * 纯数据模块：只暴露「命令 → em 值」映射与查找函数，由 parse（把间距命令
 * 变成 spacing 节点）与 layout（把 spacing 节点的 em 值换算成盒宽）共用
 * 同一份来源，保证序列化拼写、解析命令与实测间距永不漂移。
 *
 * em 值（间距值已由 QA 参照 KaTeX 独立核准，见 acceptance-b6b0f82）：
 *  - \, \: \; \! 为 mu 制（1 mu = 1/18 em）：3mu、4mu、5mu、-3mu。
 *  - \quad = 1em、\qquad = 2em、\enspace = 1/2em。
 */

import type { SpacingCommand } from './types';

export interface FormulaSpacingEntry {
  readonly command: SpacingCommand;
  /** 显式间距（em，可为负，如 \! 回退 1/6 em）。 */
  readonly em: number;
  /** mu 制命令的 mu 值（仅 \, \: \; \! 有；quad/qquad/enspace 无）。 */
  readonly mu?: number;
}

function spacingEntry(command: SpacingCommand, em: number, mu?: number): FormulaSpacingEntry {
  return Object.freeze(mu === undefined ? { command, em } : { command, em, mu });
}

export const SPACING_COMMANDS: readonly FormulaSpacingEntry[] = Object.freeze([
  spacingEntry(',', 1 / 6, 3), // \,
  spacingEntry(':', 2 / 9, 4), // \:
  spacingEntry(';', 5 / 18, 5), // \;
  spacingEntry('!', -(1 / 6), -3), // \!
  spacingEntry('quad', 1),
  spacingEntry('qquad', 2),
  spacingEntry('enspace', 1 / 2),
]);

const spacingByCommand = new Map<string, FormulaSpacingEntry>(
  SPACING_COMMANDS.map((entry) => [entry.command, entry] as const),
);

export function getSpacing(command: string): FormulaSpacingEntry | undefined {
  return spacingByCommand.get(command);
}