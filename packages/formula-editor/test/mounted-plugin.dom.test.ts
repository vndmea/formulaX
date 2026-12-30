// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { createFormulaEditor } from '../src/browser';
import type { FormulaEditorPluginContext, FormulaEditorPluginState } from '../src/browser';

function node(tag = 'div'): HTMLElement {
  const el = document.createElement(tag);
  document.body.append(el);
  return el;
}

describe('mounted browser plugins', () => {
  it('uses controlled commands, semantic state, composition protection and disposal', async () => {
    const host = node();
    const states: FormulaEditorPluginState[] = [];
    let context!: FormulaEditorPluginContext;
    const editor = createFormulaEditor({
      el: host,
      plugins: [{
        id: 'mounted',
        mount(ctx) {
          context = ctx;
          const removeThrowingListener = ctx.subscribe(() => { throw new Error('listener error'); });
          const removeCapture = ctx.subscribe((state) => states.push(state));
          return () => {
            expect(ctx.signal.aborted).toBe(true);
            removeThrowingListener();
            removeCapture();
          };
        },
      }],
    });
    const { commands } = context;
    const input = host.querySelector('input')!;
    const other = node('button');

    expect(context.getState()).toEqual({
      canUndo: false, canRedo: false, mode: 'math', selection: 'caret', hasSingleMathRange: false, composing: false,
    });
    expect(states).toEqual([]);
    other.focus();
    expect(commands.insertLatex('')).toEqual({ ok: true, changed: false });
    expect(document.activeElement).toBe(other);
    expect(commands.insertLatex('xy')).toEqual({ ok: true, changed: true });
    expect(document.activeElement).toBe(input);
    expect(states).toHaveLength(1);

    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'a', ctrlKey: true, bubbles: true }));
    expect(context.getState()).toMatchObject({ selection: 'range', hasSingleMathRange: true });
    expect(commands.getSelectedMathLatex()).toBe('xy');
    other.focus();
    expect(commands.insertLatex('\\unknownFxCommand')).toMatchObject({ ok: false, reason: 'invalid' });
    expect(context.getState().selection).toBe('range');
    expect(document.activeElement).toBe(other);

    input.dispatchEvent(new CompositionEvent('compositionstart'));
    expect(context.getState().composing).toBe(true);
    expect(commands.insertLatex('3')).toEqual({ ok: false, reason: 'composing' });
    expect(commands.insertStructure({ type: 'symbol', command: 'pi' })).toBe(false);
    expect(commands.undo()).toBe(false);
    expect(commands.redo()).toBe(false);
    expect(commands.getSelectedMathLatex()).toBe(null);
    commands.focus();
    expect(document.activeElement).toBe(other);
    input.dispatchEvent(new CompositionEvent('compositionend', { data: '' }));

    expect(commands.insertLatex('\\mathbf{xy}')).toEqual({ ok: true, changed: true });
    expect(editor.getLatex()).toBe('\\mathbf{xy}');
    expect(commands.undo()).toBe(true);
    expect(editor.getLatex()).toBe('xy');
    expect(commands.redo()).toBe(true);
    const lastState = context.getState();
    editor.destroy();
    expect(context.getState()).toBe(lastState);
    expect(await Promise.resolve().then(() => commands.insertLatex('z'))).toEqual({ ok: false, reason: 'disposed' });
    host.remove();
    other.remove();
  });

  it('uses the requested slots in order and keeps legacy actions and external children', () => {
    const host = node();
    const slot = node();
    const existing = document.createElement('span');
    slot.append(existing);
    const remove = vi.fn();
    const create = vi.fn(() => remove);
    const editor = createFormulaEditor({
      el: host,
      layout: { toolbar: { position: 'bottom' } },
      plugins: [
        { id: 'legacy', actions: [{ id: 'fraction', label: 'Fraction', run: (commands) => commands.insertFraction() }] },
        { id: 'top', slot: 'top', mount: create },
        { id: 'bottom', mount: create },
        { id: 'external', slot, mount: create },
      ],
    });
    expect([...host.querySelector('.formula-editor')!.children].slice(0, 4).map((child) =>
      child.getAttribute('data-fx-plugin') ?? child.getAttribute('data-fx-role'),
    )).toEqual(['top', 'surface', 'toolbar', 'bottom']);
    expect(host.querySelectorAll('button')).toHaveLength(1);
    expect(slot.querySelector('[data-fx-plugin="external"]')).not.toBeNull();
    editor.destroy();
    editor.destroy();
    expect(remove).toHaveBeenCalledTimes(3);
    expect([...slot.children]).toEqual([existing]);
    const hidden = createFormulaEditor({
      el: host, layout: { toolbar: { visible: false } }, plugins: [{ id: 'hidden', slot, mount: create }],
    });
    expect(create).toHaveBeenCalledTimes(3);
    hidden.destroy();
    host.remove();
    slot.remove();
  });

  it('validates before mounting and unwinds a failed mount in reverse order', () => {
    const host = node();
    const slot = node();
    const spy = vi.fn();
    expect(() => createFormulaEditor({
      el: host, plugins: [
        { id: 'first', mount: spy },
        { id: 'detached', slot: document.createElement('div'), mount: spy },
      ],
    })).toThrow('connected HTMLElement');
    expect(spy).not.toHaveBeenCalled();

    const cleanup: string[] = [];
    const failure = new Error('mount failure');
    expect(() => createFormulaEditor({
      el: host, plugins: [
        { id: 'first', slot, mount: ({ signal }) => () => {
          expect(signal.aborted).toBe(true);
          cleanup.push('first');
        } },
        { id: 'second', slot, mount: () => () => { cleanup.push('second'); throw new Error('cleanup failure'); } },
        { id: 'broken', slot, mount: ({ signal }) => {
          signal.addEventListener('abort', () => cleanup.push('abort'), { once: true });
          throw failure;
        } },
      ],
    })).toThrow(failure);
    expect(cleanup).toEqual(['abort', 'second', 'first']);
    expect(slot.children).toHaveLength(0);
    expect(host.children).toHaveLength(0);
    createFormulaEditor({ el: host }).destroy();
    host.remove();
    slot.remove();
  });
});
