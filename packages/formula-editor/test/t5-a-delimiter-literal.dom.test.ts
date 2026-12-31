// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { render as renderReadonly } from '../src/readonly';

/**
 * T5-A DOM 验收：null delimiter（`.`）不产生空 `<text>`；
 * `<`/`>` 作定界符以 `⟨`/`⟩` 字形绘制；`/` `.` 字面正常渲染。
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

describe('T5-A delimiter rendering', () => {
  it('emits no delimiter text nodes for a double null delimiter', () => {
    const svg = render('\\left. x \\right.');
    expect(roles(svg, 'delimiter-open')).toHaveLength(0);
    expect(roles(svg, 'delimiter-close')).toHaveLength(0);
    expect(svg.textContent).toBe('x');
  });

  it('emits only the non-null side glyph', () => {
    const svg = render('\\left. x \\right|');
    expect(roles(svg, 'delimiter-open')).toHaveLength(0);
    const close = roles(svg, 'delimiter-close');
    expect(close).toHaveLength(1);
    expect(close[0].tagName.toLowerCase()).toBe('text');
    expect(close[0].textContent).toBe(cp(0x2223)); // ∣
  });

  it('renders < / > delimiter arguments as angle glyphs', () => {
    const svg = render('\\left< x \\right>');
    const open = roles(svg, 'delimiter-open');
    const close = roles(svg, 'delimiter-close');
    expect(open).toHaveLength(1);
    expect(close).toHaveLength(1);
    expect(open[0].textContent).toBe(cp(0x27e8)); // ⟨
    expect(close[0].textContent).toBe(cp(0x27e9)); // ⟩
  });

  it('renders \\big. with no glyph text and \\big< with the angle glyph', () => {
    for (const command of ['big', 'Big', 'bigg', 'Bigg']) {
      const svg = render('\\' + command + '. x');
      const texts = Array.from(svg.querySelectorAll('text')).map((node) => node.textContent);
      // D1：空字形不得产出空 `<text>`（冻结注意点②）。
      expect(texts).toEqual(['x']);
    }

    const angle = render('\\big< x');
    expect(angle.textContent).toContain(cp(0x27e8));
  });

  it('renders literal / and . atoms', () => {
    expect(render('a/b').textContent).toBe('a/b');
    expect(render('3.14').textContent).toBe('3.14');
  });
});
