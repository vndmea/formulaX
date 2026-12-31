import { FRACTION_INFIX_COMMANDS } from '../../fraction';
import type { GulletToken } from './tokens';
import { commandName, isControlWord, isSpaceTok } from './tokens';
import type { ExpandContext } from './context';
import { guardExpansion } from './context';
import { getSpacing } from '../../spacing';
import { getBigOperator, getFunctionAtom } from '../../symbols';
import { getAccent, getOverUnder, getTextAccent } from '../../accents';
import { getFontEntry, isPmbCommand } from '../../font';
import { getText } from '../../text';
import { getDeclaration } from '../../declarations';
import { ExpandError } from './error';
import { isCasesFamily, isMatrixEnv } from '../../matrix-env';
import { isMultilineEnv } from '../../multiline-env';

/** 可展开原语名（M3 顶层 \noexpand 判据）：KaTeX 中 \expandafter/\noexpand 为宏，可展开。 */
const EXPANDABLE_PRIMITIVES: ReadonlySet<string> = new Set(['expandafter', 'noexpand']);

/**
 * 我们支持、但 KaTeX `functions` 标记 `primitive: true`（或 TeX 结构原语）的命令：
 * `\noexpand` 不消费，原样交回后续处理。`\mathchoice` 在 KaTeX 为 primitive 函数，
 * 因此 `\noexpand\mathchoice…` 应放行并由展开层取支（D3）。
 */
const NON_EXPANDABLE_COMMANDS: ReadonlySet<string> = new Set([
  'def', 'gdef', 'edef', 'xdef', 'global', 'long', 'let', 'futurelet', 'relax',
  'newcommand', 'renewcommand', 'providecommand', 'arraystretch',
  'begingroup', 'endgroup', 'mathchoice', 'left', 'right', 'middle', 'mathop',
  'limits', 'nolimits',
  'displaystyle', 'textstyle', 'scriptstyle', 'scriptscriptstyle',
  'mathbin', 'mathrel', 'mathord', 'mathopen', 'mathclose', 'mathpunct', 'mathinner',
]);

/**
 * 我们支持、且 KaTeX 视作宏或非 primitive 函数（`isExpandable` 为真）的解析层命令：
 * 分式族/根式/上下标组/函数名/颜色族，以及 `\begin`/`\end`（KaTeX environment 函数，非 primitive）。
 */
const EXPANDABLE_FUNCTION_COMMANDS: ReadonlySet<string> = new Set([
  'frac', 'dfrac', 'tfrac', 'binom', 'dbinom', 'tbinom', 'cfrac', 'genfrac', ...FRACTION_INFIX_COMMANDS,
  'sqrt', 'substack', 'operatorname', 'operatornamewithlimits', 'mod',
  'textcolor', 'color', 'colorbox', 'fcolorbox',
  'begin', 'end', '>', 'negmedspace', 'negthickspace', 'hspace',
]);

/**
 * 该 token 是否会被展开层继续展开（KaTeX `MacroExpander.isExpandable` 口径）：
 * 已定义宏（用户/预定义）、KaTeX 宏类原语，或解析层的非 primitive 函数族。
 * 符号、定界符、primitive 函数（`\mathchoice`/`\left`/样式类等）不可展开。
 * 偏差 L6：尺寸定界符（`\bigl`/`\Bigl`/`\biggl`/`\Biggl` 及右配对 `\bigr`/`\Bigr`/`\biggr`/`\Biggr`）
 * 在 KaTeX 为非 primitive 函数（会被 `\noexpand` 消费），但本引擎把 `(`…`)` 解析为配对组，
 * 零宽消费会破坏配对，故按不可展开处理（原样直出）。
 */
function isExpandableToken(tok: GulletToken, ctx: ExpandContext): boolean {
  if (tok.kind !== 'command') {
    return false;
  }
  const name = commandName(tok);
  if (ctx.ns.has(name) || EXPANDABLE_PRIMITIVES.has(name)) {
    return true;
  }
  if (NON_EXPANDABLE_COMMANDS.has(name)) {
    return false;
  }
  return (
    EXPANDABLE_FUNCTION_COMMANDS.has(name)
    || getSpacing(name) !== undefined
    || getFunctionAtom(name) !== undefined
    || getBigOperator(name) !== undefined
    || getAccent(name) !== undefined
    || getTextAccent(name) !== undefined
    || getOverUnder(name) !== undefined
    || getFontEntry(name) !== undefined
    || isPmbCommand(name)
    || (getText(name) !== undefined && !getText(name)?.bareArgument)
    || getDeclaration(name)?.kind === 'size'
  );
}

/** 零参宏的一次展开结果 token 列表；非零参宏/非宏返回 null（原样注入，L2）。 */
function singleTokenExpansion(tok: GulletToken, ctx: ExpandContext): GulletToken[] | null {
  if (tok.kind !== 'command') {
    return null;
  }
  const def = ctx.ns.get(commandName(tok));
  if (def === undefined || def.numArgs > 0) {
    return null;
  }
  guardExpansion(tok.pos, ctx);
  if (def.builtin) {
    // 预定义宏体位置相对字面量，按调用 token 位置重定位（与 run 内联展开同口径）；
    // 钳制在源长度内，避免越界。
    return def.tokens.map((b) => ({ kind: b.kind, raw: b.raw, pos: Math.min(tok.pos + b.pos, ctx.end) }));
  }
  return def.tokens;
}

/**
 * M2 `\expandafter`：读 A、B，对 B 做一次展开（仅零参宏），把 A 与 B 的展开结果
 * 重新注入 token 流。控制字后空白按 handleFuturelet 口径跳过。
 */
export function handleExpandafter(tokens: GulletToken[], i: number, ctx: ExpandContext): number {
  let j = i + 1;
  while (isSpaceTok(tokens[j])) {
    j += 1;
  }
  const first = tokens[j];
  if (first === undefined) {
    throw new ExpandError('invalid-macro-definition', ctx.end, 'expected two tokens after \\expandafter');
  }
  let k = j + 1;
  if (isControlWord(first)) {
    while (isSpaceTok(tokens[k])) {
      k += 1;
    }
  }
  const second = tokens[k];
  if (second === undefined) {
    throw new ExpandError('invalid-macro-definition', ctx.end, 'expected two tokens after \\expandafter');
  }
  const expanded = singleTokenExpansion(second, ctx);
  if (ctx.budget) {
    for (const token of expanded ?? [second]) ctx.budget.append(token.raw, second.pos);
  }
  const injected = expanded === null ? [first, second] : [first, ...expanded];
  tokens.splice(i, k - i + 1, ...injected);
  return i;
}

/**
 * M3 顶层 `\noexpand`：零宽。下一 token 可展开则按 KaTeX `treatAsRelax` 一并零宽消费；
 * 否则交回主循环原样处理（控制字后空白一并跳过）。
 */
export function handleNoexpand(tokens: GulletToken[], i: number, ctx: ExpandContext): number {
  let j = i + 1;
  while (isSpaceTok(tokens[j])) {
    j += 1;
  }
  const next = tokens[j];
  if (next === undefined) {
    throw new ExpandError('invalid-macro-definition', ctx.end, 'expected a token after \\noexpand');
  }
  return isExpandableToken(next, ctx) ? j + 1 : j;
}

/** 读一个花括号组的内容 token（不含花括号）；非 `{` 或 EOF 报诊断（M4 用）。 */
function readBracedGroupTokens(
  tokens: GulletToken[],
  i: number,
  ctx: ExpandContext,
): { group: GulletToken[]; index: number; openPos: number; closePos: number } {
  const start = tokens[i];
  if (start === undefined) {
    throw new ExpandError('unclosed-group', ctx.end, 'expected four braced groups after \\mathchoice');
  }
  if (start.kind !== 'groupStart') {
    throw new ExpandError('invalid-macro-definition', start.pos, 'expected a braced group after \\mathchoice');
  }
  const group: GulletToken[] = [];
  let depth = 1;
  let j = i + 1;
  while (j < tokens.length) {
    const t = tokens[j];
    if (t.kind === 'groupStart') {
      depth += 1;
    } else if (t.kind === 'groupEnd') {
      depth -= 1;
      if (depth === 0) {
        return { group, index: j + 1, openPos: start.pos, closePos: t.pos };
      }
    }
    group.push(t);
    j += 1;
  }
  throw new ExpandError('unclosed-group', ctx.end, 'unclosed group after \\mathchoice');
}

/**
 * M4 `\mathchoice{D}{T}{S}{SS}`：校验四个花括号组，恒取 D 支内容重入展开主循环；
 * 其余三组纯跳过、不展开、无副作用（L1，单一布局模式无 D/T/S/SS 上下文）。
 * D 支实参本身是一个组（D2）：用零宽哨兵 token 包成独立 `Namespace` 作用域，
 * 组内 `\def` 等赋值不泄漏到后续内容；哨兵 `raw` 为空，不向序列化输出花括号。
 */
export function handleMathchoice(tokens: GulletToken[], i: number, ctx: ExpandContext): number {
  let j = i + 1;
  const groups: GulletToken[][] = [];
  let openPos = tokens[i].pos;
  let closePos = tokens[i].pos;
  for (let g = 0; g < 4; g += 1) {
    while (isSpaceTok(tokens[j])) {
      j += 1;
    }
    const r = readBracedGroupTokens(tokens, j, ctx);
    groups.push(r.group);
    if (g === 0) {
      openPos = r.openPos;
      closePos = r.closePos;
    }
    j = r.index;
  }
  guardExpansion(tokens[i].pos, ctx);
  const scopeStart: GulletToken = { kind: 'groupStart', raw: '', pos: openPos };
  const scopeEnd: GulletToken = { kind: 'groupEnd', raw: '', pos: closePos };
  if (ctx.budget) {
    for (const token of groups[0]) ctx.budget.append(token.raw, openPos);
  }
  tokens.splice(i, j - i, scopeStart, ...groups[0], scopeEnd);
  return i;
}

/**
 * 遇 matrix/multiline 环境的 \begin，把当前 \arraystretch 值写到 stretchMap，key 为 \begin 源位置。
 * smallmatrix / cases 族 / substack 不入 stretchMap（行距固定）。
 */
export function recordMatrixStretch(tokens: GulletToken[], i: number, ctx: ExpandContext): void {
  const def = ctx.ns.get('arraystretch');
  if (def === undefined || !def.engineParam) {
    return;
  }
  let j = i + 1;
  while (j < tokens.length && isSpaceTok(tokens[j])) {
    j += 1;
  }
  if (j >= tokens.length || tokens[j].kind !== 'groupStart') {
    return;
  }
  j += 1;
  let envName = '';
  while (j < tokens.length && tokens[j].kind !== 'groupEnd') {
    if (tokens[j].kind === 'char') {
      envName += tokens[j].raw;
    }
    j += 1;
  }
  const name = envName;
  const stretchable = isMatrixEnv(name)
    ? !isCasesFamily(name) && name !== 'smallmatrix'
    : isMultilineEnv(name);
  if (!stretchable) {
    return;
  }
  const raw = def.tokens.map((tk) => tk.raw).join('').trim();
  const value = parseFloat(raw);
  if (value > 0) {
    ctx.stretchMap.set(tokens[i].pos, value);
  }
}
