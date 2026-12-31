// Macro expansion preserves source positions across the tokenize, expand and emit stages.

export type { GulletToken, GulletTokenKind } from './gullet/tokens';
export { tokenizeLatex } from './gullet/tokens';
export type { ExpandedLatex } from './gullet/context';
export type { BraketHelperKind, MacroDef } from './gullet/scope';
export { Namespace } from './gullet/scope';
export { installBuiltinMacros } from './gullet/builtins';

import type { FormulaDiagnostic } from '../types';
import type { LatexBudget } from './budget';
import { Namespace } from './gullet/scope';
import { installBuiltinMacros } from './gullet/builtins';
import type { ExpandContext } from './gullet/context';
import { emit } from './gullet/context';
import type { GulletToken } from './gullet/tokens';
import { isDefCommandName, tokenizeLatex } from './gullet/tokens';
import { ExpandError } from './gullet/error';
import { handleExpandafter, handleMathchoice, handleNoexpand, recordMatrixStretch } from './gullet/primitives';
import {
  handleFuturelet,
  handleLet,
  handleMacroDefinition,
  handleNewCommand,
  isNewCommandName,
} from './gullet/define';
import { expandBraketHelper } from './gullet/braket';
import { expandBuiltinWithArgs, expandWithArgs, expandZeroArg } from './gullet/expand';

/** 展开结果：成功给出展开后文本 + 位置映射 + arraystretch 表；失败给出诊断。 */
export type ExpandResult =
  | { ok: true; text: string; posMap: number[]; stretchMap: Map<number, number> }
  | { ok: false; diagnostics: FormulaDiagnostic[] };

/** 宏展开入口：tokenize → 展开 → 产出文本 + 位置映射 + arraystretch 表。 */
export function expandLatex(source: string, budget?: LatexBudget): ExpandResult {
  const ns = new Namespace();
  installBuiltinMacros(ns);

  const ctx: ExpandContext = {
    ns,
    budget,
    chunks: [],
    positions: [],
    builtinOutput: new WeakSet(),
    controlWordTail: undefined,
    stretchMap: new Map(),
    expansions: 0,
    rootPos: null,
    end: source.length,
    groups: [],
  };

  try {
    run(tokenizeLatex(source), ctx);
  } catch (error) {
    if (error instanceof ExpandError) {
      return {
        ok: false,
        diagnostics: [{ type: error.type, position: error.position, message: error.message }],
      };
    }
    throw error;
  }

  return {
    ok: true,
    text: ctx.chunks.join(''),
    posMap: ctx.positions,
    stretchMap: ctx.stretchMap,
  };
}

/**
 * 展开主循环（迭代扫 token 流）。花括号组开/关本地作用域并原样输出；
 * \relax 零宽消费（D6）；预定义宏（numArgs=0）就地展开到调用处；
 * 其余一律直通。命令定义（\def 族等）与用户宏引用展开在后续段补。
 */
function run(tokens: GulletToken[], ctx: ExpandContext): void {
  let i = 0;
  while (i < tokens.length) {
    const tok = tokens[i];

    if (tok.kind === 'groupStart') {
      ctx.budget?.assertDepth(ctx.groups.length + 1, tok.pos);
      ctx.ns.beginGroup();
      ctx.groups.push('brace');
      emit(tok, ctx);
      i += 1;
      continue;
    }
    if (tok.kind === 'groupEnd') {
      const top = ctx.groups[ctx.groups.length - 1];
      if (top === 'begingroup') {
        // D1：`}` 不能关闭 `\begingroup` 作用域（KaTeX：Expected '\endgroup', got '}'）。
        throw new ExpandError('unexpected-close', tok.pos, 'unexpected } (expected \\endgroup)');
      }
      if (top === 'env') {
        // N1（防御性加固）：`}` 不能关闭环境作用域；栈空时仍交解析层，保持既有诊断。
        throw new ExpandError('unexpected-close', tok.pos, 'unexpected } (inside environment)');
      }
      ctx.ns.endGroup();
      ctx.groups.pop();
      emit(tok, ctx);
      i += 1;
      continue;
    }

    if (tok.kind === 'command') {
      const name = tok.raw.slice(1);
      if (name === 'begin') {
        recordMatrixStretch(tokens, i, ctx);
        // 架构裁定 3：环境体开本地宏作用域，\end 对应关闭（scopeMatrix 1）。
        ctx.budget?.assertDepth(ctx.groups.length + 1, tok.pos);
        ctx.ns.beginGroup();
        ctx.groups.push('env');
      }
      if (name === 'end') {
        const top = ctx.groups[ctx.groups.length - 1];
        if (top === 'begingroup') {
          // D1：`\end` 不能关闭 `\begingroup` 作用域（KaTeX：Expected '\endgroup', got '\end'）。
          throw new ExpandError('unexpected-close', tok.pos, 'unexpected \\end (expected \\endgroup)');
        }
        if (top === 'brace') {
          // N1（防御性加固）：`\end` 不能关闭花括号组；栈空时仍交解析层。
          throw new ExpandError('unexpected-close', tok.pos, 'unexpected \\end (unclosed group)');
        }
        ctx.ns.endGroup();
        ctx.groups.pop();
      }
      if (name === 'relax') {
        i += 1;
        continue;
      }
      if (name === 'begingroup') {
        ctx.budget?.assertDepth(ctx.groups.length + 1, tok.pos);
        ctx.ns.beginGroup();
        ctx.groups.push('begingroup');
        i += 1;
        continue;
      }
      if (name === 'endgroup') {
        if (ctx.groups.pop() !== 'begingroup') {
          throw new ExpandError('unexpected-close', tok.pos, 'unexpected \\endgroup');
        }
        ctx.ns.endGroup();
        i += 1;
        continue;
      }
      if (name === 'expandafter') {
        i = handleExpandafter(tokens, i, ctx);
        continue;
      }
      if (name === 'noexpand') {
        i = handleNoexpand(tokens, i, ctx);
        continue;
      }
      if (name === 'mathchoice') {
        i = handleMathchoice(tokens, i, ctx);
        continue;
      }
      if (name === 'long' || name === 'global' || isDefCommandName(name)) {
        i = handleMacroDefinition(tokens, i, ctx);
        continue;
      }
      if (name === 'let') {
        i = handleLet(tokens, i, ctx);
        continue;
      }
      if (name === 'futurelet') {
        i = handleFuturelet(tokens, i, ctx);
        continue;
      }
      if (isNewCommandName(name)) {
        i = handleNewCommand(tokens, i, ctx, name);
        continue;
      }
      const builtin = ctx.ns.get(name);
      if (builtin && builtin.builtin) {
        if (builtin.helper !== undefined) {
          i = expandBraketHelper(tok, builtin, ctx, tokens, i);
          continue;
        }
        if (builtin.numArgs > 0) {
          i = expandBuiltinWithArgs(tok, builtin, ctx, tokens, i);
          continue;
        }
        for (const b of builtin.tokens) {
          // 内建宏体位置相对字面量，按调用 token 重定位；钳制在源长度内，避免越界。
          emit(b, ctx, tok.pos + b.pos);
        }
        i += 1;
        continue;
      }
      if (builtin && !builtin.builtin) {
        if (builtin.numArgs === 0) {
          expandZeroArg(builtin, tok.pos, ctx, tok.pos);
          i += 1;
          continue;
        }
        i = expandWithArgs(tok, builtin, tok.pos, ctx, tokens, i);
        continue;
      }
      emit(tok, ctx);
      i += 1;
      continue;
    }

    emit(tok, ctx);
    i += 1;
  }

  if (ctx.groups.includes('begingroup')) {
    throw new ExpandError('unclosed-group', ctx.end, 'unclosed \\begingroup');
  }
}
