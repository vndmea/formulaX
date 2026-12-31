import type { GulletToken } from './tokens';
import { commandName, isSpaceTok, readArg, tokenizeLatex } from './tokens';
import type { ExpandContext } from './context';
import { guardExpansion } from './context';
import type { BraketHelperKind, MacroDef } from './scope';

/* ---------------------------------------------------------------------------
 * T5-B2：`\Braket` / `\Set` / `\set` 专用展开助手（KaTeX v0.19.1 `macros.ts:925-976`）
 * 三者在 KaTeX 是 JS 函数宏：读实参后按分隔竖线改写 token 流，字符串宏表表达不了。
 * 展开结果直接拼回主 token 流，由主循环继续处理（`\left`/`\middle` 由 B1 解析）。
 * ------------------------------------------------------------------------- */

/**
 * 定界符命令（守卫 (b)，派单 §7 纠偏 2）：跳过全部空白后紧随的 1 个 token 是定界符实参，
 * 不得当作分隔竖线替换（`\Braket{\left|x\right|}` 的两根内层竖线必须保留）。
 * 空白须逐个跳过、全部保留：与 parse 层 `skipWhitespace` 同口径，`\left  |` 的第二个空格
 * 若被当成定界符，真正的 `|` 就会被误改写（预审 40cb4e60 第 1 条）。
 */
const DELIMITER_ARG_COMMANDS: ReadonlySet<string> = new Set([
  'left', 'right', 'middle',
  'big', 'Big', 'bigg', 'Bigg',
  'bigl', 'Bigl', 'biggl', 'Biggl',
  'bigr', 'Bigr', 'biggr', 'Biggr',
  'bigm', 'Bigm', 'biggm', 'Biggm',
]);

/** 把字面量切成 token 并统一重定位到 pos（合成 token 的源坐标）。 */
function tokensAt(literal: string, pos: number): GulletToken[] {
  return tokenizeLatex(literal).map((t) => ({ kind: t.kind, raw: t.raw, pos }));
}

/** 该 token 是否是字面 `|`。 */
function isBarTok(tok: GulletToken | undefined): boolean {
  return tok !== undefined && tok.kind === 'char' && tok.raw === '|';
}

/** 该 token 是否是命令 `\|`（控制符号）。 */
function isVertCommandTok(tok: GulletToken | undefined): boolean {
  return tok !== undefined && tok.kind === 'command' && tok.raw === '\\|';
}

/**
 * helper 名 → 助手种类：按**活动宏定义**解析，`\let\BB=\Braket` 这类别名一并生效
 * （`\let` 复制定义时带 helper）；重定义遮蔽内置 helper 时按用户定义处理。
 * `\bra@ket`/`\bra@set` 不登记，故不在表内。
 */
function activeHelperKindOf(name: string, ctx: ExpandContext): BraketHelperKind | undefined {
  const def = ctx.ns.get(name);
  return def !== undefined && def.helper !== undefined ? def.helper : undefined;
}

/** 生成一次 helper 的完整展开（外层定界符 + 改写实参 + 收尾定界符）并追加到 out。 */
function emitHelper(
  kind: BraketHelperKind,
  arg: GulletToken[],
  base: number,
  append: (...tokens: GulletToken[]) => void,
  ctx: ExpandContext,
): void {
  // 控制字后若紧跟字母会被读成更长的控制字（`\langlea`），故左定界符尾部留一个空格。
  if (kind === 'braket') {
    append(...tokensAt('\\left\\langle ', base));
  } else if (kind === 'set') {
    append(...tokensAt('\\left\\{\\:', base));
  } else {
    append(...tokensAt('\\{\\,', base));
  }
  scanBraketArg(arg, kind, append, ctx);
  if (kind === 'braket') {
    append(...tokensAt('\\right\\rangle', base));
  } else if (kind === 'set') {
    append(...tokensAt('\\:\\right\\}', base));
  } else {
    append(...tokensAt('\\,\\}', base));
  }
}

/**
 * 按 helper 规则扫描实参，把改写结果追加到 out。
 * 规则逐条对应派单 §1 表与 §7.1 实测：
 * - braket：所有 `|`、`\|`、`||`、`\|\|` 都合并成一个 `\,\middle\vert\,`；
 * - set（`\Set`）：仅首个命中；`||` 合并为 `\;\middle\Vert\;`，单个 `\|` 也变 `\Vert` 但只吃一个，
 *   单个 `|` 变 `\;\middle\vert\;`；
 * - smallset（`\set`）：仅首个字面 `|` 变 `\mid`；`||` 不合并；`\|` 不处理。
 * 嵌套 helper（含 `\let` 别名）就地展开并计入展开计数（预审 40cb4e60 第 2、3 条）。
 */
function scanBraketArg(
  source: GulletToken[],
  helper: BraketHelperKind,
  append: (...tokens: GulletToken[]) => void,
  ctx: ExpandContext,
): void {
  let replaced = false;
  for (let k = 0; k < source.length; k += 1) {
    const tok = source[k];
    if (tok.kind === 'command') {
      const name = commandName(tok);
      const nestedKind = activeHelperKindOf(name, ctx);
      if (nestedKind !== undefined) {
        // 守卫 (a)：嵌套 helper 就地展开成自己的定界符结构，外层不再扫描其内部
        // （外层 one=true 若先吃掉内层首个竖线就会算错）。不加花括号，避免多出组节点。
        // 与顶层展开共用同一计数器：1001 次 helper 展开即 macro-expansion-limit。
        guardExpansion(tok.pos, ctx);
        const nested = readArg(source, k + 1);
        if (ctx.budget) {
          ctx.budget.withinDepth(tok.pos, () => emitHelper(nestedKind, nested.arg, tok.pos, append, ctx));
        } else {
          emitHelper(nestedKind, nested.arg, tok.pos, append, ctx);
        }
        k = nested.index - 1;
        continue;
      }
      if (DELIMITER_ARG_COMMANDS.has(name)) {
        // 守卫 (b)：命令本体 + 全部空白 + 紧随的 1 个定界符 token 原样保留。
        append(tok);
        let m = k + 1;
        while (m < source.length && isSpaceTok(source[m])) {
          append(source[m]);
          m += 1;
        }
        if (m < source.length) {
          append(source[m]);
          k = m;
        }
        continue;
      }
    }

    const isBar = isBarTok(tok);
    const isVertBar = isVertCommandTok(tok);
    if (!isBar && !isVertBar) {
      append(tok);
      continue;
    }

    const adjacent = source[k + 1];
    const paired = isBar ? isBarTok(adjacent) : isVertCommandTok(adjacent);

    if (helper === 'braket') {
      // professor 裁定 B2-03：只合并相邻**字面** `|`；两个 `\|` 命令各自出一个 middle。
      // KaTeX v0.19.1 实测（`<mo>` 计数）：| 1、|| 1、||| 2、\| 1、\|| 2、|\| 2、\|\| 2。
      append(...tokensAt('\\,\\middle\\vert\\,', tok.pos));
      if (isBar && isBarTok(adjacent)) {
        k += 1;
      }
      continue;
    }
    if (replaced) {
      append(tok);
      continue;
    }
    if (helper === 'smallset') {
      if (!isBar) {
        append(tok);
        continue;
      }
      replaced = true;
      append(...tokensAt('\\mid ', tok.pos));
      continue;
    }
    // `\Set`：仅首个命中。
    replaced = true;
    if (isBar && paired) {
      append(...tokensAt('\\;\\middle\\Vert\\;', tok.pos));
      k += 1;
    } else if (isBar) {
      append(...tokensAt('\\;\\middle\\vert\\;', tok.pos));
    } else {
      // 单个 `\|` 变 `\Vert` 但只消费一个：后续 `\|` 按普通 ∥ 保留（§7.1 实测）。
      append(...tokensAt('\\;\\middle\\Vert\\;', tok.pos));
    }
  }
}

/**
 * 展开 `\Braket{…}` / `\Set{…}` / `\set{…}`：拼出 `左定界符 + 改写实参 + 右定界符`
 * 的新 token 段替换调用，返回同一索引让主循环继续（不前进，避免跳过新 token）。
 * 外层定界符沿用 KaTeX 表里的间距：braket `\left\langle…\right\rangle`、
 * `\Set` `\left\{\:…\:\right\}`、`\set` `\{\,…\,\}`（普通花括号，不伸缩）。
 */
export function expandBraketHelper(
  refTok: GulletToken,
  def: MacroDef,
  ctx: ExpandContext,
  tokens: GulletToken[],
  i: number,
): number {
  guardExpansion(refTok.pos, ctx);
  const helper = def.helper as BraketHelperKind;
  const read = readArg(tokens, i + 1);
  const out: GulletToken[] = [];
  const append = (...items: GulletToken[]) => {
    if (ctx.budget) {
      for (const token of items) ctx.budget.append(token.raw, refTok.pos);
    }
    out.push(...items);
  };
  emitHelper(helper, read.arg, refTok.pos, append, ctx);
  tokens.splice(i, read.index - i, ...out);
  return i;
}
