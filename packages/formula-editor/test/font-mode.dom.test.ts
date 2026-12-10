import { afterEach, describe, expect, it } from 'vitest';
import { renderFormula } from '../src/readonly';
import type { RenderFormulaResult } from '../src/readonly';

// 5-P7 批次三第三包（数学字族 22 条命令）——draw 层 SVG 断言（font-mode jsdom）。
// 覆盖：字体栈族 font-family / font-style / font-weight 落点、Unicode 映射族
// 映射字形 textContent、\pmb 叠影 textShadow 与非映射回退。约定照 readonly.dom.test.ts。

const SERIF = 'Cambria, Georgia, "Times New Roman", serif';
const SANS = 'Arial, Helvetica, sans-serif';
const MONO = 'Consolas, Menlo, monospace';

function fixedMetrics() {
  return {
    measureText: (text: string, style: { fontSize: number }) => ({
      width: text.length * style.fontSize * 0.5,
      height: style.fontSize,
    }),
  };
}

function mustSucceed(result: RenderFormulaResult): asserts result is { ok: true; element: SVGElement } {
  if (!result.ok) {
    throw new Error('expected renderFormula to succeed, got diagnostics: ' + JSON.stringify(result.diagnostics));
  }
}

interface TextGlyph {
  text: string;
  fontFamily: string | null;
  fontStyle: string | null;
  fontWeight: string | null;
  shadow: string | null;
}

function renderTexts(latex: string): TextGlyph[] {
  const result = renderFormula(latex, { document, metrics: fixedMetrics() });
  mustSucceed(result);
  document.body.appendChild(result.element);
  return Array.from(result.element.querySelectorAll('text')).map((node) => ({
    text: node.textContent ?? '',
    fontFamily: node.getAttribute('font-family'),
    fontStyle: node.getAttribute('font-style'),
    fontWeight: node.getAttribute('font-weight'),
    shadow: node.getAttribute('style'),
  }));
}

function renderBoxKinds(latex: string): string[] {
  const result = renderFormula(latex, { document, metrics: fixedMetrics() });
  mustSucceed(result);
  document.body.appendChild(result.element);
  return Array.from(result.element.querySelectorAll('[data-fx-box]'))
    .map((node) => node.getAttribute('data-fx-box'))
    .filter((kind): kind is string => kind !== null);
}

afterEach(() => {
  document.body.innerHTML = '';
});

describe('5-P7 数学字族 draw 落点（font-mode DOM）', () => {
  it('系统栈族把 font-family / font-style / font-weight 落到 text 原子', () => {
    // 无包裹默认衬线 + 变量斜体 + 无字重。
    expect(renderTexts('x')).toEqual([
      { text: 'x', fontFamily: SERIF, fontStyle: 'italic', fontWeight: null, shadow: null },
    ]);

    // \mathbf：正体 + 700。
    expect(renderTexts('\\mathbf{x}')).toEqual([
      { text: 'x', fontFamily: SERIF, fontStyle: 'normal', fontWeight: '700', shadow: null },
    ]);
    // \mathsf / \mathtt：无衬线 / 等宽栈。
    expect(renderTexts('\\mathsf{x}')[0]).toMatchObject({ fontFamily: SANS, fontStyle: 'normal' });
    expect(renderTexts('\\mathtt{x}')[0]).toMatchObject({ fontFamily: MONO, fontStyle: 'normal' });
    // \mathit：数字也全斜；\mathrm 正体。
    expect(renderTexts('\\mathit{5}')[0].fontStyle).toBe('italic');
    expect(renderTexts('\\mathrm{a}')[0].fontStyle).toBe('normal');
    // \boldsymbol：衬线 700，字母自然斜、数字自然正。
    expect(renderTexts('\\boldsymbol{x}')[0]).toMatchObject({ fontStyle: 'italic', fontWeight: '700' });
    expect(renderTexts('\\boldsymbol{5}')[0]).toMatchObject({ fontStyle: 'normal', fontWeight: '700' });
    // \mathnormal：与未包裹同渲染（字母斜、数字正），无字重。
    expect(renderTexts('\\mathnormal{x}')[0]).toMatchObject({ fontStyle: 'italic', fontWeight: null });
  });

  it('Unicode 映射族把映射字形写入 textContent', () => {
    expect(renderTexts('\\mathbb{A}')[0].text).toBe('\u{1D538}');
    expect(renderTexts('\\mathcal{B}')[0].text).toBe('\u212C'); // 洞
    expect(renderTexts('\\mathscr{A}')[0].text).toBe('\u{1D49C}'); // 与 mathcal 同块
    expect(renderTexts('\\mathfrak{C}')[0].text).toBe('\u212D'); // 洞
    // 映射后正体。
    expect(renderTexts('\\mathbb{A}')[0].fontStyle).toBe('normal');
  });

  it('无映射字符回退原字形 + 自然体式（A2 无字体上下文）', () => {
    expect(renderTexts('\\mathcal{1}')[0]).toMatchObject({ text: '1', fontStyle: 'normal' });
    expect(renderTexts('\\mathbb{+}')[0]).toMatchObject({ text: '+', fontStyle: 'normal' });
    expect(renderTexts('\\mathbb{\\alpha}')[0]).toMatchObject({ text: 'α', fontStyle: 'italic' });
  });

  it('字体语境穿过结构节点（frac/color）向后代 glyph 传播', () => {
    // frac：分子分母被加粗。
    const frac = renderTexts('\\mathbf{\\frac{a}{b}}');
    expect(frac).toHaveLength(2);
    expect(frac.every((t) => t.fontWeight === '700')).toBe(true);

    // 嵌套 font：内层覆盖外层。
    expect(renderTexts('\\mathbf{\\mathit{x}}')[0].fontStyle).toBe('italic');

    // color + 映射族：ink（fill）走 fill 属性，字体映射照常。
    expect(renderTexts('\\mathbb{\\color{red}A}')[0]).toMatchObject({ text: '\u{1D538}' });
  });

  it('\\pmb 盒包一层 pmb 盒、后代 glyph 携带 text-shadow 叠影', () => {
    expect(renderBoxKinds('\\pmb{x}')).toContain('pmb');
    const text = renderTexts('\\pmb{x}')[0];
    expect(text.shadow).toBe('text-shadow: 0.02em 0.01em 0.04px');
    expect(text.text).toBe('x');
  });

  it('函数原子（\\sin）在字体语境下跟随族/字重覆盖', () => {
    // 默认函数名正体衬线。
    expect(renderTexts('\\sin x')[0]).toMatchObject({ text: 'sin', fontStyle: 'normal', fontWeight: null });
    // \mathbf{\sin x}：函数名 700、x 也 700。
    const bf = renderTexts('\\mathbf{\\sin x}');
    expect(bf.every((t) => t.fontWeight === '700')).toBe(true);
    // \mathsf{\sin x}：无衬线栈。
    expect(renderTexts('\\mathsf{\\sin x}')[0]).toMatchObject({ text: 'sin', fontFamily: SANS });
  });
});