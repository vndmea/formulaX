import { afterEach, describe, expect, it } from 'vitest';
import { createFormulaEditor } from '../src/browser';
import type { FormulaEditorHandle, FormulaEditorOptions } from '../src/browser';
import type { FormulaStructure } from '../src/kernel/types';
import { renderFormula } from '../src/readonly';
import type { RenderFormulaResult } from '../src/readonly';

// Phase-three DOM acceptance (EDITOR-005 structures + EDITOR-006 shared layout).
// Conventions and helpers follow readonly.dom.test.ts / editor.dom.test.ts.

function fixedMetrics() {
  return {
    measureText: (text: string, style: { fontSize: number }) => ({
      width: text.length * style.fontSize * 0.5,
      height: style.fontSize,
    }),
  };
}

function stripNodeIds(html: string): string {
  return html.replace(/ data-fx-(?:node|row)-id="[^"]*"/g, '');
}

function mustSucceed(result: RenderFormulaResult): asserts result is { ok: true; element: SVGElement } {
  if (!result.ok) {
    throw new Error('expected renderFormula to succeed, got diagnostics: ' + JSON.stringify(result.diagnostics));
  }
}

function makeEl(): HTMLElement {
  const el = document.createElement('div');
  document.body.appendChild(el);
  return el;
}

function mount(el: HTMLElement, options: Omit<FormulaEditorOptions, 'el'> = {}): FormulaEditorHandle {
  return createFormulaEditor({ el, ...options });
}

function getInput(el: HTMLElement): HTMLInputElement {
  const input = el.querySelector<HTMLInputElement>('input.formula-editor__input');
  if (!input) {
    throw new Error('editor input not found');
  }
  return input;
}

function typeChars(input: HTMLInputElement, data: string): Event {
  const event = new Event('beforeinput', { bubbles: true, cancelable: true });
  Object.defineProperty(event, 'inputType', { value: 'insertText' });
  Object.defineProperty(event, 'data', { value: data });
  input.dispatchEvent(event);
  return event;
}

function pressKey(
  input: HTMLInputElement,
  key: string,
  init: KeyboardEventInit = {},
): KeyboardEvent {
  const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...init });
  input.dispatchEvent(event);
  return event;
}

function renderStyles(latex: string): Array<{ text: string; fontStyle: string | null }> {
  const metrics = fixedMetrics();
  const result = renderFormula(latex, { document, metrics });
  mustSucceed(result);
  document.body.appendChild(result.element);
  return Array.from(result.element.querySelectorAll('text')).map((node) => ({
    text: node.textContent ?? '',
    fontStyle: node.getAttribute('font-style'),
  }));
}

afterEach(() => {
  document.body.innerHTML = '';
});

describe('phase-three DOM acceptance', () => {
  it('EDITOR-006 AC03 renders phase-three structures identically in the editor and readonly views', () => {
    const host = document.createElement('div');
    document.body.appendChild(host);
    const metrics = fixedMetrics();
    const editor = createFormulaEditor({ el: host, metrics });
    const samples = [
      '\\sum_{i=1}^{n}x',
      '\\lim_{x\\to0}f',
      '\\begin{pmatrix}a&b\\\\c&d\\end{pmatrix}',
      '\\begin{cases}a&b\\\\c&d\\end{cases}',
      '\\sin x+\\alpha',
      'a<b',
    ];

    for (const latex of samples) {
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
    }

    editor.destroy();
    host.remove();
  });

  it('EDITOR-005 AC04 exposes glyph font-style on rendered text atoms', () => {
    expect(renderStyles('x')).toEqual([{ text: 'x', fontStyle: 'italic' }]);
    expect(renderStyles('2')).toEqual([{ text: '2', fontStyle: 'normal' }]);
    expect(renderStyles('\\sin x')).toEqual([
      { text: 'sin', fontStyle: 'normal' },
      { text: 'x', fontStyle: 'italic' },
    ]);
    expect(renderStyles('\\alpha\\times')).toEqual([
      { text: 'α', fontStyle: 'italic' },
      { text: '×', fontStyle: 'normal' },
    ]);
  });

  it('EDITOR-005 AC06 renders empty matrix cells as dashed placeholders carrying the cell row id', () => {
    const metrics = fixedMetrics();

    const partial = renderFormula('\\begin{matrix}a&\\end{matrix}', { document, metrics });
    mustSucceed(partial);
    document.body.appendChild(partial.element);

    expect(partial.element.querySelectorAll('[data-fx-box="placeholder"]')).toHaveLength(1);
    const placeholder = partial.element.querySelector('[data-fx-box="placeholder"]');
    expect(placeholder).not.toBeNull();
    expect(placeholder!.querySelector('rect')?.getAttribute('stroke-dasharray')).toBe('4 3');

    const matrix = partial.element.querySelector('[data-fx-box="matrix"]');
    expect(matrix).not.toBeNull();
    const cells = Array.from(matrix!.children);
    expect(cells).toHaveLength(2);
    expect(cells[0].getAttribute('data-fx-box')).toBe('row');
    expect(cells[0].textContent).toBe('a');
    // The empty cell renders as a cell row slot holding the dashed placeholder.
    expect(cells[1].getAttribute('data-fx-box')).toBe('row');
    expect(Array.from(cells[1].children).map((child) => child.getAttribute('data-fx-box'))).toEqual([
      'placeholder',
    ]);
    // The placeholder carries the empty cell's row id, distinct from the filled cell.
    const emptyCellRowId = cells[1].getAttribute('data-fx-row-id');
    expect(emptyCellRowId).toBeTruthy();
    expect(placeholder!.getAttribute('data-fx-row-id')).toBe(emptyCellRowId);
    expect(placeholder!.getAttribute('data-fx-row-id')).not.toBe(cells[0].getAttribute('data-fx-row-id'));
    partial.element.remove();

    const empty = renderFormula('\\begin{matrix}\\end{matrix}', { document, metrics });
    mustSucceed(empty);
    document.body.appendChild(empty.element);
    // An empty environment degrades to a single 1x1 empty cell.
    expect(empty.element.querySelectorAll('[data-fx-box="placeholder"]')).toHaveLength(1);
    const emptyMatrix = empty.element.querySelector('[data-fx-box="matrix"]');
    expect(emptyMatrix?.children).toHaveLength(1);
    expect(emptyMatrix?.children[0].getAttribute('data-fx-box')).toBe('row');
    expect(emptyMatrix?.children[0].querySelector('[data-fx-box="placeholder"]')).not.toBeNull();
    empty.element.remove();
  });

  it('EDITOR-005 AC06/AC08 fills a 2x2 matrix template through Tab, arrows and typing, then saves it', () => {
    const el = makeEl();
    const editor = mount(el, { metrics: fixedMetrics() });
    const input = getInput(el);
    const svg = el.querySelector('.formula-editor__svg') as SVGSVGElement;

    expect(editor.insertStructure({ type: 'matrix', rows: 2, columns: 2, env: 'matrix' })).toBe(true);
    const matrix = svg.querySelector('[data-fx-box="matrix"]');
    expect(matrix).not.toBeNull();
    const cellIds = Array.from(matrix!.children).map((cell) => cell.getAttribute('data-fx-row-id'));
    expect(cellIds).toHaveLength(4);
    expect(editor.getSelection()).toEqual({ rowId: cellIds[0], offset: 0 });

    typeChars(input, 'a');
    expect(editor.getSelection()).toEqual({ rowId: cellIds[0], offset: 1 });
    expect(pressKey(input, 'Tab').defaultPrevented).toBe(true);
    expect(editor.getSelection()).toEqual({ rowId: cellIds[1], offset: 0 });
    typeChars(input, 'b');
    pressKey(input, 'Tab');
    expect(editor.getSelection()).toEqual({ rowId: cellIds[2], offset: 0 });
    typeChars(input, 'c');
    pressKey(input, 'Tab');
    expect(editor.getSelection()).toEqual({ rowId: cellIds[3], offset: 0 });

    // 矩阵内方向键：上/下移到同列相邻行的单元。
    pressKey(input, 'ArrowUp');
    expect(editor.getSelection()).toEqual({ rowId: cellIds[1], offset: 0 });
    pressKey(input, 'ArrowDown');
    expect(editor.getSelection()).toEqual({ rowId: cellIds[3], offset: 0 });

    typeChars(input, 'd');
    expect(pressKey(input, 'Tab').defaultPrevented).toBe(true);
    const rootRowId = svg.querySelector('[data-fx-box="row"]')?.getAttribute('data-fx-row-id');
    expect(editor.getSelection()).toEqual({ rowId: rootRowId, offset: 1 });

    expect(editor.save()).toEqual({ ok: true, latex: '\\begin{matrix}a&b\\\\c&d\\end{matrix}' });
    editor.destroy();
  });

  it('EDITOR-005 AC08 rejects invalid structure payloads atomically through the editor API', () => {
    const el = makeEl();
    const editor = mount(el, { metrics: fixedMetrics() });
    const input = getInput(el);
    typeChars(input, 'x');
    expect(editor.getLatex()).toBe('x');
    const selectionBefore = editor.getSelection();
    const canUndoBefore = editor.canUndo();

    const invalid: FormulaStructure[] = [
      { type: 'matrix', rows: 0, columns: 2, env: 'matrix' },
      { type: 'matrix', rows: 2, columns: 2, env: 'align' } as unknown as FormulaStructure,
      { type: 'operator' } as unknown as FormulaStructure,
      { type: 'function', name: 'sinn' },
      { type: 'symbol', command: 'htmlClass' },
    ];
    for (const structure of invalid) {
      expect(() => editor.insertStructure(structure)).not.toThrow();
      expect(editor.insertStructure(structure)).toBe(false);
      expect(editor.getLatex()).toBe('x');
    }
    expect(editor.getSelection()).toEqual(selectionBefore);
    expect(editor.canUndo()).toBe(canUndoBefore);

    // The editor stays usable after rejected payloads.
    typeChars(input, 'y');
    expect(editor.save()).toEqual({ ok: true, latex: 'xy' });
    editor.destroy();
  });

  it('EDITOR-005 AC03 fills an empty sum template through Tab and saves the operator', () => {
    const el = makeEl();
    const editor = mount(el, { metrics: fixedMetrics() });
    const input = getInput(el);
    const svg = el.querySelector('.formula-editor__svg') as SVGSVGElement;

    expect(editor.insertStructure({ type: 'operator', command: 'sum' })).toBe(true);
    const operator = svg.querySelector('[data-fx-box="operator"]');
    expect(operator).not.toBeNull();
    const limitRowIds = Array.from(operator!.children)
      .map((child) => child.getAttribute('data-fx-row-id'))
      .filter((rowId): rowId is string => rowId !== null);
    expect(limitRowIds).toHaveLength(2);
    expect(editor.getSelection()).toEqual({ rowId: limitRowIds[0], offset: 0 });

    typeChars(input, 'n');
    expect(pressKey(input, 'Tab').defaultPrevented).toBe(true);
    expect(editor.getSelection()).toEqual({ rowId: limitRowIds[1], offset: 0 });
    typeChars(input, 'm');
    expect(pressKey(input, 'Tab').defaultPrevented).toBe(true);
    const rootRowId = svg.querySelector('[data-fx-box="row"]')?.getAttribute('data-fx-row-id');
    expect(editor.getSelection()).toEqual({ rowId: rootRowId, offset: 1 });

    typeChars(input, 'x');
    expect(editor.save()).toEqual({ ok: true, latex: '\\sum_{n}^{m}x' });
    editor.destroy();
  });

  it('EDITOR-005 AC09/EDITOR-006 AC02 readonly rendering reports environment diagnostics and produces no view', () => {
    const metrics = fixedMetrics();
    const unclosed = renderFormula('\\begin{matrix}a', { document, metrics });
    expect(unclosed.ok).toBe(false);
    if (!unclosed.ok) {
      expect(unclosed.diagnostics).toHaveLength(1);
      expect(unclosed.diagnostics[0]).toMatchObject({ type: 'unclosed-environment', position: 15 });
      expect(unclosed.diagnostics[0].message).toContain('matrix');
    }

    const mismatched = renderFormula('\\begin{matrix}a\\end{pmatrix}', { document, metrics });
    expect(mismatched.ok).toBe(false);
    if (!mismatched.ok) {
      expect(mismatched.diagnostics[0]).toMatchObject({ type: 'mismatched-environment', position: 15 });
    }

    const unknown = renderFormula('\\begin{unsupported}x\\end{unsupported}', { document, metrics });
    expect(unknown.ok).toBe(false);
    if (!unknown.ok) {
      expect(unknown.diagnostics[0]).toMatchObject({ type: 'unsupported-command', position: 0 });
    }

    expect(document.body.querySelector('svg')).toBeNull();
  });

  it('EDITOR-005 AC04 keeps the function serialization space through editor load and save', () => {
    const el = makeEl();
    const editor = mount(el, { metrics: fixedMetrics() });
    expect(editor.loadLatex('\\sin x')).toEqual({ ok: true });
    expect(editor.getLatex()).toBe('\\sin x');
    expect(editor.save()).toEqual({ ok: true, latex: '\\sin x' });
    editor.destroy();
  });
});
