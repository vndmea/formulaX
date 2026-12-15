import { describe, expect, it } from 'vitest';
import { parseLatex, serializeFormulaDoc } from '../src/index';
import { getSymbol } from '../src/kernel/symbols';
import type { FormulaDoc, FormulaNode, FormulaRow } from '../src/index';

/**
 * T5-B2（`\Braket` / `\Set` / `\set`，KaTeX v0.19.1 `macros.ts:925-976` braketHelper）。
 *
 * 派单 §1 表 + §7.1 oracle 是唯一真值来源：
 * - `\Braket{…}`：实参内每根分隔竖线都变成**一个** `\,\middle\vert\,`；仅相邻**字面** `|`
 *   合并成一个（`||` → 1），两个 `\|` 命令各出一个（`\|\|` → 2，KaTeX v0.19.1 实测，
 *   professor 2026-12-15 裁定 B2-03）；
 * - `\Set{…}`：只改**首个**；`||` 合并为 `\;\middle\Vert\;`，单个 `\|` 也变 `\Vert` 但只吃一个，
 *   单个 `|` 变 `\;\middle\vert\;`，其后竖线保持普通；
 * - `\set{…}`：只改首个字面 `|` 为 `\mid`（关系符、不可伸缩），`||` 不合并、`\|` 不处理。
 *
 * `\set` 的类差异取自 KaTeX v0.19.1 MathML 实测（2026-12-15 补跑）：`\set{a|b|c}` →
 * `<mo>∣</mo>`（关系符）+ `<mi mathvariant="normal">∣</mi>`（普通 ord），花括号
 * `<mo stretchy="false">{</mo>` 不可伸缩；`\set{\set{a|b}|c}` 内外两处都是关系符。
 *
 * 守卫（派单 §7 两条纠偏）：
 * (a) 嵌套 helper 就地展开，外层不扫其内部（否则 `\Set{\Set{a|b}|c}` 的外层 one 会误吞内层首个 `|`）；
 * (b) `\left`/`\right`/`\middle`/16 条 `\big*` 后紧跟的定界符实参不当作分隔竖线。
 *
 * `\bra@ket`/`\bra@set` 不登记：用户直接写固定报 `invalid-character`（派单 §6 第 3 条，
 * professor 2026-12-15 裁定口径）。
 */

function mustParse(source: string): FormulaDoc {
  const result = parseLatex(source);
  if (!result.ok) {
    throw new Error('expected parse to succeed: ' + source + ' ' + JSON.stringify(result.diagnostics));
  }
  return result.doc;
}

function mustFail(source: string): { type: string; position: number; message: string } {
  const result = parseLatex(source);
  if (result.ok) {
    throw new Error('expected parse to fail: ' + source);
  }
  return result.diagnostics[0];
}

/** 深度优先收集指定类型的节点。 */
function collect(node: FormulaRow, type: string, out: FormulaNode[] = []): FormulaNode[] {
  for (const child of node.children) {
    if (child.type === type) {
      out.push(child);
    }
    for (const key of ['body', 'base'] as const) {
      const value = (child as unknown as Record<string, unknown>)[key];
      if (value && typeof value === 'object' && (value as FormulaRow).type === 'row') {
        collect(value as FormulaRow, type, out);
      }
    }
    for (const key of ['numerator', 'denominator', 'superscript', 'subscript'] as const) {
      const value = (child as unknown as Record<string, unknown>)[key];
      if (value && typeof value === 'object') {
        collect(value as FormulaRow, type, out);
      }
    }
    const rows = (child as unknown as Record<string, unknown>).rows;
    if (Array.isArray(rows)) {
      for (const cell of rows as Array<{ cells?: FormulaRow[] }>) {
        for (const cellRow of cell.cells ?? []) {
          collect(cellRow, type, out);
        }
      }
    }
  }
  return out;
}

/** 解析后序列化，并验证再解析再序列化逐字一致。 */
function roundTrip(source: string): string {
  const first = serializeFormulaDoc(mustParse(source));
  const second = serializeFormulaDoc(mustParse(first));
  expect(second).toBe(first);
  return first;
}

function middles(source: string): string[] {
  return collect(mustParse(source).root, 'middle').map((n) => (n as unknown as { delimiter: '|' }).delimiter
    ?? (n as unknown as { delimiter: string }).delimiter);
}

describe('T5-B2 \\Braket', () => {
  it('replaces a single bar with one thin middle', () => {
    const latex = roundTrip('\\Braket{a|b}');
    expect(latex).toBe('\\left\\langle a\\,\\middle\\vert\\,b\\right\\rangle');
    expect(middles('\\Braket{a|b}')).toHaveLength(1);
  });

  it('replaces every bar with its own middle', () => {
    const latex = roundTrip('\\Braket{a|b|c}');
    expect(latex).toBe('\\left\\langle a\\,\\middle\\vert\\,b\\,\\middle\\vert\\,c\\right\\rangle');
    expect(middles('\\Braket{a|b|c}')).toHaveLength(2);
  });

  it('merges only adjacent literal bars, counting every other bar form separately (B2-03)', () => {
    // KaTeX v0.19.1 `<mo>` 实测（macros.ts:925-976 + gullet `midMacro(false)` 前瞻）：
    // | 1、|| 1、||| 2、\| 1、\|| 2、|\| 2、\|\| 2。`midMacro(false)` 只在「字面 `|` 且下一个
    // token 文本也是 `|`」时合并；`\|` 走 `midMacro(true)` 直接产出 middleDouble、不参与合并。
    const expected: ReadonlyArray<readonly [string, number]> = [
      ['|', 1],
      ['||', 1],
      ['|||', 2],
      ['\\|', 1],
      ['\\||', 2],
      ['|\\|', 2],
      ['\\|\\|', 2],
    ];
    for (const [bars, count] of expected) {
      const latex = roundTrip('\\Braket{a' + bars + 'b}');
      expect(middles(latex), bars).toHaveLength(count);
    }
    expect(roundTrip('\\Braket{a||b}')).toBe('\\left\\langle a\\,\\middle\\vert\\,b\\right\\rangle');
    expect(roundTrip('\\Braket{a\\|\\|b}')).toBe('\\left\\langle a\\,\\middle\\vert\\,\\,\\middle\\vert\\,b\\right\\rangle');
  });

  it('replaces a bar inside a nested brace group', () => {
    expect(roundTrip('\\Braket{a{b|c}d}')).toBe('\\left\\langle a{b\\,\\middle\\vert\\,c}d\\right\\rangle');
  });

  it('reaches a bar inside a fraction argument', () => {
    const latex = roundTrip('\\Braket{\\frac{a|b}{2}}');
    expect(latex).toBe('\\left\\langle\\frac{a\\,\\middle\\vert\\,b}{2}\\right\\rangle');
    expect(middles(latex)).toHaveLength(1);
  });

  it('keeps inner stretchy delimiters (guard b)', () => {
    const latex = roundTrip('\\Braket{\\left|x\\right| | y}');
    expect(latex).toBe('\\left\\langle\\left|x\\right|\\,\\middle\\vert\\,y\\right\\rangle');
    expect(middles(latex)).toHaveLength(1);
  });

  it('skips every whitespace token after \\left (guard b, pre-review 40cb4e60)', () => {
    // 预审第 1 条：原实现只越过一个空白 token，第二个空格被当成定界符、真正的 `|` 被误改写。
    const expected = '\\left\\langle\\left|x\\right|\\,\\middle\\vert\\,y\\right\\rangle';
    expect(roundTrip('\\Braket{\\left  |x\\right| | y}')).toBe(expected);
    expect(roundTrip('\\Braket{\\left\t|x\\right| | y}')).toBe(expected);
    expect(roundTrip('\\Braket{\\left\n|x\\right| | y}')).toBe(expected);
    expect(middles(expected)).toHaveLength(1);
  });

  it('expands a nested \\Braket per instance (guard a)', () => {
    const latex = roundTrip('\\Braket{\\Braket{a|b}|c}');
    expect(latex).toBe('\\left\\langle\\left\\langle a\\,\\middle\\vert\\,b\\right\\rangle\\,\\middle\\vert\\,c\\right\\rangle');
    expect(middles(latex)).toHaveLength(2);
  });

  it('accepts a single-token argument', () => {
    expect(roundTrip('\\Braket a')).toBe('\\left\\langle a\\right\\rangle');
  });
});

describe('T5-B2 \\Set', () => {
  it('replaces only the first bar', () => {
    const latex = roundTrip('\\Set{a|b|c}');
    expect(latex).toBe('\\left\\{\\:a\\;\\middle\\vert\\;b|c\\:\\right\\}');
    expect(middles(latex)).toHaveLength(1);
  });

  it('uses \\Vert for a single \\| and leaves a following \\| ordinary', () => {
    expect(roundTrip('\\Set{a\\|b}')).toBe('\\left\\{\\:a\\;\\middle\\Vert\\;b\\:\\right\\}');
    expect(roundTrip('\\Set{a\\|\\|b}')).toBe('\\left\\{\\:a\\;\\middle\\Vert\\;\\|b\\:\\right\\}');
    expect(middles('\\Set{a\\|\\|b}')).toHaveLength(1);
  });

  it('merges a literal double bar into one \\Vert', () => {
    const latex = roundTrip('\\Set{a||b}');
    expect(latex).toBe('\\left\\{\\:a\\;\\middle\\Vert\\;b\\:\\right\\}');
    expect(middles(latex)).toHaveLength(1);
  });

  it('replaces a bar inside a nested brace group', () => {
    expect(roundTrip('\\Set{a{b|c}d}')).toBe('\\left\\{\\:a{b\\;\\middle\\vert\\;c}d\\:\\right\\}');
  });

  it('expands nested \\Set and \\Braket without letting the outer one steal the inner bar', () => {
    const nestedSet = roundTrip('\\Set{\\Set{a|b}|c}');
    expect(nestedSet).toBe('\\left\\{\\:\\left\\{\\:a\\;\\middle\\vert\\;b\\:\\right\\}\\;\\middle\\vert\\;c\\:\\right\\}');
    expect(middles(nestedSet)).toHaveLength(2);

    const nestedBraket = roundTrip('\\Set{\\Braket{a|b}|c}');
    expect(nestedBraket).toBe('\\left\\{\\:\\left\\langle a\\,\\middle\\vert\\,b\\right\\rangle\\;\\middle\\vert\\;c\\:\\right\\}');
    expect(middles(nestedBraket)).toHaveLength(2);
  });

  it('uses stretchy outer braces', () => {
    const root = mustParse('\\Set{x|x>0}').root;
    const group = root.children.find((node) => node.type === 'delimiters');
    expect(group).toBeDefined();
    expect((group as unknown as { stretchy: boolean }).stretchy).toBe(true);
  });

  it('resolves a \\let alias of a helper on the nested path (pre-review 40cb4e60)', () => {
    // 预审第 3 条：`\let` 复制定义时带 helper，嵌套扫描须按活动宏定义解析，
    // 否则外层 `\Set` 会误吞内层首个 `|`（内层 spacing 错成 `\;`、外层竖线反而不改）。
    const aliased = roundTrip('\\let\\BB=\\Braket \\Set{\\BB{a|b}|c}');
    expect(aliased).toBe('\\left\\{\\:\\left\\langle a\\,\\middle\\vert\\,b\\right\\rangle\\;\\middle\\vert\\;c\\:\\right\\}');
    expect(middles(aliased)).toHaveLength(2);

    const aliasedBraket = roundTrip('\\let\\BB=\\Braket \\Braket{\\BB{a|b}|c}');
    expect(aliasedBraket).toBe('\\left\\langle\\left\\langle a\\,\\middle\\vert\\,b\\right\\rangle\\,\\middle\\vert\\,c\\right\\rangle');
    expect(middles(aliasedBraket)).toHaveLength(2);
  });

  it('keeps \\let order and brace scoping while rewriting bars (§7.6)', () => {
    // 预审 782577e1：实参扫描不得提前执行 `\let`（曾试过，别名被提前写进活动命名空间，
    // 导致左侧 `\BB` 也被改成新值、花括号内的声明泄漏到外层）。现在声明留给主循环按序执行。
    expect(roundTrip('\\let\\BB=x \\set{\\BB|\\let\\BB=y \\BB}')).toBe('\\{\\,x\\mid y\\,\\}');
    expect(roundTrip('\\let\\BB=x \\set{{\\let\\BB=y \\BB}|z}\\BB')).toBe('\\{\\,{y}\\mid z\\,\\}x');
  });

  it('leaves a helper alias declared inside the argument as a known limitation (§7.6)', () => {
    // 已知限制（不修，随长尾宏兼容项）：实参内声明带参 helper 别名时，扫描先把 RHS 的
    // `\Braket` 当嵌套 helper 展开并吃掉紧随的 `\BB`，别名体变成被改写的 `\left`。
    // KaTeX v0.19.1 同样不支持该形态（`Undefined control sequence: \BB`）。
    for (const [source, position] of [
      ['\\Set{\\let\\BB=\\Braket \\BB{a|b}|c}', 13],
      ['\\Braket{\\let\\BB=\\Set \\BB{a|b}|c}', 16],
    ] as ReadonlyArray<readonly [string, number]>) {
      const failure = mustFail(source);
      expect(failure.type, source).toBe('invalid-character');
      expect(failure.position, source).toBe(position);
    }
  });
});

describe('T5-B2 \\set', () => {
  it('replaces only the first literal bar with \\mid', () => {
    const latex = roundTrip('\\set{a|b|c}');
    expect(latex).toBe('\\{\\,a\\mid b|c\\,\\}');
    expect(middles(latex)).toHaveLength(0);
    expect(collect(mustParse(latex).root, 'symbol').filter(
      (node) => (node as unknown as { command?: string }).command === 'mid',
    )).toHaveLength(1);
  });

  it('does not merge || and leaves \\| untouched (§7.1 oracle)', () => {
    // `\mid` 后接非字母不加分隔空格，与 `\Set` 里的 `\middle` 同一序列化口径。
    expect(roundTrip('\\set{a||b}')).toBe('\\{\\,a\\mid|b\\,\\}');
    expect(roundTrip('\\set{a\\|b}')).toBe('\\{\\,a\\|b\\,\\}');
  });

  it('replaces a bar inside a nested brace group', () => {
    expect(roundTrip('\\set{a{b|c}d}')).toBe('\\{\\,a{b\\mid c}d\\,\\}');
  });

  it('uses plain braces, not stretchy delimiters', () => {
    const root = mustParse('\\set{a|b}').root;
    expect(root.children.some((node) => node.type === 'delimiters')).toBe(false);
    expect(serializeFormulaDoc(mustParse('\\set{a|b}')).startsWith('\\{\\,')).toBe(true);
  });

  it('keeps the expanded form stable across save and reopen', () => {
    const saved = serializeFormulaDoc(mustParse('\\set{x|x>0}'));
    const reopened = serializeFormulaDoc(mustParse(saved));
    expect(reopened).toBe(saved);
    expect(saved).toBe('\\{\\,x\\mid x>0\\,\\}');
    // 重开后仍是关系符而不是字面竖线。
    expect(saved).not.toContain('|');
  });

  it('expands nested \\set without letting the outer one steal the inner bar', () => {
    // 守卫 (a)：内层先就地展开，外层只消费自己实参里剩下的首个 `|`（与 `\Set` 嵌套同口径）。
    expect(roundTrip('\\set{\\set{a|b}|c}')).toBe('\\{\\,\\{\\,a\\mid b\\,\\}\\mid c\\,\\}');
  });
});

describe('T5-B2 \\mid 符号登记', () => {
  it('typesets \\mid directly as a relation glyph', () => {
    expect(getSymbol('mid')).toEqual({ command: 'mid', glyph: '∣', mathClass: 'rel' });
    expect(roundTrip('a\\mid b')).toBe('a\\mid b');
  });

  it('keeps \\mid distinct from the literal bar and the stretchy \\vert', () => {
    // 易混对：U+2223 关系符 vs U+007C 字面竖线；\vert 只在定界符表里（ord、可伸缩）。
    expect(getSymbol('mid')!.glyph).toBe(String.fromCodePoint(0x2223));
    expect(getSymbol('mid')!.glyph).not.toBe('|');
    expect(roundTrip('|')).toBe('|');
  });
});

describe('T5-B2 嵌套展开计入同一计数器', () => {
  it('counts nested helper expansions against macro-expansion-limit (pre-review 40cb4e60)', () => {
    // 预审第 2 条：原实现的嵌套 `emitHelper` 直调绕过 guardExpansion，1001 次展开也不报错。
    const build = (n: number): string => '\\Braket{' + '\\Set{a|b}'.repeat(n) + '}';
    // 1 个外层 + 999 个兄弟嵌套 = 1000 次，正好在上限内。
    expect(parseLatex(build(999)).ok).toBe(true);
    // 第 1000 个嵌套（总计 1001 次）触发上限。
    const over = parseLatex(build(1000));
    expect(over.ok).toBe(false);
    if (!over.ok) {
      expect(over.diagnostics[0].type).toBe('macro-expansion-limit');
    }
  });
});

describe('T5-B2 既有 bra/ket 宏不受影响', () => {
  it('keeps the five bra-ket macros byte-identical', () => {
    expect(roundTrip('\\bra{x}')).toBe('\\langle{x}|');
    expect(roundTrip('\\ket{x}')).toBe('|{x}\\rangle');
    expect(roundTrip('\\braket{x}')).toBe('\\langle{x}\\rangle');
    expect(roundTrip('\\Bra{x}')).toBe('\\left\\langle{x}\\right|');
    expect(roundTrip('\\Ket{x}')).toBe('\\left|{x}\\right\\rangle');
  });

  it('does not expose \\bra@ket or \\bra@set', () => {
    // professor 裁定（§6 回写）：两个私有助手直接输入固定报 invalid-character。
    for (const source of ['\\bra@ket{a|b}', '\\bra@set{a|b}']) {
      const diagnostic = mustFail(source);
      expect(diagnostic.type).toBe('invalid-character');
    }
  });
});
