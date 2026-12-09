import { describe, expect, it } from 'vitest';
import { createKernelSession, parseLatex, serializeFormulaDoc } from '../src/index';
import { layoutFormula } from '../src/layout/layout';
import { getSpacing, SPACING_COMMANDS } from '../src/kernel/spacing';
import type { FormulaDoc } from '../src/index';

/**
 * 5-P3 批次二第一包：显式间距原子（\, \: \; \! \quad \qquad \enspace）。
 *
 * 间距值来源为草案拟值待 QA 核准：\, \: \; \! 为 mu 制（1mu=1/18em，
 * 3/4/5/-3 mu），\quad=1em、\qquad=2em、\enspace=1/2em。
 * 断言口径：几何断言在 fontSize 32 ±0.01px；无字形命令用盒宽几何值；
 * spacing 原子不参与六类自动间距（显式间距优先）。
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

/** 固定度量：width = fontSize/2（单字符）、height = fontSize（与 operators/phase-three 同约定）。 */
const metrics = {
  measureText: (_text: string, style: { fontSize: number }) => ({
    width: style.fontSize / 2,
    height: style.fontSize,
  }),
};

describe('5-P3 显式间距原子（spacing node）', () => {
  it('registers 7 commands with the draft em contract', () => {
    expect(SPACING_COMMANDS.map((entry) => [entry.command, entry.em, entry.mu])).toEqual([
      [',', 1 / 6, 3],
      [':', 2 / 9, 4],
      [';', 5 / 18, 5],
      ['!', -1 / 6, -3],
      ['quad', 1, undefined],
      ['qquad', 2, undefined],
      ['enspace', 1 / 2, undefined],
    ]);
    expect(getSpacing('quad')?.em).toBe(1);
    expect(getSpacing('enspace')?.em).toBe(1 / 2);
    expect(getSpacing('nonsense')).toBeUndefined();
  });

  it('parses each spacing command to a spacing node carrying its command', () => {
    for (const command of [',', ':', ';', '!', 'quad', 'qquad', 'enspace']) {
      const node = mustParse('\\' + command).root.children[0];
      expect(node, command).toMatchObject({ type: 'spacing', command });
    }
  });

  it('roundtrips single-character spacing commands in context', () => {
    // 单字符命令（\, 等）自定界，源码空格丢弃后仍可往返。
    expect(serializeFormulaDoc(mustParse('a\\,b'))).toBe('a\\,b');
    expect(serializeFormulaDoc(mustParse('a\\:b'))).toBe('a\\:b');
    expect(serializeFormulaDoc(mustParse('a\\;b'))).toBe('a\\;b');
    expect(serializeFormulaDoc(mustParse('a\\!b'))).toBe('a\\!b');
  });

  it('roundtrips bare letter spacing commands keeping their own spelling', () => {
    // 字母命令（\quad 等）按既有「命令自定界、序列化丢弃源空格」约定（与 a\times b 同）：
    // 裸命令精确往返，上下文空格按 a\times b → a\timesb 惯例丢弃。
    for (const command of ['quad', 'qquad', 'enspace']) {
      expect(serializeFormulaDoc(mustParse('\\' + command)), command).toBe('\\' + command);
    }
  });

  it('lays out each spacing command to its draft em width at fontSize 32', () => {
    const cases: [source: string, em: number][] = [
      ['a\\,b', 1 / 6],
      ['a\\:b', 2 / 9],
      ['a\\;b', 5 / 18],
      ['a\\!b', -1 / 6],
      ['x\\quad y', 1],
      ['x\\qquad y', 2],
      ['x\\enspace y', 1 / 2],
    ];
    for (const [source, em] of cases) {
      const { root } = layoutFormula(mustParse(source), metrics);
      const spacing = root.children?.find((box) => box.kind === 'spacing');
      expect(spacing?.kind, source).toBe('spacing');
      expect(spacing?.width, source).toBeCloseTo(em * 32, 9);
    }
  });

  it('disables the six-class auto-gap around a spacing atom', () => {
    // x（ord）\, +（bin）：若无显式间距，ord|bin 会给 2/9 em 自动间距；
    // 显式间距优先，+ 应紧贴 spacing 右缘（间距仅来自 \ 自身的 1/6 em）。
    const { root } = layoutFormula(mustParse('x\\,+y'), metrics);
    const [x, spacing, plus, y] = root.children ?? [];
    expect(spacing?.kind).toBe('spacing');
    expect(plus!.x - (spacing!.x + spacing!.width)).toBe(0);
    expect(plus!.x - (x!.x + x!.width)).toBeCloseTo((1 / 6) * 32, 9);
    // 之后的 bin|ord 自动间距照常生效（间距原子未污染后续类判定）。
    expect(y!.x - (plus!.x + plus!.width)).toBeCloseTo((2 / 9) * 32, 9);
  });

  it('lays out \\! as a negative thin space pulling the next atom left', () => {
    const { root } = layoutFormula(mustParse('a\\!b'), metrics);
    const [a, spacing, b] = root.children ?? [];
    expect(spacing?.width).toBeCloseTo(-(1 / 6) * 32, 9);
    expect(b!.x - (a!.x + a!.width)).toBeCloseTo(-(1 / 6) * 32, 9);
  });

  it('selects then deletes a spacing atom (two-step) and undo restores it', () => {
    const session = createKernelSession();
    expect(session.loadLatex('a\\,b')).toEqual({ ok: true });
    const root = session.getDoc().root;
    expect(root.children).toHaveLength(3);
    session.setCaret(root.id, 1);
    // 两步删除：先选中（不改变文档），再删（可撤销）。
    expect(session.deleteForward()).toBe(false);
    expect(session.getDoc().root.children).toHaveLength(3);
    expect(session.deleteForward()).toBe(true);
    expect(session.save()).toEqual({ ok: true, latex: 'ab' });
    expect(session.undo()).toBe(true);
    expect(session.save()).toEqual({ ok: true, latex: 'a\\,b' });
  });

  it('rejects a script attached to a spacing atom', () => {
    // 间距原子不是可挂角标的底数。
    expect(mustFail('\\,^2').type).toBe('missing-base');
    expect(mustFail('\\,^2').position).toBe(2);
  });
});