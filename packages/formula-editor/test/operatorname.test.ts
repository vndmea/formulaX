import { describe, expect, it } from 'vitest';
import { createKernelSession, parseLatex, serializeFormulaDoc } from '../src/index';
import { layoutFormula } from '../src/layout/layout';
import type { FormulaDoc } from '../src/index';

/**
 * S5-B（pro0813 逐字契约）：\operatorname{arg} → {type:'function', name:arg}，
 * 复用 \sin 的函数布局（正立 + op 间距）与序列化（表外名输出 \operatorname{name}）。
 */

function mustParse(source: string): FormulaDoc {
  const result = parseLatex(source);
  if (!result.ok) {
    throw new Error('expected parse to succeed: ' + JSON.stringify(result.diagnostics));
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

describe('phase 5 prep: \\operatorname parse and serialize (S5-B)', () => {
  it('parses \\operatorname{arg} as a function atom', () => {
    const doc = mustParse('\\operatorname{foo}f');
    expect(doc.root.children[0]).toMatchObject({ type: 'function', name: 'foo' });
    expect(doc.root.children[1]).toMatchObject({ type: 'symbol', value: 'f' });
  });

  it('roundtrips \\operatorname{foo}f without inserting a space', () => {
    // \operatorname{...} 以 } 自界定，后继字母无粘连歧义，保留紧凑输出。
    expect(serializeFormulaDoc(mustParse('\\operatorname{foo}f'))).toBe('\\operatorname{foo}f');
    // \operatorname{...} 以 } 结尾（非控制字），后继 f 无粘连歧义，源内空格不保留（d1 规则不触发）。
    expect(serializeFormulaDoc(mustParse('\\operatorname{foo} f'))).toBe('\\operatorname{foo}f');
    expect(serializeFormulaDoc(mustParse('\\operatorname{foo}(x)'))).toBe('\\operatorname{foo}(x)');
    expect(serializeFormulaDoc(mustParse('\\operatorname{argmax}'))).toBe('\\operatorname{argmax}');
  });

  it('normalizes table-member names to command spelling', () => {
    // \operatorname{sin} 与 \sin 同一原子；序列化按表成员身份输出 \sin。
    expect(serializeFormulaDoc(mustParse('\\operatorname{sin}'))).toBe('\\sin');
    // 命令形式后继字母补空格（\sin x 规则）对归一化后的原子同样生效。
    expect(serializeFormulaDoc(mustParse('\\operatorname{sin}x'))).toBe('\\sin x');
  });

  it('binds scripts on the operatorname base like \\sin', () => {
    expect(serializeFormulaDoc(mustParse('\\operatorname{foo}^2'))).toBe('\\operatorname{foo}^{2}');
  });

  it('keeps existing \\sin roundtrips unchanged (regression)', () => {
    expect(serializeFormulaDoc(mustParse('\\sin x'))).toBe('\\sin x');
    expect(serializeFormulaDoc(mustParse('\\sin 2'))).toBe('\\sin2');
    expect(serializeFormulaDoc(mustParse('\\sin(x)'))).toBe('\\sin(x)');
    expect(serializeFormulaDoc(mustParse('\\log\\sin x'))).toBe('\\log\\sin x');
  });

  it('loads and saves through the kernel session', () => {
    const session = createKernelSession();
    expect(session.loadLatex('\\operatorname{foo}f')).toEqual({ ok: true });
    expect(session.save()).toEqual({ ok: true, latex: '\\operatorname{foo}f' });
  });

  it('rejects malformed arguments with diagnostics, not crashes', () => {
    // 空参数：位置指向 }（名字预期的起点）。
    expect(mustFail('\\operatorname{}')).toMatchObject({ type: 'invalid-character', position: 14 });
    // 含空格：位置指向首个非法字符。
    expect(mustFail('\\operatorname{x y}')).toMatchObject({ type: 'invalid-character', position: 15 });
    // 数字与命令同样非法。
    expect(mustFail('\\operatorname{12}')).toMatchObject({ type: 'invalid-character', position: 14 });
    expect(mustFail('\\operatorname{\\sin}')).toMatchObject({ type: 'invalid-character', position: 14 });
    // 缺花括号 / 未闭合：沿用 unclosed-group。
    expect(mustFail('\\operatorname')).toMatchObject({ type: 'unclosed-group', position: 13 });
    expect(mustFail('\\operatorname{foo')).toMatchObject({ type: 'unclosed-group', position: 17 });
  });
});

describe('phase 5 prep: \\operatorname layout (S5-B)', () => {
  const metrics = {
    measureText: (_text: string, style: { fontSize: number }) => ({
      width: style.fontSize / 2,
      height: style.fontSize,
    }),
  };

  it('lays out the name upright with the observable box fields', () => {
    const { root } = layoutFormula(mustParse('\\operatorname{foo}f'), metrics);
    const [fn, letter] = root.children ?? [];
    expect(fn?.kind).toBe('function');
    // 正立为可观察字段：函数原子 fontStyle 恒为 normal（变量单字母则斜体）。
    expect(fn?.fontStyle).toBe('normal');
    expect(fn?.text).toBe('foo');
    expect(fn?.fontSize).toBe(32);
    expect(letter?.kind).toBe('symbol');
    expect(letter?.fontStyle).toBe('italic');
  });

  it('spaces the following letter by the op gap (op|ord = 1/6 em)', () => {
    const { root } = layoutFormula(mustParse('\\operatorname{foo}f'), metrics);
    const [fn, letter] = root.children ?? [];
    expect(letter?.x - (fn!.x + fn!.width)).toBeCloseTo((1 / 6) * 32, 9);
  });

  it('keeps \\operatorname{...}( flush like \\sin( (op|open = 0)', () => {
    const { root } = layoutFormula(mustParse('\\operatorname{foo}(x)'), metrics);
    const [fn, group] = root.children ?? [];
    expect(fn?.kind).toBe('function');
    expect(group?.kind).toBe('delimiters');
    expect(group?.x - (fn!.x + fn!.width)).toBe(0);
  });
});
