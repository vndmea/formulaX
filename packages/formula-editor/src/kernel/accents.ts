/**
 * 5-P4 批次二第二包：装饰/特记法数据表（accent 族 + over/under 族）。
 *
 * 纯数据模块：只暴露「命令 → 字形/结构」映射与查找函数，由 parse（把重音或
 * over/under 命令变成节点）、serialize（按命令还原拼写）与 layout（按命令
 * 决定上/下方向与宽体伸缩）共用同一份来源，保证命令拼写、渲染字形与结构
 * 永不漂移（与 spacing.ts、symbols.ts 同一纪律）。
 *
 * 重音字形码点为草案拟值、待 QA 参照 KaTeX v0.19.1 独立核准（QA 将建
 * expected-*.json 独立参照并逐码点核对；易混对上置符号尤其要按 \uXXXX 锁定）。
 */

import type { AccentCommand, OverUnderCommand } from './types';

export interface FormulaAccentEntry {
  readonly command: AccentCommand;
  /** 重音字形（草案拟值待 QA 核准）。 */
  readonly glyph: string;
  /** 宽体重音：随 base 宽度伸缩（\widehat、\widetilde）。 */
  readonly wide: boolean;
}

/** over/under 族结构细分：line 无注记、brace 可选注记、stack 注记必填前置。 */
export type OverUnderKind = 'line' | 'brace' | 'stack';

export interface FormulaOverUnderEntry {
  readonly command: OverUnderCommand;
  readonly kind: OverUnderKind;
  /** true = 内容置于 base 上方（overline/overbrace/overset），false = 下方。 */
  readonly above: boolean;
  /** 花括号/注记方向字形（草案拟值待 QA 核准；line 无字形用 null）。 */
  readonly glyph: string | null;
}

function accentEntry(command: AccentCommand, glyph: string, wide = false): FormulaAccentEntry {
  return Object.freeze({ command, glyph, wide });
}

function overUnderEntry(
  command: OverUnderCommand,
  kind: OverUnderKind,
  above: boolean,
  glyph: string | null = null,
): FormulaOverUnderEntry {
  return Object.freeze({ command, kind, above, glyph });
}

/**
 * 重音命令（11）与宽体重音（2）。字形码点为草案拟值、待 QA 参照 KaTeX 核准：
 *  - hat ^ ^ / tilde ~ ~ / bar ¯ ¯ / breve ˘ ˘
 *  - acute ´ ´ / grave ` ` / check ˇ ˇ / mathring ˚ ˚
 *  - dot ˙ ˙ / ddot ¨ ¨ / vec → →（上置箭头，拟值）
 *  - widehat/widetilde 与 hat/tilde 同字形，宽体伸缩（wide 标志）。
 */
export const ACCENTS: readonly FormulaAccentEntry[] = Object.freeze([
  accentEntry('hat', '^'),
  accentEntry('tilde', '~'),
  accentEntry('bar', '¯'),
  accentEntry('breve', '˘'),
  accentEntry('acute', '´'),
  accentEntry('grave', '`'),
  accentEntry('check', 'ˇ'),
  accentEntry('mathring', '˚'),
  accentEntry('dot', '˙'),
  accentEntry('ddot', '¨'),
  accentEntry('vec', '→'),
  accentEntry('widehat', '^', true),
  accentEntry('widetilde', '~', true),
]);

/**
 * over/under 族命令（6）。花括号字形为草案拟值待 QA 核准：
 *  - overbrace ⏞ ⏞ / underbrace ⏟ ⏟（水平花括号，宽体伸缩）。
 *  - overset/underset 无专用字形：由「注记槽 + base 槽」叠排，注记在上/下。
 *  - overline/underline 为线（layout 用 mark 路径绘制，无字形）。
 */
export const OVERUNDER_COMMANDS: readonly FormulaOverUnderEntry[] = Object.freeze([
  overUnderEntry('overline', 'line', true),
  overUnderEntry('underline', 'line', false),
  overUnderEntry('overbrace', 'brace', true, '⏞'),
  overUnderEntry('underbrace', 'brace', false, '⏟'),
  overUnderEntry('overset', 'stack', true),
  overUnderEntry('stackrel', 'stack', true),
  overUnderEntry('underset', 'stack', false),
]);

const accentByCommand = new Map<string, FormulaAccentEntry>(
  ACCENTS.map((entry) => [entry.command, entry] as const),
);

const overUnderByCommand = new Map<string, FormulaOverUnderEntry>(
  OVERUNDER_COMMANDS.map((entry) => [entry.command, entry] as const),
);

export function getAccent(command: string): FormulaAccentEntry | undefined {
  return accentByCommand.get(command);
}

export function getOverUnder(command: string): FormulaOverUnderEntry | undefined {
  return overUnderByCommand.get(command);
}