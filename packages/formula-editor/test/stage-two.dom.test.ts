import { expect, it } from 'vitest';
import { createFormulaEditor } from '../src/browser';

it('EDITOR-004 AC06/AC07 commits composition once and isolates cancellation and rejection', () => {
  const a = document.createElement('div');
  const b = document.createElement('div');
  document.body.append(a, b);
  const first = createFormulaEditor({ el: a });
  const second = createFormulaEditor({ el: b });
  const input = a.querySelector('input')!;
  const other = b.querySelector('input')!;
  function compose(target: HTMLInputElement, data: string): void {
    target.dispatchEvent(new CompositionEvent('compositionstart'));
    target.dispatchEvent(new InputEvent('beforeinput', {
      inputType: 'insertCompositionText', data, isComposing: true, cancelable: true,
    }));
    target.dispatchEvent(new CompositionEvent('compositionend', { data }));
    if (data) {
      target.dispatchEvent(new InputEvent('beforeinput', { inputType: 'insertText', data, cancelable: true }));
    }
  }

  try {
    first.loadLatex('a');
    first.focus();
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'a', ctrlKey: true, cancelable: true }));
    const selected = first.getSelection();
    compose(input, '');
    expect(first.getSelection()).toEqual(selected);
    compose(input, 'x中');
    expect(first.getLatex()).toBe('a');
    expect(first.getSelection()).toEqual(selected);
    expect(a.querySelector('[role="status"]')?.textContent).toContain('unsupported');
    compose(input, 'ｘ２');
    expect(first.getLatex()).toBe('x2');
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'z', ctrlKey: true, cancelable: true }));
    expect(first.getLatex()).toBe('a');
    expect(first.getSelection()).toEqual(selected);
    input.dispatchEvent(new InputEvent('beforeinput', { inputType: 'insertText', data: 'ｘ２', cancelable: true }));
    expect(first.getLatex()).toBe('x2');
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'z', ctrlKey: true, cancelable: true }));
    expect(first.getLatex()).toBe('a');
    expect(first.getSelection()).toEqual(selected);
    expect(second.getLatex()).toBe('');
    second.focus();
    compose(other, 'ｂ');
    first.destroy();
    compose(other, 'ｃ');
    expect(second.getLatex()).toBe('bc');
  } finally {
    first.destroy();
    second.destroy();
    a.remove();
    b.remove();
  }
});
