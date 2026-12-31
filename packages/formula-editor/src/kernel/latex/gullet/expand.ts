import type { MacroDef } from './scope';
import type { ExpandContext } from './context';
import { emit, guardExpansion, isStyleOrTextResetCommand } from './context';
import type { GulletToken } from './tokens';
import { commandName, isSpaceTok, readArg } from './tokens';
import { ExpandError } from './error';

/** 0 参宏展开：守卫 + 逐 token 输出；body 里的用户宏引用递归展开（架构裁定 4 守卫）。 */
export function expandZeroArg(
  def: MacroDef, guardPos: number, ctx: ExpandContext, sourceAnchor: number, fromBuiltin = false,
): void {
  guardExpansion(guardPos, ctx);
  for (const b of def.tokens) {
    emitExpandedToken(b, guardPos, ctx, sourceAnchor, fromBuiltin);
  }
}

function builtinOutputToken(t: GulletToken, position: number, ctx: ExpandContext): GulletToken {
  const relocated = { ...t, pos: Math.min(position, ctx.end) };
  ctx.builtinOutput.add(relocated);
  return relocated;
}

/** Emit a body or argument token, preserving its source anchor separately from the budget diagnostic. */
function emitExpandedToken(
  t: GulletToken, guardPos: number, ctx: ExpandContext, sourceAnchor = t.pos, fromBuiltin = false,
): void {
  if (ctx.budget) {
    ctx.budget.withinDepth(guardPos, () => emitExpandedTokenBody(t, guardPos, ctx, sourceAnchor, fromBuiltin));
  } else {
    emitExpandedTokenBody(t, guardPos, ctx, sourceAnchor, fromBuiltin);
  }
}

function emitExpandedTokenBody(
  t: GulletToken, guardPos: number, ctx: ExpandContext, sourceAnchor: number, fromBuiltin: boolean,
): void {
  const builtinOutput = fromBuiltin || ctx.builtinOutput.has(t);
  if (t.kind === 'command') {
    const nested = ctx.ns.get(commandName(t));
    if (nested && nested.numArgs === 0 && !nested.helper) {
      if (nested.builtin) {
        guardExpansion(guardPos, ctx);
        for (const b of nested.tokens) {
          const relocated = builtinOutputToken(b, sourceAnchor + b.pos, ctx);
          emitExpandedToken(relocated, guardPos, ctx);
        }
      } else {
        expandZeroArg(nested, guardPos, ctx, sourceAnchor, builtinOutput);
      }
      return;
    }
  }
  // The new style and font commands report an illegal expansion at the macro call.
  // Argument tokens reach here with their own position as the source anchor.
  emit(t, ctx, isStyleOrTextResetCommand(t) ? sourceAnchor : t.pos, builtinOutput);
}

/** 带参宏展开：#N 替换实参（实参 token 位置=调用处）、缺参空参续走；返回消费后索引。 */
export function expandWithArgs(
  refTok: GulletToken,
  def: MacroDef,
  guardPos: number,
  ctx: ExpandContext,
  tokens: GulletToken[],
  i: number,
): number {
  guardExpansion(guardPos, ctx);
  const args: GulletToken[][] = [];
  let j = i + 1;
  for (let a = 0; a < def.numArgs; a++) {
    const r = readArg(tokens, j);
    args.push(r.arg);
    j = r.index;
  }
  for (const b of def.tokens) {
    if (b.kind === 'arg') {
      const n = Number(b.raw.slice(1));
      const argToks = n >= 1 && n <= args.length ? args[n - 1] : [];
      for (const at of argToks) {
        emitExpandedToken(at, guardPos, ctx);
      }
      continue;
    }
    emitExpandedToken(b, guardPos, ctx, refTok.pos);
  }
  return j;
}

/**
 * 带参预定义宏展开（5-I12）：读实参后把 body 的 #N 替换为实参 token。
 * body token 的位置相对定义字面量，按调用处起点重定位（与 0 参预定义宏同口径）；
 * 实参 token 保留调用处位置。body 里的命令原样直通，由结构 parser 处理。
 */
export function expandBuiltinWithArgs(
  refTok: GulletToken,
  def: MacroDef,
  ctx: ExpandContext,
  tokens: GulletToken[],
  i: number,
): number {
  guardExpansion(refTok.pos, ctx);
  const args: GulletToken[][] = [];
  let j = i + 1;
  for (let a = 0; a < def.numArgs; a += 1) {
    const r = readArg(tokens, j);
    args.push(r.arg);
    j = r.index;
  }
  for (const b of def.tokens) {
    if (b.kind === 'arg') {
      const n = Number(b.raw.slice(1));
      const argToks = n >= 1 && n <= args.length ? args[n - 1] : [];
      for (const at of argToks) {
        emitExpandedToken(at, refTok.pos, ctx);
      }
      continue;
    }
    emit(b, ctx, refTok.pos + b.pos);
  }
  return j;
}

/** 定义期展开（\edef/\xdef）：0 参宏引用就地展开为 token 列表，#N/字面 token 保留。计入守卫（D5）。 */
export function expandBodyTokens(
  tokens: GulletToken[], guardPos: number, ctx: ExpandContext, fromBuiltin = false,
): GulletToken[] {
  return ctx.budget
    ? ctx.budget.withinDepth(guardPos, () => expandBody(tokens, guardPos, ctx, fromBuiltin))
    : expandBody(tokens, guardPos, ctx, fromBuiltin);
}

function expandBody(tokens: GulletToken[], guardPos: number, ctx: ExpandContext, fromBuiltin: boolean): GulletToken[] {
  const out: GulletToken[] = [];
  const append = (token: GulletToken) => {
    ctx.budget?.append(token.raw, guardPos);
    out.push(token);
  };
  for (let i = 0; i < tokens.length; i += 1) {
    const t = tokens[i];
    if (t.kind === 'command' && commandName(t) === 'noexpand') {
      // M3①：抑制下一 token 的定义期展开，保留内建展开的边界标记以供调用期使用。
      let j = i + 1;
      while (isSpaceTok(tokens[j])) {
        j += 1;
      }
      const next = tokens[j];
      if (next === undefined) {
        throw new ExpandError('invalid-macro-definition', guardPos, 'expected a token after \\noexpand');
      }
      append(fromBuiltin ? builtinOutputToken(next, next.pos, ctx) : next);
      i = j;
      continue;
    }
    if (t.kind === 'command') {
      const d = ctx.ns.get(commandName(t));
      if (d && d.numArgs === 0 && !d.helper) {
        guardExpansion(guardPos, ctx);
        const body = d.builtin
          ? d.tokens.map((b) => builtinOutputToken(b, t.pos + b.pos, ctx))
          : d.tokens;
        const builtinOutput = !d.builtin && (fromBuiltin || ctx.builtinOutput.has(t));
        for (const e of expandBodyTokens(body, guardPos, ctx, builtinOutput)) {
          append(e);
        }
        continue;
      }
    }
    append(fromBuiltin ? builtinOutputToken(t, t.pos, ctx) : t);
  }
  return out;
}
