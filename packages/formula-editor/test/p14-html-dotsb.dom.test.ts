// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { render as renderReadonly } from '../src/readonly';

/**
 * P14 DOM 验收：多码点字形按单个 <text> 绘制；\var*lim 本体装饰以 mark 通道绘制
 * （线 = path，箭头 = 拉伸 <text>），限位仍在运算符盒内。
 */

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

function texts(root: Element): string[] {
  return Array.from(root.querySelectorAll('text')).map((node) => node.textContent ?? '');
}

describe('P14 rendering', () => {
  it('draws a multi-codepoint colon relation as one text glyph', () => {
    const svg = render('a\\Colonapprox b');
    expect(texts(svg)).toContain('∷≈');
    expect(roles(svg, 'overline')).toHaveLength(0);
  });

  it('draws \\minuso as U+29B5', () => {
    const svg = render('a\\minuso b');
    expect(texts(svg)).toContain('⦵');
  });

  it('draws the \\varlimsup overline as a mark path above the lim glyph', () => {
    const svg = render('\\varlimsup_{n}');
    const marks = roles(svg, 'overline');
    expect(marks).toHaveLength(1);
    expect(marks[0].tagName.toLowerCase()).toBe('path');
    expect(texts(svg)).toContain('lim');
    expect(texts(svg)).toContain('n');
  });

  it('draws the \\varinjlim under-arrow as a stretched text glyph', () => {
    const svg = render('\\varinjlim_{i}');
    const arrow = Array.from(svg.querySelectorAll('text')).find((node) => node.textContent === '→');
    expect(arrow).toBeDefined();
    expect(arrow!.getAttribute('textLength')).not.toBeNull();
    expect(arrow!.getAttribute('lengthAdjust')).toBe('spacingAndGlyphs');
    expect(texts(svg)).toContain('i');
  });

  it('keeps the var*lim limits inside the operator box (no macro wrapper)', () => {
    const svg = render('\\varliminf_{n}');
    expect(roles(svg, 'underline')).toHaveLength(1);
    expect(texts(svg)).toContain('lim');
    expect(texts(svg)).toContain('n');
  });

  // 5-Q14 N5：显式 \nolimits 走 sub-sup 分支时，本体装饰（线/箭头）仍须绘制。
  it('keeps the \\varinjlim under-arrow with explicit \\nolimits', () => {
    const svg = render('\\varinjlim\\nolimits_{i}');
    const arrow = Array.from(svg.querySelectorAll('text')).find((node) => node.textContent === '→');
    expect(arrow).toBeDefined();
    expect(arrow!.getAttribute('textLength')).not.toBeNull();
    expect(texts(svg)).toContain('i');
  });

  it('keeps the \\varlimsup overline with explicit \\nolimits', () => {
    const svg = render('\\varlimsup\\nolimits_{n}');
    expect(roles(svg, 'overline')).toHaveLength(1);
    expect(texts(svg)).toContain('lim');
    expect(texts(svg)).toContain('n');
  });
});
