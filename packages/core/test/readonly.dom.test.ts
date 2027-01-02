import { expect, it } from 'vitest';
import { createFormulaEditor } from '../src/browser';
import { parseLatex } from '../src/kernel/latex/parse';
import { mountReadonly, render } from '../src/readonly';
import type { RenderOptions, RenderResult } from '../src/readonly';
import { createSvgView } from '../src/view/svg';

function fixedMetrics() {
  return {
    measureText: (text: string, style: { fontSize: number }) => ({
      width: text.length * style.fontSize * 0.5,
      height: style.fontSize,
    }),
  };
}

const SAMPLES = ['\\frac{a}{b}', '\\sqrt[3]{x}', 'x_{n}^{2}', '\\left(a\\right)'];

function stripNodeIds(html: string): string {
  return html.replace(/ data-fx-(?:node|row)-id="[^"]*"/g, '');
}

function mustSucceed(result: RenderResult): asserts result is { ok: true; element: SVGElement } {
  if (!result.ok) {
    throw new Error('expected render to succeed, got diagnostics: ' + JSON.stringify(result.diagnostics));
  }
}

it('paints valid SVG geometry when an explicit align row gap exceeds the drawing range', () => {
  const gap = '1' + '0'.repeat(307) + 'em';
  const source = String.raw`\begin{align}a\\[${gap}]b\end{align}`;
  const metrics = fixedMetrics();
  const result = render(source, { document, metrics, fontSize: 32 });
  mustSucceed(result);
  expect(result.element.outerHTML).not.toMatch(/NaN|Infinity/);
  const height = Number(result.element.getAttribute('height'));
  expect(height).toBeGreaterThan(64);
  expect(result.element.getAttribute('viewBox')).toContain(String(height));
  expect(Array.from(result.element.querySelectorAll('text'), (text) => text.textContent))
    .toEqual(['a', 'b', '(1)', '(2)']);
  const parsed = parseLatex(source);
  if (!parsed.ok) throw new Error('expected align to parse');
  const editor = createSvgView(document, metrics, { fontSize: 32 });
  try {
    editor.sync(parsed.doc, { rowId: parsed.doc.root.id, offset: 0 });
    const svg = editor.getElement();
    expect(svg.outerHTML).not.toMatch(/NaN|Infinity/);
    expect(svg.getAttribute('viewBox')).toBe('0 0 96 1048648');
    expect(result.element.getAttribute('viewBox')).toBe('-6 0 104 1048653');
  } finally {
    editor.destroy();
  }
});

it('renders box geometry identical to the editor view under fixed metrics', () => {
  for (const latex of SAMPLES) {
    const metrics = fixedMetrics();
    const parsed = parseLatex(latex);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) {
      continue;
    }
    const view = createSvgView(document, metrics);
    view.sync(parsed.doc, { rowId: parsed.doc.root.id, offset: 0 });
    const editorWrapper = (view.getElement().children[1] as SVGGElement).firstElementChild as SVGGElement;

    const readonly = render(latex, { document, metrics });
    mustSucceed(readonly);
    const readonlyWrapper = readonly.element.firstElementChild as SVGGElement;

    expect(stripNodeIds(readonlyWrapper.innerHTML)).toBe(stripNodeIds(editorWrapper.innerHTML));
    view.destroy();
  }
});

it('readonly views are deterministic, feedback-free, coexistent and session-free', () => {
  const metrics = fixedMetrics();
  const first = render('\\frac{a}{b}', { document, metrics });
  const second = render('\\frac{a}{b}', { document, metrics });
  mustSucceed(first);
  mustSucceed(second);
  document.body.append(first.element, second.element);

  expect(stripNodeIds(first.element.outerHTML)).toBe(stripNodeIds(second.element.outerHTML));
  expect(first.element.querySelectorAll('[data-fx-role="caret"], [data-fx-role="selection"]').length).toBe(0);
  expect(document.querySelectorAll('.formula-editor').length).toBe(0);
  expect(document.querySelectorAll('.formula-editor__svg').length).toBe(0);

  const html = stripNodeIds(first.element.outerHTML);
  first.element.remove();
  second.element.remove();
  const third = render('\\frac{a}{b}', { document, metrics });
  mustSucceed(third);
  expect(stripNodeIds(third.element.outerHTML)).toBe(html);
  third.element.remove();
});

it('renders required slots as inactive dashed placeholders', () => {
  const metrics = fixedMetrics();
  const result = render('\\sqrt{}', { document, metrics });
  mustSucceed(result);
  document.body.appendChild(result.element);
  const placeholder = result.element.querySelector('[data-fx-box="placeholder"]');
  expect(placeholder).not.toBeNull();
  const rect = placeholder!.querySelector('rect');
  expect(rect!.getAttribute('stroke-dasharray')).toBe('4 3');
  expect(rect!.getAttribute('fill')).toBe('rgba(37, 99, 235, 0.05)');
  expect(rect!.getAttribute('stroke')).toBe('#9ca3af');
  result.element.remove();
});

it('maxWidth wraps readonly output through the shared layout rules', () => {
  const metrics = fixedMetrics();
  const plain = render('\\frac{a}{b}+\\sqrt{abc}', { document, metrics });
  const narrow = render('\\frac{a}{b}+\\sqrt{abc}', { document, metrics, maxWidth: 40 });
  mustSucceed(plain);
  mustSucceed(narrow);
  expect(narrow.element.getAttribute('width')).not.toBe(plain.element.getAttribute('width'));
  expect(Number(narrow.element.getAttribute('height'))).toBeGreaterThan(Number(plain.element.getAttribute('height')));
});

it('reserves ink space for a fitting numbered line while keeping true overflow scrollable', () => {
  const host = document.createElement('div');
  Object.defineProperty(host, 'clientWidth', { value: 180 });
  document.body.appendChild(host);
  const mounted = mountReadonly('x+1', { container: host, metrics: fixedMetrics(), display: 'block', numbered: true });
  if (!mounted.ok) throw new Error('expected x+1 to mount');
  try {
    const viewport = host.querySelector<HTMLElement>('.formula-readonly__viewport')!;
    const svg = viewport.querySelector('.formula-readonly__svg')!;
    expect(Number(svg.getAttribute('width'))).toBeLessThanOrEqual(180);
    expect(viewport.style.overflowX).toBe('');
    expect(svg.querySelector('[data-fx-box="equationNumber"]')?.textContent).toBe('(1)');
    expect(mounted.update(String.raw`	ext{unsplittable content wider than the container}`).ok).toBe(true);
    expect(Number(svg.getAttribute('width'))).toBeGreaterThan(180);
    expect(viewport.style.overflowX).toBe('auto');
    expect(viewport.getAttribute('tabindex')).toBe('0');
  } finally {
    mounted.destroy();
    host.remove();
  }
});

it('full editor and readonly render identical boxes with injected fixed metrics', () => {
  const host = document.createElement('div');
  document.body.appendChild(host);
  const metrics = fixedMetrics();
  const editor = createFormulaEditor({ el: host, metrics });
  const latex = '\\frac{a}{b}+\\sqrt{x}';
  expect(editor.loadLatex(latex)).toMatchObject({ ok: true });

  const readonly = render(latex, { document, metrics });
  mustSucceed(readonly);

  const editorSvg = host.querySelector('.formula-editor__svg') as SVGSVGElement;
  const editorWrapper = (editorSvg.children[1] as SVGGElement).firstElementChild as SVGGElement;
  const readonlyWrapper = readonly.element.firstElementChild as SVGGElement;
  expect(stripNodeIds(readonlyWrapper.innerHTML)).toBe(stripNodeIds(editorWrapper.innerHTML));

  const editorBoxCount = editorSvg.querySelectorAll('[data-fx-box]').length;
  expect(readonly.element.querySelectorAll('[data-fx-box]').length).toBe(editorBoxCount);
  expect(editorSvg.querySelector('[data-fx-role="caret"]')).not.toBeNull();
  expect(readonly.element.querySelector('[data-fx-role="caret"]')).toBeNull();

  editor.destroy();
  host.remove();
});

it('createFormulaEditor rejects an invalid injected metrics object', () => {
  const host = document.createElement('div');
  document.body.appendChild(host);
  try {
    expect(() => createFormulaEditor({ el: host, metrics: {} as never })).toThrow(TypeError);
  } finally {
    host.remove();
  }
});

it('returns positioned diagnostics and produces no view', () => {
  const metrics = fixedMetrics();
  const unclosed = render('\\frac{a}{b', { document, metrics });
  expect(unclosed.ok).toBe(false);
  if (!unclosed.ok) {
    expect(unclosed.diagnostics).toHaveLength(1);
    expect(unclosed.diagnostics[0].type).toBe('unclosed-group');
    expect(unclosed.diagnostics[0].position).toBe(10);
  }
  // \varepsilon 与 \operatorname{foo} 均已支持，不能作为
  // unsupported；改用表外需信任命令 \htmlClass（覆盖路线登记为需信任，不在批次内）。
  const unknown = render('\\htmlClass{a}{b}', { document, metrics });
  expect(unknown.ok).toBe(false);
  if (!unknown.ok) {
    expect(unknown.diagnostics[0].type).toBe('unsupported-command');
    expect(unknown.diagnostics[0].position).toBe(0);
  }
  const invalid = render('a@b', { document, metrics });
  expect(invalid.ok).toBe(false);
  if (!invalid.ok) {
    expect(invalid.diagnostics[0].type).toBe('invalid-character');
    expect(invalid.diagnostics[0].position).toBe(1);
  }
  expect(document.body.querySelector('svg')).toBeNull();
});

it('render validates its inputs', () => {
  const metrics = fixedMetrics();
  expect(() => render(42 as unknown as string, { document, metrics })).toThrow(TypeError);
  expect(() => render('a', undefined as unknown as RenderOptions)).toThrow(TypeError);
  expect(() => render('a', { document, metrics: {} as never })).toThrow(TypeError);
  expect(() => render('a', { document: {} as unknown as Document, metrics })).toThrow(TypeError);
});
