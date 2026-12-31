// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { createFormulaEditor } from '../src/browser';
import type {
  FormulaEditorHandle,
  FormulaEditorOptions,
  FormulaEditorPlugin,
} from '../src/browser';

afterEach(() => {
  document.body.innerHTML = '';
});

function makeEl(host?: HTMLElement): HTMLElement {
  const el = document.createElement('div');
  (host ?? document.body).appendChild(el);
  return el;
}

function mount(
  el: HTMLElement,
  options: Omit<FormulaEditorOptions, 'el'> = {},
): FormulaEditorHandle {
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

const fractionPlugin: FormulaEditorPlugin = {
  id: 'math',
  actions: [
    {
      id: 'insert-fraction',
      label: '插入分数',
      run: (commands) => {
        commands.insertFraction();
      },
    },
  ],
};

describe('EDITOR-001/002 DOM acceptance', () => {
  it('AC10/B01/B33 mounts inside the host container, keeps host children and remounts cleanly', () => {
    const el = makeEl();
    const marker = document.createElement('span');
    marker.className = 'host-marker';
    el.appendChild(marker);

    const first = mount(el);
    expect(el.querySelectorAll('.host-marker')).toHaveLength(1);
    expect(el.querySelectorAll('.formula-editor')).toHaveLength(1);
    first.focus();
    first.destroy();

    expect(el.querySelectorAll('.formula-editor')).toHaveLength(0);
    expect(el.querySelectorAll('input')).toHaveLength(0);
    expect(el.querySelectorAll('.host-marker')).toHaveLength(1);

    const second = mount(el);
    second.loadLatex('x');
    expect(el.querySelectorAll('.formula-editor')).toHaveLength(1);
    expect(second.save()).toEqual({ ok: true, latex: 'x' });
    second.destroy();
  });

  it('AC01 types through the input and saves only the LaTeX', () => {
    const el = makeEl();
    const editor = mount(el);
    const input = getInput(el);
    editor.focus();
    expect(document.activeElement).toBe(input);
    typeChars(input, 'x');
    expect(editor.getSelection()).toMatchObject({ offset: 1 });
    expect(editor.save()).toEqual({ ok: true, latex: 'x' });
    editor.destroy();
  });

  it('AC08/B31/B32 two instances stay isolated and destroying one keeps the other usable', () => {
    const elA = makeEl();
    const elB = makeEl();
    const a = mount(elA);
    const b = mount(elB);
    typeChars(getInput(elA), 'a');
    typeChars(getInput(elB), 'b');
    expect(a.save()).toEqual({ ok: true, latex: 'a' });
    expect(b.save()).toEqual({ ok: true, latex: 'b' });
    pressKey(getInput(elA), 'z', { ctrlKey: true });
    expect(a.getLatex()).toBe('');
    expect(b.getLatex()).toBe('b');
    a.destroy();
    expect(elA.querySelectorAll('.formula-editor')).toHaveLength(0);
    expect(elB.querySelectorAll('.formula-editor')).toHaveLength(1);
    expect(b.save()).toEqual({ ok: true, latex: 'b' });
    b.destroy();
  });

  it('AC09 reopening from the saved string rebuilds the formula with fresh history', () => {
    const el = makeEl();
    const first = mount(el);
    first.loadLatex('\\frac{a}{b}');
    const saved = first.save();
    expect(saved.ok).toBe(true);
    first.destroy();
    const secondEl = makeEl();
    const second = mount(secondEl);
    if (saved.ok) {
      expect(second.loadLatex(saved.latex)).toEqual({ ok: true });
    }
    expect(second.getLatex()).toBe('\\frac{a}{b}');
    expect(second.canUndo()).toBe(false);
    expect(second.save()).toEqual({ ok: true, latex: '\\frac{a}{b}' });
    second.destroy();
  });

  it('AC11/B10 empty save fails and Tab without a target is left to the browser', () => {
    const el = makeEl();
    const editor = mount(el);
    const input = getInput(el);
    editor.focus();
    expect(editor.save()).toEqual({ ok: false, reason: 'empty' });
    const tab = pressKey(input, 'Tab');
    expect(tab.defaultPrevented).toBe(false);
    expect(editor.getLatex()).toBe('');
    expect(editor.canUndo()).toBe(false);

    expect(editor.loadLatex('\\frac{}{}')).toEqual({ ok: true });
    const before = editor.getSelection();
    const withTarget = pressKey(input, 'Tab');
    expect(withTarget.defaultPrevented).toBe(true);
    expect(editor.getSelection()?.rowId).not.toBe(before?.rowId);
    editor.destroy();
  });

  it('AC03 incomplete save moves focus to the empty slot', () => {
    const el = makeEl();
    const editor = mount(el);
    const input = getInput(el);
    editor.loadLatex('\\frac{a}{}');
    const result = editor.save();
    expect(result).toMatchObject({ ok: false, reason: 'incomplete' });
    expect(document.activeElement).toBe(input);
    editor.destroy();
  });

  it('C01/A04/B03/B04/B05 invalid el, duplicate instance and repeated destroy are guarded', () => {
    expect(() => createFormulaEditor({ el: null as unknown as HTMLElement })).toThrow(TypeError);
    expect(() => createFormulaEditor({} as FormulaEditorOptions)).toThrow(TypeError);
    expect(() =>
      createFormulaEditor({
        el: document.createElementNS('http://www.w3.org/2000/svg', 'svg') as unknown as HTMLElement,
      }),
    ).toThrow(TypeError);

    const el = makeEl();
    const first = mount(el);
    typeChars(getInput(el), 'x');
    expect(() => mount(el)).toThrow(/already hosts a live formula editor instance/);
    expect(first.save()).toEqual({ ok: true, latex: 'x' });

    first.focus();
    first.destroy();
    expect(() => first.destroy()).not.toThrow();
    expect(el.querySelectorAll('.formula-editor')).toHaveLength(0);

    const second = mount(el);
    second.destroy();
  });

  it('B35 a detached element can mount, then focus and edit after attaching', () => {
    const el = document.createElement('div');
    const editor = mount(el);
    editor.loadLatex('x');
    document.body.appendChild(el);
    editor.focus();
    const input = getInput(el);
    expect(document.activeElement).toBe(input);
    typeChars(input, 'y');
    expect(editor.getLatex()).toBe('xy');
    editor.destroy();
  });

  it('EDITOR-002-AC01 a bare el renders no toolbar and edits normally', () => {
    const el = makeEl();
    const editor = mount(el);
    expect(el.querySelector('[data-fx-role="toolbar"]')).toBeNull();
    expect(el.querySelectorAll('button')).toHaveLength(0);
    typeChars(getInput(el), 'x');
    expect(editor.save()).toEqual({ ok: true, latex: 'x' });
    editor.destroy();
  });

  it('EDITOR-002-AC02/B37/B38 toolbar position follows config and hiding removes it', () => {
    const topEl = makeEl();
    const top = mount(topEl, { plugins: [fractionPlugin] });
    const topRoot = topEl.querySelector('.formula-editor');
    expect(topRoot?.children[0]?.getAttribute('data-fx-role')).toBe('toolbar');
    top.destroy();

    const bottomEl = makeEl();
    const bottom = mount(bottomEl, {
      plugins: [fractionPlugin],
      layout: { toolbar: { position: 'bottom' } },
    });
    const bottomRoot = bottomEl.querySelector('.formula-editor');
    expect(bottomRoot?.children[1]?.getAttribute('data-fx-role')).toBe('toolbar');
    bottom.destroy();

    const hiddenEl = makeEl();
    const hidden = mount(hiddenEl, {
      plugins: [fractionPlugin],
      layout: { toolbar: { visible: false } },
    });
    expect(hiddenEl.querySelector('[data-fx-role="toolbar"]')).toBeNull();
    expect(hiddenEl.querySelectorAll('button')).toHaveLength(0);
    const tab = pressKey(getInput(hiddenEl), 'Tab');
    expect(tab.defaultPrevented).toBe(false);
    hidden.destroy();
  });

  it('EDITOR-002-AC03 className only lands on the instance root', () => {
    const elA = makeEl();
    const elB = makeEl();
    const a = mount(elA, { layout: { className: 'instance-a' } });
    const b = mount(elB, { layout: { className: 'instance-b' } });
    expect(elA.classList.contains('instance-a')).toBe(false);
    expect(elB.classList.contains('instance-b')).toBe(false);
    expect(elA.querySelector('.formula-editor')?.classList.contains('instance-a')).toBe(true);
    expect(elA.querySelector('.formula-editor')?.classList.contains('instance-b')).toBe(false);
    expect(elB.querySelector('.formula-editor')?.classList.contains('instance-b')).toBe(true);
    a.destroy();
    b.destroy();
  });

  it('EDITOR-002-AC04/B40/B41/B45 plugin actions follow button order and edit rules', () => {
    let frozen = false;
    const plugins: FormulaEditorPlugin[] = [
      {
        id: 'math',
        actions: [
          {
            id: 'frac',
            label: '插入分数',
            run: (commands) => {
              frozen = Object.isFrozen(commands);
              commands.insertFraction();
            },
          },
        ],
      },
      {
        id: 'focus',
        actions: [
          {
            id: 'focus',
            label: '聚焦',
            run: (commands) => {
              commands.focus();
            },
          },
        ],
      },
    ];
    const el = makeEl();
    const editor = mount(el, { plugins, layout: { className: 'themed' } });
    const buttons = Array.from(el.querySelectorAll('button'));
    expect(buttons.map((button) => button.textContent)).toEqual(['插入分数', '聚焦']);
    expect(buttons.map((button) => button.getAttribute('aria-label'))).toEqual([
      '插入分数',
      '聚焦',
    ]);
    buttons[0].click();
    expect(frozen).toBe(true);
    const input = getInput(el);
    expect(document.activeElement).toBe(input);
    typeChars(input, 'a');
    pressKey(input, 'Tab');
    typeChars(input, 'b');
    expect(editor.save()).toEqual({ ok: true, latex: '\\frac{a}{b}' });
    pressKey(input, 'z', { ctrlKey: true });
    expect(editor.save()).toMatchObject({ ok: false, reason: 'incomplete' });
    pressKey(input, 'y', { ctrlKey: true });
    expect(editor.save()).toEqual({ ok: true, latex: '\\frac{a}{b}' });
    expect(editor.getLatex()).toBe('\\frac{a}{b}');
    editor.destroy();
  });

  it('EDITOR-002-AC05/B42/B43 invalid configuration fails before touching the DOM', () => {
    const healthyEl = makeEl();
    const healthy = mount(healthyEl);
    healthy.loadLatex('ok');

    const el = makeEl();
    const marker = document.createElement('i');
    marker.className = 'host-content';
    el.appendChild(marker);

    const cases: Array<Omit<FormulaEditorOptions, 'el'>> = [
      { layout: { toolbar: { position: 'left' as unknown as 'top' } } },
      { plugins: [fractionPlugin, fractionPlugin] },
      { plugins: [{ id: 'dup', actions: [fractionPlugin.actions[0], fractionPlugin.actions[0]] }] },
    ];
    for (const options of cases) {
      expect(() => createFormulaEditor({ el, ...options })).toThrow(TypeError);
      expect(el.children).toHaveLength(1);
      expect(el.firstElementChild).toBe(marker);
      expect(el.querySelector('.formula-editor')).toBeNull();
    }
    expect(healthy.save()).toEqual({ ok: true, latex: 'ok' });
    const working = mount(el);
    expect(working.save()).toEqual({ ok: false, reason: 'empty' });
    working.destroy();
    healthy.destroy();
  });

  it('EDITOR-002-AC06/B44/B46 destroying a plugin instance removes its buttons and listeners', () => {
    const elA = makeEl();
    const elB = makeEl();
    const calls: string[] = [];
    const pluginA: FormulaEditorPlugin = {
      id: 'a',
      actions: [
        {
          id: 'a1',
          label: 'A1',
          run: () => {
            calls.push('a1');
          },
        },
      ],
    };
    const pluginB: FormulaEditorPlugin = {
      id: 'b',
      actions: [
        {
          id: 'b1',
          label: 'B1',
          run: () => {
            calls.push('b1');
          },
        },
      ],
    };
    const a = mount(elA, { plugins: [pluginA] });
    const b = mount(elB, { plugins: [pluginB] });
    const buttonA = elA.querySelector('button');
    const buttonB = elB.querySelector('button');
    if (!buttonA || !buttonB) {
      throw new Error('toolbar buttons missing');
    }
    buttonA.click();
    buttonB.click();
    expect(calls).toEqual(['a1', 'b1']);
    a.destroy();
    buttonA.click();
    expect(calls).toEqual(['a1', 'b1']);
    expect(elA.querySelector('button')).toBeNull();
    buttonB.click();
    expect(calls).toEqual(['a1', 'b1', 'b1']);
    expect(b.save()).toEqual({ ok: false, reason: 'empty' });
    b.destroy();
  });

  it('A06 mounting does not add global registries to the window', () => {
    const before = new Set(Object.keys(window));
    const el = makeEl();
    const editor = mount(el, { plugins: [fractionPlugin] });
    editor.destroy();
    const added = Object.keys(window).filter((key) => !before.has(key));
    expect(added).toEqual([]);
  });
});

describe('T7-A structural editing', () => {
  it('edits rows and columns through the mounted editor and keeps the terminal separator', () => {
    const el = makeEl();
    const editor = mount(el);
    const input = getInput(el);
    const original = '\\begin{alignat}{0002}a&=b\\\\\\end{alignat}';
    try {
      expect(editor.loadLatex(original)).toEqual({ ok: true });
      const root = editor.getSelection();
      pressKey(input, 'ArrowLeft');
      expect(editor.getSelection()?.rowId).not.toBe(root?.rowId);
      const previousCell = editor.getSelection();
      pressKey(input, 'Enter');
      expect(editor.save()).toMatchObject({ ok: false, reason: 'incomplete' });
      pressKey(input, 'ArrowRight');
      typeChars(input, 'c');
      expect(editor.getLatex()).toBe('\\begin{alignat}{0002}a&=b\\\\&c\\\\\\end{alignat}');
      pressKey(input, 'ArrowUp');
      expect(editor.getSelection()?.rowId).toBe(previousCell?.rowId);
      typeChars(input, '&');
      typeChars(input, 'd');
      expect(editor.getLatex()).toBe('\\begin{alignat}{0002}a&=b&d\\\\&c&\\\\\\end{alignat}');
      pressKey(input, 'Delete', { altKey: true });
      expect(editor.getLatex()).toBe('\\begin{alignat}{0002}a&=b\\\\&c\\\\\\end{alignat}');
      pressKey(input, 'z', { ctrlKey: true });
      expect(editor.getLatex()).toContain('&d');
      pressKey(input, 'ArrowDown');
      pressKey(input, 'Backspace', { altKey: true });
      const saved = editor.save();
      expect(saved).toEqual({ ok: true, latex: '\\begin{alignat}{0002}a&=b&d\\\\\\end{alignat}' });
      if (saved.ok) {
        expect(editor.loadLatex(saved.latex)).toEqual({ ok: true });
        expect(editor.save()).toEqual(saved);
      }
    } finally {
      editor.destroy();
    }
  });

  it('applies body typing rules in both cross-label directions and preserves literal tag input', () => {
    const el = makeEl();
    const editor = mount(el);
    const input = getInput(el);
    const source = 'x\\tag*{AB}';
    try {
      for (const reverse of [false, true]) {
        for (const character of ['＋', 'y']) {
          expect(editor.loadLatex(source)).toEqual({ ok: true });
          const steps = reverse ? 2 : 4;
          for (let step = 0; step < steps; step += 1) pressKey(input, 'ArrowLeft');
          const direction = reverse ? 'ArrowLeft' : 'ArrowRight';
          pressKey(input, direction, { shiftKey: true });
          pressKey(input, direction, { shiftKey: true });
          const selection = editor.getSelection();
          expect(selection?.anchor?.rowId).not.toBe(selection?.rowId);

          typeChars(input, character);
          const edited = character === '＋' ? 'x+' : 'xy';
          expect(editor.save()).toEqual({ ok: true, latex: edited });
          pressKey(input, 'z', { ctrlKey: true });
          expect(editor.getSelection()).toEqual(selection);
          expect(editor.save()).toEqual({ ok: true, latex: source });
          expect(editor.loadLatex(edited)).toEqual({ ok: true });
          expect(editor.save()).toEqual({ ok: true, latex: edited });
        }
      }

      expect(editor.loadLatex(source)).toEqual({ ok: true });
      pressKey(input, 'ArrowLeft');
      pressKey(input, 'ArrowLeft', { shiftKey: true });
      const inTag = editor.getSelection();
      typeChars(input, '＋');
      expect(editor.getSelection()).toEqual(inTag);
      expect(editor.save()).toEqual({ ok: true, latex: source });
      typeChars(input, '(');
      expect(editor.save()).toEqual({ ok: true, latex: 'x\\tag*{A(}' });
    } finally {
      editor.destroy();
    }
  });

  it('edits a text label with composition, punctuation and undo, then preserves the edited text on reopen', () => {
    const el = makeEl();
    const editor = mount(el);
    const input = getInput(el);
    const original = 'x\\tag*{A  B}';
    try {
      expect(editor.loadLatex(original)).toEqual({ ok: true });
      pressKey(input, 'ArrowLeft');
      const tagCaret = editor.getSelection();
      typeChars(input, '(');
      input.dispatchEvent(new CompositionEvent('compositionstart'));
      input.dispatchEvent(new CompositionEvent('compositionend', { data: '中' }));
      typeChars(input, '中');
      typeChars(input, ')');
      const saved = editor.save();
      expect(saved).toEqual({ ok: true, latex: 'x\\tag*{A  B(中)}' });
      expect([...el.querySelectorAll('svg text')].map((entry) => entry.textContent).join('')).toContain('A  B(中)');
      pressKey(input, 'Tab');
      expect(editor.getSelection()?.rowId).not.toBe(tagCaret?.rowId);
      pressKey(input, 'z', { ctrlKey: true });
      expect(editor.getLatex()).toBe('x\\tag*{A  B(中}');
      if (saved.ok) {
        expect(editor.loadLatex(saved.latex)).toEqual({ ok: true });
        expect(editor.save()).toEqual(saved);
      }
    } finally {
      editor.destroy();
    }
  });
});
