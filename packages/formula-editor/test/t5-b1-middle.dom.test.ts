// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { render as renderReadonly } from '../src/readonly';

/**
 * T5-B1 DOM 验收：`\middle` 以定界符字形绘制（与左右同字号），
 * `\middle.` 不产生空 `<text>`，字母控制字定界符重开后仍是字形而非命令名。
 */

const cp = (codePoint: number): string => String.fromCodePoint(codePoint);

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

describe('T5-B1 middle rendering', () => {
  it('draws a visible \\middle as its delimiter glyph between the atoms', () => {
    const svg = render('\\left( a \\middle| b \\right)');
    expect(middleTexts(svg)).toEqual([cp(0x2223)]); // ∣
    // 括号走存量 SVG 路径，中缀是唯一插入的字符。
    expect(svg.textContent).toBe('a' + cp(0x2223) + 'b');
  });

  it('draws \\middle\\Vert as the parallel glyph', () => {
    const svg = render('\\left( a \\middle\\Vert b \\right)');
    expect(middleTexts(svg)).toEqual([cp(0x2225)]); // ∥
  });

  it('emits no <text> for \\middle. (null delimiter)', () => {
    const svg = render('\\left( a \\middle. b \\right)');
    expect(svg.querySelectorAll('[data-fx-box="middle"]')).toHaveLength(1);
    expect(middleTexts(svg)).toEqual([]);
    expect(allTexts(svg)).toEqual(['a', 'b']);
  });

  it('matches the delimiter glyph size on tall content', () => {
    const svg = render('\\left| \\frac{a}{b} \\middle| \\right|');
    const middle = svg.querySelector('[data-fx-box="middle"] text')!;
    const open = roles(svg, 'delimiter-open')[0] as Element;
    expect(middle.getAttribute('font-size')).toBe(open.getAttribute('font-size'));
    expect(Number(middle.getAttribute('font-size'))).toBeGreaterThan(32);
  });

  it('keeps the middle glyph after save-then-reopen of a letter control-word delimiter', () => {
    const svg = render('\\left(a\\middle\\vert b\\right)');
    expect(middleTexts(svg)).toEqual([cp(0x2223)]);
    expect(svg.textContent).not.toContain('vert');
  });

  it('renders \\middle together with its script', () => {
    const svg = render('\\left( a \\middle|^2 b \\right)');
    expect(middleTexts(svg)).toEqual([cp(0x2223)]);
    expect(allTexts(svg)).toContain('2');
  });
});
