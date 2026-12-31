// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { createFormulaEditor } from '../src/browser';
import type { FormulaEditorHandle, FormulaEditorOptions } from '../src/browser';
import { MATHML_NS, OMML_NS } from '../src/mathml/contracts';
import { mountReadonly, render } from '../src/readonly';

const metrics = {
  measureText: (text: string, { fontSize }: { fontSize: number }) => ({
    width: text.length * fontSize / 2,
    height: fontSize,
  }),
};
const fraction = String.raw`\frac{x}{y}`;
const math = (body: string) => '<math xmlns="' + MATHML_NS + '">' + body + '</math>';

function host(owner = document): HTMLDivElement {
  return owner.body.appendChild(owner.createElement('div'));
}

function editorAt(container: HTMLElement, options: Partial<FormulaEditorOptions> = {}): FormulaEditorHandle {
  const editor = createFormulaEditor({ el: container, metrics, ...options });
  afterEditor.add(editor);
  return editor;
}

const afterEditor = new Set<FormulaEditorHandle>();

afterEach(() => {
  for (const editor of afterEditor) editor.destroy();
  afterEditor.clear();
  document.body.replaceChildren();
});

function key(input: HTMLInputElement, keyName: string, ctrlKey = false): void {
  input.dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, cancelable: true, key: keyName, ctrlKey }));
}

function clipboard(
  input: HTMLInputElement,
  type: 'copy' | 'cut' | 'paste',
  initial: Record<string, string> = {},
  rejectHtml = false,
): Map<string, string> {
  const contents = new Map(Object.entries(initial));
  const event = new Event(type, { bubbles: true, cancelable: true });
  Object.defineProperty(event, 'clipboardData', {
    value: {
      getData: (format: string) => contents.get(format) ?? '',
      setData(format: string, value: string) {
        if (rejectHtml && format === 'text/html') throw new Error('HTML format is unavailable');
        contents.set(format, value);
      },
    },
  });
  expect(input.dispatchEvent(event)).toBe(false);
  return contents;
}

describe('T15 accessibility and browser clipboard', () => {
  it('pairs synchronous SVG without changing default output and keeps native MathML names', () => {
    const original = render(fraction, { document, metrics });
    const result = render(fraction, { document, metrics, mathml: true });
    expect(original.ok && result.ok).toBe(true);
    if (!original.ok || !result.ok || !result.mathmlElement) throw new Error('Missing rendering pair');
    expect(original.mathmlElement).toBeUndefined();
    expect(result.element.getAttribute('aria-hidden')).toBe('true');
    const container = host();
    container.append(result.element, result.mathmlElement);
    const structure = result.mathmlElement.querySelector('mfrac');
    expect(structure?.namespaceURI).toBe(MATHML_NS);
    expect(result.mathmlElement.getAttribute('aria-hidden')).toBeNull();
    expect(result.mathmlElement.style.clipPath).toBe('inset(50%)');
    expect(result.mathmlElement.hidden).toBe(false);
    expect(result.mathmlElement.querySelector('annotation')).toBeNull();
    const paint = result.element.cloneNode(true) as SVGElement;
    paint.removeAttribute('aria-hidden');
    expect(paint.outerHTML).toBe(original.element.outerHTML);
  });

  it('updates and removes the mounted track, keeps existing peers and honors iframe ownership', () => {
    const iframe = document.body.appendChild(document.createElement('iframe'));
    const owner = iframe.contentDocument!;
    const container = host(owner);
    const marker = container.appendChild(owner.createElement('span'));
    const mounted = mountReadonly(fraction, { container, metrics, mathml: true });
    if (!mounted.ok) throw new Error('Mount failed');
    const initial = container.querySelector('math')!;
    expect(initial.ownerDocument).toBe(owner);
    expect(container.querySelector('svg')?.parentElement).toBe(initial.parentElement?.parentElement);
    expect(mounted.update('\\frac{', { mathml: false }).ok).toBe(false);
    expect(container.querySelector('math')).toBe(initial);
    expect(mounted.update('\\sqrt{z}', {}).ok).toBe(true);
    expect(container.querySelectorAll('math')).toHaveLength(1);
    expect(container.querySelector('msqrt')?.textContent).toBe('z');
    expect(mounted.update('\\sqrt{z}', { mathml: false }).ok).toBe(true);
    expect(container.querySelector('math')).toBeNull();
    expect(container.lastElementChild?.localName).toBe('svg');
    expect(container.querySelector('svg')?.getAttribute('aria-hidden')).toBeNull();
    expect(mounted.update('\\sqrt{z}', { mathml: true, display: 'inline' }).ok).toBe(true);
    expect(container.querySelector('math')?.getAttribute('display')).toBe('inline');
    mounted.destroy();
    expect(Array.from(container.children)).toEqual([marker]);
  });

  it('exposes an external equation label once while hiding its duplicate drawing', () => {
    const container = host();
    const mounted = mountReadonly('x', {
      container, metrics, mathml: true, display: 'block', numbered: true, numberPlacement: 'external',
    });
    if (!mounted.ok) throw new Error('Mount failed');
    expect(container.querySelector('.formula-readonly__numbering')?.getAttribute('aria-hidden')).toBe('true');
    expect(container.querySelector('.formula-mathml__numbers')?.textContent).toBe('Equation (1)');
    expect(container.querySelector('math')?.textContent).toBe('x');
    expect(mounted.update('x', { mathml: false, display: 'block', numbered: true, numberPlacement: 'external' }).ok).toBe(true);
    expect(container.querySelector('.formula-readonly__numbering')?.getAttribute('aria-hidden')).toBeNull();
    mounted.destroy();
  });

  it('reuses a tree on navigation, replaces it on edits and exposes incomplete SVG fallback', () => {
    const container = host();
    const editor = editorAt(container, { mathml: true });
    const input = container.querySelector('input')!;
    expect(editor.loadLatex(fraction).ok).toBe(true);
    const math = container.querySelector('math')!;
    expect(math.namespaceURI).toBe(MATHML_NS);
    key(input, 'ArrowLeft');
    expect(container.querySelector('math')).toBe(math);
    expect(editor.loadLatex('z').ok).toBe(true);
    expect(container.querySelector('math')?.textContent).toBe('z');
    expect(container.querySelectorAll('math')).toHaveLength(1);
    expect(editor.insertFraction()).toBe(true);
    expect(container.querySelector('math')).toBeNull();
    const svg = container.querySelector('svg')!;
    expect(svg.getAttribute('aria-hidden')).toBeNull();
    expect(svg.getAttribute('aria-label')).toBe('Incomplete formula');
    editor.destroy();
    expect(container.children).toHaveLength(0);
  });

  it('prioritizes external HTML, handles plain OMML, and uses one undo step per paste', () => {
    const container = host();
    const editor = editorAt(container);
    const input = container.querySelector('input')!;
    expect(editor.loadLatex('a').ok).toBe(true);
    key(input, 'a', true);
    const selection = editor.getSelection();
    clipboard(input, 'paste', {
      'text/html': '<div>' + math('<mfrac><mi>x</mi><mi>y</mi></mfrac>') + '</div>',
      'text/plain': 'z',
    });
    expect(editor.save()).toEqual({ ok: true, latex: fraction });
    key(input, 'z', true);
    expect(editor.save()).toEqual({ ok: true, latex: 'a' });
    expect(editor.getSelection()).toEqual(selection);
    clipboard(input, 'paste', {
      'text/plain': '<m:oMath xmlns:m="' + OMML_NS + '"><m:r><m:t>b</m:t></m:r></m:oMath>',
    });
    expect(editor.save()).toEqual({ ok: true, latex: 'b' });
  });

  it('rejects incomplete math XML without touching history and accepts an independent plain representation', () => {
    const container = host();
    const editor = editorAt(container);
    const input = container.querySelector('input')!;
    expect(editor.loadLatex('a').ok).toBe(true);
    const selection = editor.getSelection();
    const before = editor.canUndo();
    const broken = '<math xmlns="' + MATHML_NS + '"><mfrac><mi>x</mi>';
    clipboard(input, 'paste', { 'text/plain': broken });
    expect(editor.save()).toEqual({ ok: true, latex: 'a' });
    expect(editor.getSelection()).toEqual(selection);
    expect(editor.canUndo()).toBe(before);
    expect(container.querySelector('[role=status]')?.textContent).toContain('Cannot paste formula markup');
    clipboard(input, 'paste', { 'text/html': broken, 'text/plain': 'é'.repeat(17000) });
    expect(container.querySelector('[role=status]')?.textContent).toContain('fallback exceeds');
    expect(editor.getSelection()).toEqual(selection);
    expect(editor.canUndo()).toBe(before);
    key(input, 'a', true);
    clipboard(input, 'paste', { 'text/html': broken, 'text/plain': 'z' });
    expect(editor.save()).toEqual({ ok: true, latex: 'z' });
    key(input, 'a', true);
    clipboard(input, 'paste', { 'text/plain': '<x' });
    expect(editor.save()).toEqual({ ok: true, latex: '<x' });
  });

  it('keeps source spelling for matching presentation even if the clipboard adds an HTML wrapper', () => {
    const container = host();
    const editor = editorAt(container, { clipboardMathML: true });
    const input = container.querySelector('input')!;
    const alternate = '\\dfrac{x}{y}';
    expect(editor.loadLatex(alternate).ok).toBe(true);
    key(input, 'a', true);
    const copied = clipboard(input, 'copy');
    expect(copied.get('text/plain')).toBe(alternate);
    expect(copied.get('text/html')).toBeTruthy();
    expect(editor.loadLatex('z').ok).toBe(true);
    key(input, 'a', true);
    clipboard(input, 'paste', {
      'text/html': '<meta charset="utf-8"><div>' + copied.get('text/html') + '</div>',
      'text/plain': alternate,
    });
    expect(editor.save()).toEqual({ ok: true, latex: alternate });
  });

  it('does not insert MathML into a text slot or interfere with a composition', () => {
    const container = host();
    const editor = editorAt(container);
    const input = container.querySelector('input')!;
    expect(editor.loadLatex('\\textup{word}').ok).toBe(true);
    key(input, 'ArrowLeft');
    clipboard(input, 'paste', { 'text/html': math('<mi>x</mi>') });
    expect(container.querySelector('[role=status]')?.textContent).toBe('Paste this formula in a mathematical slot.');
    expect(editor.save()).toEqual({ ok: true, latex: '\\textup{word}' });
    clipboard(input, 'paste', { 'text/plain': 'z' });
    expect(editor.save()).toEqual({ ok: true, latex: '\\textup{wordz}' });
    input.dispatchEvent(new CompositionEvent('compositionstart'));
    const composingPaste = new Event('paste', { bubbles: true, cancelable: true });
    Object.defineProperty(composingPaste, 'clipboardData', {
      get() { throw new Error('Composition must not read clipboard data'); },
    });
    expect(input.dispatchEvent(composingPaste)).toBe(true);
    expect(editor.save()).toEqual({ ok: true, latex: '\\textup{wordz}' });
    input.dispatchEvent(new CompositionEvent('compositionend'));
  });

  it('copies math only when enabled and still cuts when only the text/plain write works', () => {
    const container = host();
    const editor = editorAt(container, { clipboardMathML: true });
    const input = container.querySelector('input')!;
    expect(editor.loadLatex(fraction).ok).toBe(true);
    key(input, 'a', true);
    const copied = clipboard(input, 'copy');
    expect(copied.get('text/plain')).toBe(fraction);
    expect(copied.get('text/html')).toContain('<mfrac>');
    expect(copied.get('text/html')).not.toContain('annotation');
    expect(clipboard(input, 'cut', {}, true).get('text/plain')).toBe(fraction);
    expect(editor.save()).toEqual({ ok: false, reason: 'empty' });
    key(input, 'z', true);
    expect(editor.save()).toEqual({ ok: true, latex: fraction });

    const basic = host();
    const normal = editorAt(basic);
    expect(normal.loadLatex('x').ok).toBe(true);
    const normalInput = basic.querySelector('input')!;
    key(normalInput, 'a', true);
    expect(Array.from(clipboard(normalInput, 'copy'))).toEqual([['text/plain', 'x']]);
  });
});
