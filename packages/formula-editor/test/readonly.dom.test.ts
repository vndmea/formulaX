import { expect, it } from 'vitest';
import { createFormulaEditor } from '../src/browser';
import { parseLatex } from '../src/kernel/latex/parse';
import { renderFormula } from '../src/readonly';
import type { RenderFormulaOptions, RenderFormulaResult } from '../src/readonly';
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

function mustSucceed(result: RenderFormulaResult): asserts result is { ok: true; element: SVGElement } {
  if (!result.ok) {
    throw new Error('expected renderFormula to succeed, got diagnostics: ' + JSON.stringify(result.diagnostics));
  }
}

it('T7-A paints valid SVG geometry when an explicit align row gap exceeds the drawing range', () => {
  const gap = '1' + '0'.repeat(307) + 'em';
  const source = String.raw`\begin{align}a\\[${gap}]b\end{align}`;
  const metrics = fixedMetrics();
  const result = renderFormula(source, { document, metrics, fontSize: 32 });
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

it('EDITOR-006 AC01 renders box geometry identical to the editor view under fixed metrics', () => {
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

    const readonly = renderFormula(latex, { document, metrics });
    mustSucceed(readonly);
    const readonlyWrapper = readonly.element.firstElementChild as SVGGElement;

    expect(stripNodeIds(readonlyWrapper.innerHTML)).toBe(stripNodeIds(editorWrapper.innerHTML));
    view.destroy();
  }
});

it('EDITOR-006 AC01 readonly views are deterministic, feedback-free, coexistent and session-free', () => {
  const metrics = fixedMetrics();
  const first = renderFormula('\\frac{a}{b}', { document, metrics });
  const second = renderFormula('\\frac{a}{b}', { document, metrics });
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
  const third = renderFormula('\\frac{a}{b}', { document, metrics });
  mustSucceed(third);
  expect(stripNodeIds(third.element.outerHTML)).toBe(html);
  third.element.remove();
});

it('EDITOR-006 AC01 renders required slots as inactive dashed placeholders', () => {
  const metrics = fixedMetrics();
  const result = renderFormula('\\sqrt{}', { document, metrics });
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

it('EDITOR-006 AC01 maxWidth wraps readonly output through the shared layout rules', () => {
  const metrics = fixedMetrics();
  const plain = renderFormula('\\frac{a}{b}+\\sqrt{abc}', { document, metrics });
  const narrow = renderFormula('\\frac{a}{b}+\\sqrt{abc}', { document, metrics, maxWidth: 40 });
  mustSucceed(plain);
  mustSucceed(narrow);
  expect(narrow.element.getAttribute('width')).not.toBe(plain.element.getAttribute('width'));
  expect(Number(narrow.element.getAttribute('height'))).toBeGreaterThan(Number(plain.element.getAttribute('height')));
});

it('EDITOR-006 AC01 full editor and readonly render identical boxes with injected fixed metrics', () => {
  const host = document.createElement('div');
  document.body.appendChild(host);
  const metrics = fixedMetrics();
  const editor = createFormulaEditor({ el: host, metrics });
  const latex = '\\frac{a}{b}+\\sqrt{x}';
  expect(editor.loadLatex(latex)).toMatchObject({ ok: true });

  const readonly = renderFormula(latex, { document, metrics });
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

it('EDITOR-006 AC02 returns positioned diagnostics and produces no view', () => {
  const metrics = fixedMetrics();
  const unclosed = renderFormula('\\frac{a}{b', { document, metrics });
  expect(unclosed.ok).toBe(false);
  if (!unclosed.ok) {
    expect(unclosed.diagnostics).toHaveLength(1);
    expect(unclosed.diagnostics[0].type).toBe('unclosed-group');
    expect(unclosed.diagnostics[0].position).toBe(10);
  }
  // \varepsilon 与 \operatorname{foo} 已分别进入 S5-A/S5-B 覆盖，不再锚定
  // unsupported；改用表外需信任命令 \htmlClass（覆盖路线登记为需信任，不在批次内）。
  const unknown = renderFormula('\\htmlClass{a}{b}', { document, metrics });
  expect(unknown.ok).toBe(false);
  if (!unknown.ok) {
    expect(unknown.diagnostics[0].type).toBe('unsupported-command');
    expect(unknown.diagnostics[0].position).toBe(0);
  }
  const invalid = renderFormula('a@b', { document, metrics });
  expect(invalid.ok).toBe(false);
  if (!invalid.ok) {
    expect(invalid.diagnostics[0].type).toBe('invalid-character');
    expect(invalid.diagnostics[0].position).toBe(1);
  }
  expect(document.body.querySelector('svg')).toBeNull();
});

it('renderFormula validates its inputs', () => {
  const metrics = fixedMetrics();
  expect(() => renderFormula(42 as unknown as string, { document, metrics })).toThrow(TypeError);
  expect(() => renderFormula('a', undefined as unknown as RenderFormulaOptions)).toThrow(TypeError);
  expect(() => renderFormula('a', { document, metrics: {} as never })).toThrow(TypeError);
  expect(() => renderFormula('a', { document: {} as unknown as Document, metrics })).toThrow(TypeError);
});
