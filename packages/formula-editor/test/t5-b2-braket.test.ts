import { describe, expect, it } from 'vitest';
import { parseLatex, serializeFormulaDoc } from '../src/index';
import type { FormulaDoc, FormulaNode, FormulaRow } from '../src/index';

/**
 * T5-B2（`\Braket` / `\Set` / `\set`，KaTeX v0.19.1 `macros.ts:925-976` braketHelper）。
 *
 * 派单 §1 表 + §7.1 oracle 是唯一真值来源：
 * - `\Braket{…}`：实参内所有 `|`、`\|`、`||`、`\|\|` 都变成**一个** `\,\middle\vert\,`；
 * - `\Set{…}`：只改**首个**；`||` 合并为 `\;\middle\Vert\;`，单个 `\|` 也变 `\Vert` 但只吃一个，
 *   单个 `|` 变 `\;\middle\vert\;`，其后竖线保持普通；
 * - `\set{…}`：只改首个字面 `|` 为 `\mid`，`||` 不合并、`\|` 不处理。
 *
 * 守卫（派单 §7 两条纠偏）：
 * (a) 嵌套 helper 就地展开，外层不扫其内部（否则 `\Set{\Set{a|b}|c}` 的外层 one 会误吞内层首个 `|`）；
 * (b) `\left`/`\right`/`\middle`/16 条 `\big*` 后紧跟的定界符实参不当作分隔竖线。
 *
 * `\bra@ket`/`\bra@set` 不登记：用户直接写仍是未知命令（派单 §6 第 3 条）。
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

  it('treats \\| and \\|\\| as one middle each (§7.1 oracle)', () => {
    expect(roundTrip('\\Braket{a\\|b}')).toBe('\\left\\langle a\\,\\middle\\vert\\,b\\right\\rangle');
    expect(roundTrip('\\Braket{a\\|\\|b}')).toBe('\\left\\langle a\\,\\middle\\vert\\,b\\right\\rangle');
    expect(middles('\\Braket{a\\|\\|b}')).toHaveLength(1);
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
    for (const source of ['\\bra@ket{a|b}', '\\bra@set{a|b}']) {
      const diagnostic = mustFail(source);
      expect(['unsupported-command', 'invalid-character']).toContain(diagnostic.type);
    }
  });
});
