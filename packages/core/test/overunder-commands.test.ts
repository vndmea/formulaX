import { describe, expect, it } from 'vitest';
import { parseLatex, serializeFormulaDoc } from '../src/index';
import { layoutFormula } from '../src/layout/layout';
import { mathClassOfNode } from '../src/layout/spacing';
import { OVERUNDER_COMMANDS, getOverUnder } from '../src/kernel/accents';
import type { FormulaDoc } from '../src/index';
import type { FormulaOverUnderNode } from '../src/kernel/types';

/**
 * 5-P4 批次二第二包：over/under 族（decoration 特记法）。
 *
 *  - 线 2 条：\overline / \underline（横线随 base 宽，无注记）
 *  - 花括号 2 条：\overbrace / \underbrace（水平花括号 + 可选注记，注记空合法）
 *  - 注记 2 条：\overset / \underset（注记槽 + base 槽，注记必填）
 *
 * 契约要点：三类结构共用同一 overunder 节点（command 区分结构），装饰整体按
 * Ord 参与六类自动间距；花括号/注记方向字形为草案拟值、待 QA 核准（本文件只
 * 断言结构与几何关系）。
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

describe('5-P4 over/under 族（overunder node）', () => {
  it('registers all 23 commands with the expected structure kind and direction', () => {
    expect(OVERUNDER_COMMANDS.map((entry) => [entry.command, entry.kind, entry.above])).toEqual([
      ['overline', 'line', true],
      ['underline', 'line', false],
      ['overbrace', 'brace', true],
      ['underbrace', 'brace', false],
      ['overset', 'stack', true],
      ['stackrel', 'stack', true],
      ['underset', 'stack', false],
      ['underbar', 'line', false],
      ['overbracket', 'brace', true],
      ['underbracket', 'brace', false],
      ['overgroup', 'line', true],
      ['undergroup', 'line', false],
      ['overlinesegment', 'line', true],
      ['underlinesegment', 'line', false],
      ['overleftarrow', 'line', true],
      ['overrightarrow', 'line', true],
      ['overleftrightarrow', 'line', true],
      ['Overrightarrow', 'line', true],
      ['overleftharpoon', 'line', true],
      ['overrightharpoon', 'line', true],
      ['underleftarrow', 'line', false],
      ['underrightarrow', 'line', false],
      ['underleftrightarrow', 'line', false],
    ]);
    expect(getOverUnder('overline')?.glyph).toBeNull();
    expect(getOverUnder('overbrace')?.glyph).toBeTruthy();
    expect(getOverUnder('nonsense')).toBeUndefined();
  });

  it('roundtrips the line commands (overline/underline) with a composite base', () => {
    expect(serializeFormulaDoc(mustParse('\\overline{ab}'))).toBe('\\overline{ab}');
    expect(serializeFormulaDoc(mustParse('\\underline{ab}'))).toBe('\\underline{ab}');
  });

  it('roundtrips overbrace/underbrace with and without a note', () => {
    expect(serializeFormulaDoc(mustParse('\\overbrace{ab}^{n}'))).toBe('\\overbrace{ab}^{n}');
    expect(serializeFormulaDoc(mustParse('\\underbrace{ab}_{n}'))).toBe('\\underbrace{ab}_{n}');
    // 注记缺省时合法，不输出后缀。
    expect(serializeFormulaDoc(mustParse('\\overbrace{ab}'))).toBe('\\overbrace{ab}');
    expect(serializeFormulaDoc(mustParse('\\underbrace{ab}'))).toBe('\\underbrace{ab}');
  });

  it('roundtrips overset/underset with the note slot preceding the base', () => {
    expect(serializeFormulaDoc(mustParse('\\overset{n}{x}'))).toBe('\\overset{n}{x}');
    expect(serializeFormulaDoc(mustParse('\\underset{n}{x}'))).toBe('\\underset{n}{x}');
  });

  it('parses each command to an overunder node carrying command and base', () => {
    const line = mustParse('\\overline{ab}').root.children[0] as FormulaOverUnderNode;
    expect(line).toMatchObject({ type: 'overunder', command: 'overline' });
    expect(line.note).toBeUndefined();
    expect(line.base.children).toHaveLength(2);

    const brace = mustParse('\\overbrace{ab}^{n}').root.children[0] as FormulaOverUnderNode;
    expect(brace.note?.children[0]).toMatchObject({ type: 'symbol', value: 'n' });

    const stack = mustParse('\\overset{n}{x}').root.children[0] as FormulaOverUnderNode;
    expect(stack.note?.children[0]).toMatchObject({ type: 'symbol', value: 'n' });
    expect(stack.base.children[0]).toMatchObject({ type: 'symbol', value: 'x' });
  });

  it('draws an overline/underline mark spanning the base width', () => {
    const over = layoutFormula(mustParse('\\overline{ab}'), metrics).root.children?.[0];
    expect(over?.marks?.[0]?.role).toBe('overline');
    expect(over!.width).toBe(over!.children![0].width);

    const under = layoutFormula(mustParse('\\underline{ab}'), metrics).root.children?.[0];
    expect(under?.marks?.[0]?.role).toBe('underline');
    expect(under!.width).toBe(under!.children![0].width);
  });

  it('stretches the brace glyph to the base width and stacks the note outside it', () => {
    const over = layoutFormula(mustParse('\\overbrace{ab}^{n}'), metrics).root.children?.[0];
    const [note, brace, base] = over?.children ?? [];
    expect(note?.kind).toBe('row');
    expect(brace?.stretch).toBe(true);
    expect(brace?.text).toBe('⏞');
    expect(brace!.width).toBe(base!.width);
    // 上花括号：注记在上、花括号在注记下、base 在最下。
    expect(note!.y + note!.height).toBeLessThanOrEqual(brace!.y);
    expect(brace!.y + brace!.height).toBeLessThanOrEqual(base!.y);

    const under = layoutFormula(mustParse('\\underbrace{ab}_{n}'), metrics).root.children?.[0];
    const [uBase, uBrace, uNote] = under?.children ?? [];
    expect(uBrace?.text).toBe('⏟');
    expect(uBrace!.width).toBe(uBase!.width);
    // 下花括号：base 在上、花括号在 base 下、注记在最下。
    expect(uBase!.y + uBase!.height).toBeLessThanOrEqual(uBrace!.y);
    expect(uBrace!.y + uBrace!.height).toBeLessThanOrEqual(uNote!.y);
  });

  it('stacks the note above the base for overset and below for underset', () => {
    const over = layoutFormula(mustParse('\\overset{n}{x}'), metrics).root.children?.[0];
    const [note, base] = over?.children ?? [];
    expect(note!.y).toBe(0);
    expect(note!.y + note!.height).toBeLessThanOrEqual(base!.y);

    const under = layoutFormula(mustParse('\\underset{n}{x}'), metrics).root.children?.[0];
    const [uBase, uNote] = under?.children ?? [];
    expect(uBase!.y).toBe(0);
    expect(uBase!.y + uBase!.height).toBeLessThanOrEqual(uNote!.y);
  });

  it('participates in auto-spacing as an Ord atom', () => {
    expect(mathClassOfNode(mustParse('\\overline{x}').root.children[0])).toBe('ord');
    expect(mathClassOfNode(mustParse('\\overbrace{x}').root.children[0])).toBe('ord');
    expect(mathClassOfNode(mustParse('\\overset{n}{x}').root.children[0])).toBe('ord');
  });

  it('accepts a script on a line command and roundtrips', () => {
    expect(serializeFormulaDoc(mustParse('\\overline{x}^2'))).toBe('\\overline{x}^{2}');
  });

  it('keeps the brace gap consistent at 0.05em above and below the base (F3 一致化)', () => {
    const over = layoutFormula(mustParse('\\overbrace{ab}'), metrics).root.children?.[0];
    const [oBrace, oBase] = over?.children ?? [];
    expect(oBase!.y - (oBrace!.y + oBrace!.height)).toBeCloseTo(0.05 * 32, 9);

    const under = layoutFormula(mustParse('\\underbrace{ab}'), metrics).root.children?.[0];
    const [uBase, uBrace] = under?.children ?? [];
    expect(uBrace!.y - (uBase!.y + uBase!.height)).toBeCloseTo(0.05 * 32, 9);
  });
});
