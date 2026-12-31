import { JSDOM } from 'jsdom';
import { describe, expect, it, vi } from 'vitest';
import { parseLatex } from '../src';
import type { FontProvider } from '../src/layout';
import { renderSvg, SvgOutputLimitError, type SvgRenderResult } from '../src/svg';

function read(latex: string) {
  const parsed = parseLatex(latex);
  if (!parsed.ok) throw new Error(JSON.stringify(parsed.diagnostics));
  return parsed.doc;
}

function openSvg({ svg, width, height, depth }: SvgRenderResult): Element {
  const dom = new JSDOM(svg, { contentType: 'image/svg+xml' });
  const root = dom.window.document.documentElement;
  const viewBox = root.getAttribute('viewBox')?.split(' ').map(Number);
  expect(viewBox?.every(Number.isFinite)).toBe(true);
  expect(root.namespaceURI).toBe('http://www.w3.org/2000/svg');
  expect(Number(root.getAttribute('width'))).toBe(width);
  expect(Number(root.getAttribute('height'))).toBe(height + depth);
  expect(viewBox?.slice(2)).toEqual([width, height + depth]);
  return root;
}

describe('standalone SVG', () => {
  it('renders formula marks with a baseline and no runtime node IDs', () => {
    const latex = String.raw`\boxed{\frac{1}{2}+\sqrt{a}+\widehat{abc}}`;
    const initial = renderSvg(read(latex), { display: 'block' });
    expect(initial).toEqual(renderSvg(read(latex), { display: 'block' }));
    const root = openSvg(initial);
    expect(root.querySelector('title')?.textContent).toBe('Formula');
    expect(root.querySelectorAll('path,line').length).toBeGreaterThan(2);
    expect(root.querySelector('rect')).toBeNull();
    expect(initial.height).toBeGreaterThan(0);
    expect(initial.depth).toBeGreaterThan(0);
    expect(initial.svg).not.toContain('data-fx-');
  });

  it('supports a 320 px wrap target without shrinking indivisible content', () => {
    const doc = read('a+b+c+d+e+f+g+h+i+j+k+l+m+n+o+p+q+r+s+t+u+v+w+x+y+z');
    const wide = renderSvg(doc, { display: 'block' });
    const wrapped = renderSvg(doc, { display: 'block', maxWidth: 320 });
    const narrow = renderSvg(doc, { display: 'block', maxWidth: 120 });
    openSvg(narrow);
    expect(wrapped.width).toBeLessThan(wide.width);
    expect(narrow.width).toBeLessThan(wrapped.width);
    expect(narrow.depth).toBeGreaterThan(wrapped.depth);
    expect(wrapped.depth).toBeGreaterThan(wide.depth);
    const indivisible = read(String.raw`\frac{\text{supercalifragilisticexpialidocious}}{z}`);
    expect(renderSvg(indivisible, { maxWidth: 16 }).width).toBeGreaterThan(16);
  });

  it('measures below the first line baseline, including in numbered multiline layouts', () => {
    const doc = read(String.raw`\begin{gather}x\\ x\\ \frac{y}{z}\end{gather}`);
    for (const maxWidth of [undefined, 320]) {
      const result = renderSvg(doc, { display: 'block', maxWidth });
      expect(result.depth).toBeGreaterThan(result.height * 2);
      expect(openSvg(result).textContent).toContain('y');
    }
  });

  it('keeps a finite viewport for an empty formula', () => {
    const result = renderSvg(read(''));
    expect(result.width).toBeGreaterThanOrEqual(1);
    expect(result.height + result.depth).toBeGreaterThanOrEqual(1);
    openSvg(result);
  });

  it('escapes title attributes and content with XML round-trip replacement and whitespace', () => {
    const latex = String.raw`\verb|<&>"'|`;
    const informative = 'α <desc> & "quote" \' \r\n\t\u0000\uD800';
    const result = renderSvg(read(latex), { title: informative });
    const root = openSvg(result);
    const expected = informative.replace('\u0000\uD800', '\uFFFD\uFFFD');
    expect(root.getAttribute('aria-label')).toBe(expected);
    expect(root.querySelector('title')?.textContent).toBe(expected);
    expect(root.querySelector('text')?.textContent).toBe('<&>"\'');
    expect(root.querySelector('desc, script, foreignObject, image, animate')).toBeNull();
    expect(result.svg).not.toContain('<!DOCTYPE');
    expect(result.svg).toContain('&quot;quote&quot;');
  });

  it('uses only painted faces and validates embedded font CSS strings', () => {
    const fontProvider: FontProvider = {
      resolve: ({ text, fontStyle, fontWeight }) => ({
        text, fontStyle, fontWeight,
        faceId: text === 'z' ? 'hidden' : 'used', fontFamily: '"Sample Family"',
        metrics: { advance: 0.65, ascent: 0.7, descent: 0.3, ink: { left: 0, right: 0.6, top: -0.6, bottom: 0.1 } },
      }),
    };
    const activeFont = { family: '"Sample Family"', style: 'italic' as const, weight: 400, base64: 'd09GMg==' };
    const resolveFont = vi.fn(() => activeFont);
    const latex = String.raw`x+\phantom{z}`;
    const result = renderSvg(read(latex), { fontProvider, resolveFont });
    expect(openSvg(result).querySelector('style')?.textContent).toContain('url(data:font/woff2;base64,d09GMg==)');
    expect(resolveFont.mock.calls).toEqual([['used']]);
    const withoutFonts = renderSvg(read(latex), { fontProvider });
    expect(() => renderSvg(read(latex), {
      fontProvider, resolveFont, maxOutputBytes: Buffer.byteLength(withoutFonts.svg),
    })).toThrow(SvgOutputLimitError);
    expect(() => renderSvg(read('x'), { fontProvider, resolveFont: () => ({
      ...activeFont, family: 'Sample;} bad',
    }) })).toThrow('Invalid embedded SVG font');
  });

  it('counts the entire SVG as UTF-8', () => {
    const doc = read(String.raw`\verb|é甲|`);
    const title = '例';
    const result = renderSvg(doc, { title });
    const size = Buffer.byteLength(result.svg);
    expect(renderSvg(doc, { title, maxOutputBytes: size })).toEqual(result);
    expect(() => renderSvg(doc, { title, maxOutputBytes: size - 1 })).toThrow(SvgOutputLimitError);
    for (const invalidWidth of [0, NaN, Infinity, 15.9, 4097]) {
      expect(() => renderSvg(doc, { maxWidth: invalidWidth })).toThrow(RangeError);
    }
    expect(renderSvg(doc, { maxWidth: 4096 }).svg).toBeTruthy();
  });
});
