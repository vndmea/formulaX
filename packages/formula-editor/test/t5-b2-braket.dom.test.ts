// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { render as renderReadonly } from '../src/readonly';

/**
 * T5-B2 DOM 验收：`\Braket` / `\Set` 展开后的定界符与中缀真的画出字形
 * （宏本身不留节点，序列化只有展开文本，故 DOM 是唯一能证明「展开 → 解析 → 布局 → 绘制」通路的层）。
 */

const cp = (codePoint: number): string => String.fromCodePoint(codePoint);

const LANGLE = cp(0x27e8); // ⟨
const RANGLE = cp(0x27e9); // ⟩
const VERT = cp(0x2223); // ∣
const VERT_DOUBLE = cp(0x2225); // ∥

function fixedMetrics() {
  return {
    measureText: (text: string, style: { fontSize: number }) => ({
      width: text.length * style.fontSize * 0.5,
      height: style.fontSize,
    }),
  };
}

function render(latex: string): Element {
  const result = renderReadonly(latex, { document, metrics: fixedMetrics(), fontSize: 32 });
  if (!result.ok) {
    throw new Error('expected render to succeed: ' + latex + ' ' + JSON.stringify(result.diagnostics));
  }
  return result.element;
}

function roles(root: Element, role: string): Element[] {
  return Array.from(root.querySelectorAll('[data-fx-role="' + role + '"]'));
}

function middleTexts(root: Element): string[] {
  return Array.from(root.querySelectorAll('[data-fx-box="middle"] text')).map((node) => node.textContent ?? '');
}

function allTexts(root: Element): string[] {
  return Array.from(root.querySelectorAll('text')).map((node) => node.textContent ?? '');
}

describe('T5-B2 braket rendering', () => {
  it('draws \\Braket as angle delimiters around a single middle bar', () => {
    const svg = render('\\Braket{a|b}');
    expect(middleTexts(svg)).toEqual([VERT]);
    const open = roles(svg, 'delimiter-open')[0] as Element;
    const close = roles(svg, 'delimiter-close')[0] as Element;
    expect(open.textContent).toBe(LANGLE);
    expect(close.textContent).toBe(RANGLE);
    // 宏不留节点：展开文本里的 `\Braket` 不再出现在绘制结果中。
    expect(svg.textContent).not.toContain('Braket');
  });

  it('draws every bar of \\Braket as a middle', () => {
    const svg = render('\\Braket{a|b|c}');
    expect(middleTexts(svg)).toEqual([VERT, VERT]);
    expect(allTexts(svg).every((text) => !text.includes('vert'))).toBe(true);
  });

  it('draws \\Set with plain brace delimiters and a vertical middle', () => {
    const svg = render('\\Set{x|x>0}');
    expect(middleTexts(svg)).toEqual([VERT]);
    const open = roles(svg, 'delimiter-open')[0] as Element;
    expect(open.textContent).toBe('{');
    expect(svg.textContent).not.toContain('Set');
  });

  it('draws the first \\Set separator as a double vertical when the input is ||', () => {
    const svg = render('\\Set{a||b}');
    expect(middleTexts(svg)).toEqual([VERT_DOUBLE]);
  });

  it('gives the middle the same glyph size as the braces when the content is tall', () => {
    const svg = render('\\Braket{\\frac{a}{b}|c}');
    const middle = svg.querySelector('[data-fx-box="middle"] text')!;
    const open = roles(svg, 'delimiter-open')[0] as Element;
    expect(middle.getAttribute('font-size')).toBe(open.getAttribute('font-size'));
    expect(Number(middle.getAttribute('font-size'))).toBeGreaterThan(32);
  });

  it('keeps the inner \\left|\\right| delimiters untouched inside a \\Braket', () => {
    const svg = render('\\Braket{\\left|x\\right| | y}');
    // 守卫 (b)：内层左右竖线仍是定界符，只有外层分隔竖线变 middle。
    expect(middleTexts(svg)).toEqual([VERT]);
    expect(roles(svg, 'delimiter-open')).toHaveLength(2);
    expect(roles(svg, 'delimiter-close')).toHaveLength(2);
  });
});
