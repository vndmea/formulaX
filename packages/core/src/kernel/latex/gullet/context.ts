import type { Namespace } from './scope';
import type { GulletToken } from './tokens';
import { commandName, isControlWord, LETTER } from './tokens';
import { getAccent, getOverUnder, getTextAccent } from '../../accents';
import { getText, isTextSymbolCommand } from '../../text';
import { ExpandError } from './error';
import { getDeclaration } from '../../declarations';
import type { LatexBudget } from '../budget';

export interface ExpandedLatex {
  text: string;
  /** posMap[i] = text 第 i 字符的源位置；直通恒等 posMap[i]===i。 */
  posMap: number[];
  /** 展开后 \begin{...} 起始位置 → \arraystretch 值。 */
  stretchMap: Map<number, number>;
}

/** 组来源类型（与 Namespace 作用域栈同步推进；M1 的 \endgroup 配对校验用）。 */
type GroupKind = 'brace' | 'env' | 'begingroup';

/** 展开循环的共享状态。 */
export interface ExpandContext {
  ns: Namespace;
  readonly budget?: LatexBudget;
  /** 展开后文本（逐字符）。 */
  chunks: string[];
  /** 与 chunks 对齐的源位置。 */
  positions: number[];
  /** Tokens introduced by the new builtin expansion, including saved definition bodies. */
  builtinOutput: WeakSet<GulletToken>;
  controlWordTail: 'original' | 'separated-output' | undefined;
  stretchMap: Map<number, number>;
  /** 展开计数（守卫 macro-expansion-limit）。 */
  expansions: number;
  /** 最外层用户可见引用位置（守卫诊断定位）。 */
  rootPos: number | null;
  /** 源长度（EOF 诊断定位）。 */
  end: number;
  /** 组来源栈：`{`→brace、`\begin`→env、`\begingroup`→begingroup（M1）。 */
  groups: GroupKind[];
}

/** 把一个 token 的 raw（源内连续切片）逐字符送入输出流，记录源位置 pos + j（钳制在源长度内）。 */
export function emit(t: GulletToken, ctx: ExpandContext, pos = t.pos, fromBuiltin = false): void {
  const { raw } = t;
  const builtinOutput = fromBuiltin || ctx.builtinOutput.has(t);
  if (ctx.controlWordTail !== undefined && (builtinOutput || ctx.controlWordTail === 'separated-output')
    && LETTER.test(raw[0] ?? '')) {
    ctx.budget?.append(' ', pos);
    ctx.chunks.push(' ');
    ctx.positions.push(Math.min(pos, ctx.end));
  }
  if (isControlWord(t)) {
    const name = commandName(t);
    const decorated = getAccent(name)?.decoration !== undefined || getOverUnder(name)?.decoration !== undefined
      || getTextAccent(name) !== undefined || isTextSymbolCommand(name) || getText(name)?.bareArgument;
    ctx.controlWordTail = builtinOutput || decorated || t.separated || isStyleOrTextResetCommand(t) ? 'separated-output' : 'original';
  } else {
    ctx.controlWordTail = undefined;
  }
  ctx.budget?.append(raw, pos, ctx.chunks[ctx.chunks.length - 1]);
  for (let j = 0; j < raw.length; j += 1) {
    ctx.chunks.push(raw[j]);
    ctx.positions.push(Math.min(pos + j, ctx.end));
  }
}

/** 展开计数上限（守卫 macro-expansion-limit，KaTeX maxExpand 默认 1000）。 */
const MACRO_EXPANSION_LIMIT = 1000;

/** 展开守卫：计数 + 触发 macro-expansion-limit（架构裁定 4，上限 1000）。 */
export function guardExpansion(guardPos: number, ctx: ExpandContext): void {
  ctx.expansions += 1;
  if (ctx.expansions > MACRO_EXPANSION_LIMIT) {
    throw new ExpandError('macro-expansion-limit', guardPos, 'macro expansion limit exceeded');
  }
}

export function isStyleOrTextResetCommand(token: GulletToken): boolean {
  if (token.kind !== 'command') return false;
  const name = commandName(token);
  return getDeclaration(name) !== undefined || name === 'textmd' || name === 'textup';
}
