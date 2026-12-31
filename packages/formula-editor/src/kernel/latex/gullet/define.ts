import type { GulletToken } from './tokens';
import { commandName, isControlWord, isDefCommandName, isSpaceTok } from './tokens';
import { getTextAccent } from '../../accents';
import type { ExpandContext } from './context';
import { ExpandError } from './error';
import { expandBodyTokens } from './expand';
import type { MacroDef } from './scope';

function isMacroTarget(token: GulletToken | undefined): boolean {
  return isControlWord(token) || (token?.kind === 'command' && getTextAccent(commandName(token)) !== undefined);
}

/**
 * 处理前缀链 + \def 家族定义（架构裁定 3：\gdef/\xdef/\global 全局，其余本地）。
 * 前缀（\global/\long）跳过空白后必须跟另一个前缀或定义命令，否则 invalid-macro-definition
 * @ 该 token（def.ts L78 同口径）。\global/\long 对称：按 OR 合并 global 标志。
 * edef/xdef 定义期展开计入守卫（D5）；\arraystretch 走 D4 严格校验（storeArraystretch）。
 */
export function handleMacroDefinition(tokens: GulletToken[], i: number, ctx: ExpandContext): number {
  let global = false;
  for (;;) {
    while (i < tokens.length && isSpaceTok(tokens[i])) {
      i += 1;
    }
    const t = tokens[i];
    if (t === undefined) {
      throw new ExpandError('invalid-macro-definition', ctx.end, 'macro prefix must be followed by a definition');
    }
    const name = t.kind === 'command' ? commandName(t) : '';
    if (name === 'global') {
      global = true;
      i += 1;
      continue;
    }
    if (name === 'long') {
      i += 1;
      continue;
    }
    if (isDefCommandName(name)) {
      if (name === 'gdef' || name === 'xdef') {
        global = true;
      }
      const head = readDefHead(tokens, i + 1, ctx);
      const body = readDefBody(tokens, head.i, head.numArgs, ctx);
      let bodyToks = body.body;
      if (name === 'edef' || name === 'xdef') {
        bodyToks = expandBodyTokens(bodyToks, t.pos, ctx);
      }
      if (head.name === 'arraystretch') {
        storeArraystretch(bodyToks, ctx, global);
      } else {
        ctx.ns.set(head.name, { tokens: bodyToks, numArgs: head.numArgs }, global);
      }
      return body.index;
    }
    throw new ExpandError('invalid-macro-definition', t.pos, 'macro prefix must be followed by a definition');
  }
}

/** 读定义头：控制字名（D2）+ 参数文本（D5 连续 #1..#N）。返回体 { 前的位置。 */
function readDefHead(
  tokens: GulletToken[],
  i: number,
  ctx: ExpandContext,
): { i: number; name: string; numArgs: number } {
  while (i < tokens.length && isSpaceTok(tokens[i])) {
    i += 1;
  }
  const nameTok = tokens[i];
  if (!isMacroTarget(nameTok)) {
    const pos = nameTok !== undefined ? nameTok.pos : ctx.end;
    throw new ExpandError('invalid-macro-definition', pos, 'expected a control-word macro name');
  }
  const name = commandName(nameTok);
  i += 1;
  while (i < tokens.length && isSpaceTok(tokens[i])) {
    i += 1;
  }

  let numArgs = 0;
  while (i < tokens.length && tokens[i].kind !== 'groupStart') {
    const t = tokens[i];
    if (t.kind !== 'arg') {
      throw new ExpandError('invalid-macro-definition', t.pos, 'delimited parameters are not supported');
    }
    numArgs += 1;
    const n = Number(t.raw.slice(1));
    if (n !== numArgs || n > 9) {
      throw new ExpandError('invalid-macro-definition', t.pos, 'parameters must be numbered #1..#9 in order');
    }
    i += 1;
  }
  if (i >= tokens.length) {
    throw new ExpandError('invalid-macro-definition', ctx.end, 'expected { to start the macro body');
  }
  return { i, name, numArgs };
}

/** 读定义体（配对花括号内）：#N 引用保留、## 折叠（D1）、孤立 # 报 incomplete placeholder。 */
function readDefBody(
  tokens: GulletToken[],
  i: number,
  numArgs: number,
  ctx: ExpandContext,
): { index: number; body: GulletToken[] } {
  i += 1; // 跳过 {
  const body: GulletToken[] = [];
  let depth = 1;
  while (i < tokens.length && depth > 0) {
    const t = tokens[i];
    if (t.kind === 'groupStart') {
      depth += 1;
      body.push(t);
      i += 1;
      continue;
    }
    if (t.kind === 'groupEnd') {
      depth -= 1;
      if (depth === 0) {
        i += 1;
        break;
      }
      body.push(t);
      i += 1;
      continue;
    }
    if (t.kind === 'hash') {
      const next = tokens[i + 1];
      if (next !== undefined && next.kind === 'hash') {
        if (numArgs >= 1) {
          body.push({ kind: 'char', raw: '#', pos: next.pos });
        } else {
          body.push(t, next);
        }
        i += 2;
        continue;
      }
      throw new ExpandError('invalid-macro-definition', t.pos, 'incomplete placeholder in macro definition');
    }
    body.push(t);
    i += 1;
  }
  if (depth > 0) {
    throw new ExpandError('invalid-macro-definition', ctx.end, 'expected } to close the macro body');
  }
  return { index: i, body };
}

/** \let/\futurelet 别名目标：RHS 是已定义宏则复制其定义，否则按该 token 自身 0 参别名。 */
function resolveAliasDef(tok: GulletToken, ctx: ExpandContext): MacroDef {
  if (tok.kind === 'command') {
    const rdef = ctx.ns.get(commandName(tok));
    if (rdef) {
      return rdef;
    }
  }
  return { tokens: [tok], numArgs: 0 };
}

/** 读控制字目标名（\let/\futurelet 共用），跳前导空白；非控制字报 invalid-macro-definition @ 该 token。 */
function readTargetName(tokens: GulletToken[], i: number, ctx: ExpandContext): { name: string; index: number } {
  while (i < tokens.length && isSpaceTok(tokens[i])) {
    i += 1;
  }
  const t = tokens[i];
  if (!isMacroTarget(t)) {
    const pos = t !== undefined ? t.pos : ctx.end;
    throw new ExpandError('invalid-macro-definition', pos, 'expected a control-word macro name');
  }
  return { name: commandName(t), index: i + 1 };
}

/** \let\cs=token：吞可选 = 与一个空白；\cs 别名 RHS（复制定义或按 token 自身）。本地作用域。 */
export function handleLet(tokens: GulletToken[], i: number, ctx: ExpandContext): number {
  const target = readTargetName(tokens, i + 1, ctx);
  i = target.index;
  while (i < tokens.length && isSpaceTok(tokens[i])) {
    i += 1;
  }
  if (i < tokens.length && tokens[i].kind === 'char' && tokens[i].raw === '=') {
    i += 1;
    while (i < tokens.length && isSpaceTok(tokens[i])) {
      i += 1;
    }
  }
  const rhs = tokens[i];
  if (rhs === undefined) {
    throw new ExpandError('invalid-macro-definition', ctx.end, 'expected an alias token after \\let');
  }
  ctx.ns.set(target.name, resolveAliasDef(rhs, ctx), false);
  return i + 1;
}

/** \futurelet\cs t1 t2：\cs 别名 t2（第三 token），t1、t2 按序回推（D3）。 */
export function handleFuturelet(tokens: GulletToken[], i: number, ctx: ExpandContext): number {
  const target = readTargetName(tokens, i + 1, ctx);
  let j = target.index;
  while (j < tokens.length && isSpaceTok(tokens[j])) {
    j += 1;
  }
  const middle = tokens[j];
  if (middle === undefined) {
    throw new ExpandError('invalid-macro-definition', ctx.end, 'expected two tokens after \\futurelet');
  }
  const middleIdx = j;
  j += 1;
  while (j < tokens.length && isSpaceTok(tokens[j])) {
    j += 1;
  }
  const third = tokens[j];
  if (third === undefined) {
    throw new ExpandError('invalid-macro-definition', ctx.end, 'expected two tokens after \\futurelet');
  }
  ctx.ns.set(target.name, resolveAliasDef(third, ctx), false);
  return middleIdx;
}

/** \newcommand 族检测。 */
export function isNewCommandName(name: string): boolean {
  return name === 'newcommand' || name === 'renewcommand' || name === 'providecommand';
}

/** 读 \newcommand 族名字：控制字或花括号包裹 { \cs }（braced 形式）。返回 name、位置与索引。 */
function readNewCommandName(tokens: GulletToken[], i: number, ctx: ExpandContext): { name: string; index: number; namePos: number } {
  while (i < tokens.length && isSpaceTok(tokens[i])) {
    i += 1;
  }
  if (i < tokens.length && tokens[i].kind === 'groupStart') {
    i += 1;
    while (i < tokens.length && isSpaceTok(tokens[i])) {
      i += 1;
    }
    const cs = tokens[i];
    if (!isMacroTarget(cs)) {
      const pos = cs !== undefined ? cs.pos : ctx.end;
      throw new ExpandError('invalid-macro-definition', pos, 'expected a control-word macro name');
    }
    const name = commandName(cs);
    const namePos = cs !== undefined ? cs.pos : ctx.end;
    i += 1;
    while (i < tokens.length && isSpaceTok(tokens[i])) {
      i += 1;
    }
    if (i >= tokens.length || tokens[i].kind !== 'groupEnd') {
      throw new ExpandError('invalid-macro-definition', ctx.end, 'expected } after braced macro name');
    }
    return { name, index: i + 1, namePos };
  }
  const t = tokens[i];
  if (!isMacroTarget(t)) {
    const pos = t !== undefined ? t.pos : ctx.end;
    throw new ExpandError('invalid-macro-definition', pos, 'expected a control-word macro name');
  }
  return { name: commandName(t), index: i + 1, namePos: t !== undefined ? t.pos : ctx.end };
}

/** 读可选 [n]（D8：0..9 单数字，其余 invalid-macro-definition @ 括号内首个 token）。 */
function readOptionalArgCount(tokens: GulletToken[], i: number, ctx: ExpandContext): { numArgs: number; index: number } {
  while (i < tokens.length && isSpaceTok(tokens[i])) {
    i += 1;
  }
  if (i >= tokens.length || !(tokens[i].kind === 'char' && tokens[i].raw === '[')) {
    return { numArgs: 0, index: i };
  }
  i += 1; // 跳过 [
  let numStr = '';
  let numPos = ctx.end;
  while (i < tokens.length && !(tokens[i].kind === 'char' && tokens[i].raw === ']')) {
    if (numStr.length === 0) {
      numPos = tokens[i].pos;
    }
    numStr += tokens[i].raw;
    i += 1;
  }
  if (i >= tokens.length) {
    throw new ExpandError('invalid-macro-definition', numPos, 'expected ] after argument count');
  }
  i += 1; // 跳过 ]
  if (!/^[0-9]$/.test(numStr)) {
    throw new ExpandError('invalid-macro-definition', numPos, 'argument count must be 0..9');
  }
  return { numArgs: Number(numStr), index: i };
}

/** \newcommand/\renewcommand/\providecommand：读名（braced/控制字）+ existsOK/skipIfExists + 可选 [n]（D8）+ 体。 */
export function handleNewCommand(tokens: GulletToken[], i: number, ctx: ExpandContext, kind: string): number {
  const head = readNewCommandName(tokens, i + 1, ctx);
  const exists = ctx.ns.has(head.name);
  if (kind === 'newcommand' && exists) {
    throw new ExpandError('invalid-macro-definition', head.namePos, '\\newcommand redefinition is not allowed');
  }
  if (kind === 'renewcommand' && !exists) {
    throw new ExpandError('invalid-macro-definition', head.namePos, '\\renewcommand requires an existing macro');
  }
  const argSpec = readOptionalArgCount(tokens, head.index, ctx);
  let j = argSpec.index;
  while (j < tokens.length && isSpaceTok(tokens[j])) {
    j += 1;
  }
  if (j >= tokens.length || tokens[j].kind !== 'groupStart') {
    throw new ExpandError('invalid-macro-definition', ctx.end, 'expected { to start the macro body');
  }
  const body = readDefBody(tokens, j, argSpec.numArgs, ctx);
  if (!(kind === 'providecommand' && exists)) {
    ctx.ns.set(head.name, { tokens: body.body, numArgs: argSpec.numArgs }, false);
  }
  return body.index;
}

/** D4：\def\arraystretch{V} —— 严格十进制 [0-9]+(\.[0-9]+)?（trim 后），拒 0/负/尾随文本；诊断 @ 值 token。 */
function storeArraystretch(bodyToks: GulletToken[], ctx: ExpandContext, global: boolean): void {
  const first = bodyToks[0];
  const pos = first !== undefined ? first.pos : ctx.end;
  const raw = bodyToks.map((tk) => tk.raw).join('').trim();
  const value = parseFloat(raw);
  if (!/^[0-9]+(\.[0-9]+)?$/.test(raw) || !(value > 0)) {
    throw new ExpandError('invalid-macro-definition', pos, '\\arraystretch must be a positive decimal');
  }
  ctx.ns.set('arraystretch', { tokens: bodyToks, numArgs: 0, engineParam: true }, global);
}
