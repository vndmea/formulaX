// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { render as renderReadonly } from '../src/readonly';

/**
 * P11 DOM 验收：40 条命令式定界符以 <text> 字形绘制（不是 SVG path），
 * 尺寸档按字号放大；存量 `(`/`[` 组仍是 path（零回归）。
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

describe('P11 delimiter rendering', () => {
  it('draws \\left\\langle … \\right\\rangle as glyph text marks', () => {
    const svg = render('\\left\\langle x \\right\\rangle');
    const open = roles(svg, 'delimiter-open');
    const close = roles(svg, 'delimiter-close');
    expect(open).toHaveLength(1);
    expect(close).toHaveLength(1);
    expect(open[0].tagName.toLowerCase()).toBe('text');
    expect(open[0].textContent).toBe(cp(0x27e8));
    expect(close[0].textContent).toBe(cp(0x27e9));
    // 伸缩：字形按目标高度放大（body 高度 + 0.2em > 基础字号），字号大于正文。
    expect(Number(open[0].getAttribute('font-size'))).toBeGreaterThan(32);
    expect(open[0].getAttribute('text-anchor')).toBe('middle');
    // 无 path 元素承载该角色（字形记号不落在 path 通道）。
    expect(svg.querySelector('path[data-fx-role="delimiter-open"]')).toBeNull();
  });

  it('keeps the legacy (…) group on the SVG path channel', () => {
    const svg = render('(x)');
    const open = roles(svg, 'delimiter-open');
    expect(open).toHaveLength(1);
    expect(open[0].tagName.toLowerCase()).toBe('path');
    expect(open[0].getAttribute('d')).toContain('Q');
    expect(open[0].textContent).toBe('');
  });

  it('renders a size command as one glyph text box with the level height', () => {
    const svg = render('\\Biggl\\langle');
    const text = svg.querySelector('[data-fx-box="delimiterSize"] text');
    expect(text).not.toBeNull();
    expect(text!.textContent).toBe(cp(0x27e8));
    expect(Number(text!.getAttribute('font-size'))).toBeCloseTo(32 * 3.0);
    expect(svg.querySelector('[data-fx-box="delimiterSize"] path')).toBeNull();
  });

  it('renders a mismatched pair with one glyph per side', () => {
    const svg = render('\\left( x \\right]');
    // 两侧都在旧字面集合内：保持 path 通道，但左右形状不同。
    const [open] = roles(svg, 'delimiter-open');
    const [close] = roles(svg, 'delimiter-close');
    expect(open.getAttribute('d')).toContain('Q');
    expect(close.getAttribute('d')).toContain('V');
  });
});
