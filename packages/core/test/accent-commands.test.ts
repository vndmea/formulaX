import { describe, expect, it } from 'vitest';
import { parseLatex, serializeFormulaDoc } from '../src/index';
import { layoutFormula } from '../src/layout/layout';
import { mathClassOfNode } from '../src/layout/spacing';
import { ACCENTS, getAccent } from '../src/kernel/accents';
import type { FormulaDoc } from '../src/index';
import type { FormulaAccentNode } from '../src/kernel/types';

/**
 * 5-P4 批次二第二包：重音命令（accent 族）。
 *
 *  - \hat \tilde \bar \breve \acute \grave \check \mathring \dot \ddot \vec
 *    （11 条普通重音，base 单一子行，字形固定宽、水平居中于 base 上方）
 *  - \widehat \widetilde（2 条宽体重音，字形随 base 宽度拉满）
 *
 * 契约要点：重音命令是控制字，base 用 self-delimiting 花括号；保存往返保拼写
 * （\hat{x} 存 \hat{x}，不折叠为字形）；装饰整体按 Ord 参与六类自动间距。
 * 字形码点为草案拟值、待 QA 参照 KaTeX 核准（本文件只断言结构与几何关系）。
 */

function mustParse(source: string): FormulaDoc {
  const result = parseLatex(source);
  if (!result.ok) {
    throw new Error('expected parse to succeed: ' + JSON.stringify(result.diagnostics));
  }
  return result.doc;
}

/** 固定度量：width = fontSize/2、height = fontSize（与既有测试同约定）。 */
const metrics = {
  measureText: (_text: string, style: { fontSize: number }) => ({
    width: style.fontSize / 2,
    height: style.fontSize,
  }),
};

const COMMANDS = [
  'hat', 'tilde', 'bar', 'breve', 'acute', 'grave', 'check', 'mathring',
  'dot', 'ddot', 'vec', 'widehat', 'widetilde',
];

describe('5-P4 重音命令（accent node）', () => {
  it('preserves the 13 glyph accents and registers the four geometric accents', () => {
    expect(ACCENTS.filter((entry) => entry.decoration === undefined).map((entry) => entry.command)).toEqual(COMMANDS);
    expect(ACCENTS.filter((entry) => entry.decoration === undefined).every((entry) => entry.glyph.length > 0)).toBe(true);
    expect(ACCENTS.flatMap((entry) => entry.decoration ? [[entry.command, entry.decoration, entry.wide]] : []))
      .toEqual([
        ['dddot', 'dots', false], ['ddddot', 'dots', false],
        ['widecheck', 'check', true], ['utilde', 'tilde', true],
      ]);
    expect(getAccent('hat')?.wide).toBe(false);
    expect(getAccent('widehat')?.wide).toBe(true);
    expect(getAccent('widetilde')?.wide).toBe(true);
    expect(getAccent('nonsense')).toBeUndefined();
  });

  it('parses each accent command to an accent node carrying the command', () => {
    for (const command of COMMANDS) {
      const node = mustParse('\\' + command + '{x}').root.children[0] as FormulaAccentNode;
      expect(node, command).toMatchObject({ type: 'accent', command });
      expect(node.base.children, command).toHaveLength(1);
      expect(node.base.children[0], command).toMatchObject({ type: 'symbol', value: 'x' });
    }
  });

  it('roundtrips each accent command preserving its own spelling', () => {
    for (const command of COMMANDS) {
      const source = '\\' + command + '{x}';
      expect(serializeFormulaDoc(mustParse(source)), command).toBe(source);
    }
  });

  it('keeps braced spelling without folding to the glyph or dropping braces', () => {
    expect(serializeFormulaDoc(mustParse('\\hat{x}'))).toBe('\\hat{x}');
    expect(serializeFormulaDoc(mustParse('\\vec{AB}'))).toBe('\\vec{AB}');
  });

  it('lays the accent glyph above the base, horizontally centered', () => {
    const { root } = layoutFormula(mustParse('\\hat{x}'), metrics);
    const accent = root.children?.[0];
    const [glyph, base] = accent?.children ?? [];
    expect(accent?.kind).toBe('accent');
    expect(glyph?.kind).toBe('symbol');
    expect(glyph?.text).toBe('^');
    expect(base).toBeTruthy();
    // 字形在 base 正上方（字形底不落到 base 顶以下）。
    expect(glyph!.y + glyph!.height).toBeLessThanOrEqual(base!.y);
    // 水平居中：字形中点与 base 中点重合。
    expect(glyph!.x + glyph!.width / 2).toBeCloseTo(base!.x + base!.width / 2, 9);
  });

  it('stretches a wide accent glyph to the base width', () => {
    const wide = layoutFormula(mustParse('\\widehat{ab}'), metrics).root.children?.[0];
    const [glyph, base] = wide?.children ?? [];
    expect(glyph?.stretch).toBe(true);
    expect(glyph!.width).toBe(base!.width);
    expect(wide!.width).toBe(base!.width);
  });

  it('keeps a non-wide accent glyph at its natural width even over a wide base', () => {
    const hat = layoutFormula(mustParse('\\hat{ab}'), metrics).root.children?.[0];
    const [glyph, base] = hat?.children ?? [];
    expect(glyph?.stretch).toBe(false);
    expect(glyph!.width).toBe(16);
    expect(glyph!.width).toBeLessThan(base!.width);
    expect(hat!.width).toBe(base!.width);
  });

  it('accepts a composite (fraction) base and roundtrips', () => {
    const source = '\\hat{\\frac{a}{b}}';
    const node = mustParse(source).root.children[0] as FormulaAccentNode;
    expect(node.base.children[0]).toMatchObject({ type: 'frac' });
    expect(serializeFormulaDoc(mustParse(source))).toBe(source);
    const accent = layoutFormula(mustParse(source), metrics).root.children?.[0];
    const [, base] = accent?.children ?? [];
    expect(base?.kind).toBe('row');
    expect(base?.children?.[0]?.kind).toBe('frac');
  });

  it('participates in auto-spacing as an Ord atom', () => {
    const accentNode = mustParse('\\hat{x}').root.children[0];
    expect(mathClassOfNode(accentNode)).toBe('ord');
  });

  it('accepts a script on the accent and roundtrips', () => {
    expect(serializeFormulaDoc(mustParse('\\hat{x}^2'))).toBe('\\hat{x}^{2}');
  });
});
