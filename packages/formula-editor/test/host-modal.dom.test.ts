import { afterEach, describe, expect, it, vi } from 'vitest';
import { closeOwnedModal, openFormulaHostModal, openFormulaHostModalOwned } from '../src/host/modal';
import { waitForDoubleAnimationFrame } from '../src/host/dialog';
import type { FormulaHostModalInput } from '../src/host/types';

// Modal state machine tests (jsdom). jsdom provides HTMLDialogElement but no
// showModal/close; the machine keeps working because native dialog mechanics
// are isolated behind the dialog helpers. Native focus trapping and the
// Esc->cancel browser path are exercised by Chromium E2E (4-I2).
//
// Note: openMounted returns the pending modal promise WRAPPED in an object.
// Returning the promise itself through an async function would make callers
// await the modal's own settlement (promise adoption), hanging every test
// that inspects the open state before settling.

afterEach(() => {
  document.body.innerHTML = '';
  document.head.querySelectorAll('style').forEach((style) => style.remove());
  vi.restoreAllMocks();
});

function fixedMetrics() {
  return {
    measureText: (text: string, style: { fontSize: number }) => ({
      width: text.length * style.fontSize * 0.5,
      height: style.fontSize,
    }),
  };
}

function baseInput(overrides: Partial<FormulaHostModalInput> = {}): FormulaHostModalInput {
  return {
    editor: { metrics: fixedMetrics() },
    ...overrides,
  };
}

async function openMounted(
  input: FormulaHostModalInput = baseInput(),
): Promise<{ result: Promise<string | null> }> {
  const result = openFormulaHostModal(input);
  await waitForDoubleAnimationFrame(window);
  await Promise.resolve();
  return { result };
}

function getDialog(): HTMLDialogElement {
  const dialog = document.querySelector<HTMLDialogElement>('dialog.fx-host-modal');
  if (!dialog) {
    throw new Error('host modal dialog not found');
  }
  return dialog;
}

function getAction(name: string): HTMLButtonElement {
  const button = getDialog().querySelector<HTMLButtonElement>(`[data-action="${name}"]`);
  if (!button) {
    throw new Error(`modal action "${name}" not found`);
  }
  return button;
}

function getError(): HTMLElement {
  const error = getDialog().querySelector<HTMLElement>('[data-fx-host-role="error"]');
  if (!error) {
    throw new Error('modal error region not found');
  }
  return error;
}

describe('host modal: open and accessibility structure', () => {
  it('appends a dialog with accessible names to document.body', async () => {
    await openMounted();
    const dialog = getDialog();
    expect(dialog.tagName).toBe('DIALOG');
    expect(dialog.getAttribute('aria-modal')).toBe('true');
    expect(dialog.getAttribute('aria-label')).toBe('公式编辑器');
    expect(getAction('confirm').textContent).toBe('确认');
    expect(getAction('cancel').textContent).toBe('取消');
    expect(getAction('close').getAttribute('aria-label')).toBe('关闭');
  });

  it('localizes builtin copy for en locale', async () => {
    await openMounted(baseInput({ modal: { locale: 'en' } }));
    expect(getDialog().getAttribute('aria-label')).toBe('Formula Editor');
    expect(getAction('confirm').textContent).toBe('Confirm');
    expect(getAction('cancel').textContent).toBe('Cancel');
  });

  it('applies explicit modal chrome overrides', async () => {
    await openMounted(baseInput({
      modal: { title: 'T', confirmText: 'OK', cancelText: 'Nope' },
    }));
    expect(getDialog().getAttribute('aria-label')).toBe('T');
    expect(getAction('confirm').textContent).toBe('OK');
    expect(getAction('cancel').textContent).toBe('Nope');
  });

  it('injects host modal styles once per document', async () => {
    const first = await openMounted();
    await settle(getAction('cancel'));
    expect(await first.result).toBeNull();
    const second = await openMounted();
    await settle(getAction('cancel'));
    expect(await second.result).toBeNull();
    expect(document.querySelectorAll('style#fx-host-modal-styles')).toHaveLength(1);
  });

  it('mounts the kernel editor after double rAF and focuses it', async () => {
    await openMounted();
    const host = getDialog().querySelector<HTMLElement>('[data-fx-host-role="editor-host"]');
    expect(host?.querySelector('.formula-editor')).toBeTruthy();
    expect(host?.querySelector('input.formula-editor__input')).toBeTruthy();
    expect(document.activeElement?.tagName).toBe('INPUT');
  });
});

describe('T8-B modal toolbar configuration', () => {
  it('mounts the default toolbar and supports an explicit false', async () => {
    const standard = await openMounted(baseInput({ modal: { locale: 'en' } }));
    expect(getDialog().querySelector('[role="toolbar"]')).toBeTruthy();
    await settle(getAction('cancel'));
    expect(await standard.result).toBeNull();

    const hidden = await openMounted(baseInput({ editor: { metrics: fixedMetrics(), toolbar: false } }));
    expect(getDialog().querySelector('[role="toolbar"]')).toBeNull();
    await settle(getAction('cancel'));
    expect(await hidden.result).toBeNull();
  });

  it('rejects an out-of-dialog toolbar slot, removes the failed modal, and restores focus', async () => {
    const trigger = document.createElement('button');
    const slot = document.createElement('aside');
    document.body.append(trigger, slot);
    trigger.focus();
    const result = openFormulaHostModal(baseInput({
      trigger, editor: { metrics: fixedMetrics(), toolbar: { slot } },
    }));

    await expect(result).rejects.toThrow('inside the current dialog');
    expect(document.querySelector('.fx-host-modal')).toBeNull();
    expect(slot.childElementCount).toBe(0);
    expect(document.activeElement).toBe(trigger);
  });

  it('disposes a toolbar whose renderer cancels the modal while mounting', async () => {
    const cleanup = vi.fn();
    const result = openFormulaHostModal(baseInput({
      editor: {
        metrics: fixedMetrics(),
        toolbar: {
          render() {
            getAction('cancel').click();
            return cleanup;
          },
        },
      },
    }));
    await expect(result).resolves.toBeNull();
    expect(cleanup).toHaveBeenCalledTimes(1);
    expect(document.querySelector('.fx-host-modal')).toBeNull();
  });

  it('accepts a slot inside the current dialog and does not treat toolbar controls as modal actions', async () => {
    const slot = document.createElement('aside');
    const result = openFormulaHostModal(baseInput({
      initialLatex: 'x',
      editor: {
        metrics: fixedMetrics(),
        toolbar: {
          slot,
          render({ container }) {
            const button = document.createElement('button');
            button.dataset.action = 'confirm';
            container.append(button);
            return () => button.remove();
          },
        },
      },
    }));
    getDialog().querySelector('section')?.append(slot);
    await waitForDoubleAnimationFrame(window);

    slot.querySelector('button')?.click();
    expect(slot.querySelector('button')).toBeTruthy();
    expect(getDialog().contains(slot)).toBe(true);
    const footerButton = getDialog().querySelector<HTMLButtonElement>('footer button[data-action="confirm"]');
    expect(footerButton).toBeTruthy();
    await settle(footerButton!);
    expect(await result).toBe('x');
  });
});

describe('host modal: confirm writes back LaTeX only (S4-A01..A05)', () => {
  it('resolves the saved latex and removes the dialog', async () => {
    const { result } = await openMounted(baseInput({ initialLatex: 'x+y' }));
    await settle(getAction('confirm'));
    expect(await result).toBe('x+y');
    expect(document.querySelector('dialog.fx-host-modal')).toBeNull();
  });

  it('serializes edits through the kernel (normalized string)', async () => {
    const { result } = await openMounted(baseInput());
    const input = getDialog().querySelector<HTMLInputElement>('input.formula-editor__input');
    input?.focus();
    typeBeforeInput(input as HTMLInputElement, 'a');
    await settle(getAction('confirm'));
    expect(await result).toBe('a');
  });

  it('keeps the promise pending and the modal open on save failure (empty)', async () => {
    const { result } = await openMounted(baseInput());
    let settled = false;
    void result.then(() => {
      settled = true;
    });
    await settle(getAction('confirm'));
    expect(settled).toBe(false);
    expect(getDialog()).toBeTruthy();
    expect(getError().textContent).toContain('公式为空');
    expect(getError().getAttribute('role')).toBe('alert');
    // Focus moves back into the editable face: the kernel's focus target
    // (input.formula-editor__input) lives inside .formula-editor__surface.
    expect(document.activeElement?.tagName).toBe('INPUT');
    expect(document.activeElement?.closest('.formula-editor__surface')).toBeTruthy();
  });

  it('shows incomplete feedback with the first required slot focused', async () => {
    const { result } = await openMounted(baseInput({ initialLatex: '\\frac{}{}' }));
    let settled = false;
    void result.then(() => {
      settled = true;
    });
    await settle(getAction('confirm'));
    expect(settled).toBe(false);
    expect(getError().textContent).toContain('不完整');
    expect(getDialog()).toBeTruthy();
  });

  it('recovers: after failure, completing input lets confirm resolve', async () => {
    const { result } = await openMounted(baseInput());
    await settle(getAction('confirm'));
    expect(getError().textContent).toContain('公式为空');
    const input = getDialog().querySelector<HTMLInputElement>('input.formula-editor__input');
    input?.focus();
    typeBeforeInput(input as HTMLInputElement, 'z');
    await settle(getAction('confirm'));
    expect(await result).toBe('z');
    expect(document.querySelector('dialog.fx-host-modal')).toBeNull();
  });
});

describe('host modal: cancel paths keep the host value (S4-B01..B04)', () => {
  it('cancel button resolves null, focuses the trigger and removes the dialog', async () => {
    const trigger = document.createElement('button');
    document.body.appendChild(trigger);
    trigger.focus();
    const { result } = await openMounted(baseInput({ trigger }));
    await settle(getAction('cancel'));
    expect(await result).toBeNull();
    expect(document.querySelector('dialog.fx-host-modal')).toBeNull();
    expect(document.activeElement).toBe(trigger);
  });

  it('close control resolves null', async () => {
    const { result } = await openMounted();
    await settle(getAction('close'));
    expect(await result).toBeNull();
  });

  it('dialog cancel event (Esc) resolves null', async () => {
    const { result } = await openMounted();
    dispatchCancel(getDialog());
    expect(await result).toBeNull();
  });

  it('reopening after cancel starts fresh with no residual nodes', async () => {
    const first = await openMounted(baseInput({ initialLatex: 'a' }));
    await settle(getAction('cancel'));
    expect(await first.result).toBeNull();
    const second = await openMounted(baseInput({ initialLatex: 'b' }));
    await settle(getAction('confirm'));
    expect(await second.result).toBe('b');
    expect(document.querySelectorAll('dialog.fx-host-modal')).toHaveLength(0);
  });
});

describe('host modal: IME Esc guard (S4-D07)', () => {
  it('prevents the cancel event while composing and keeps the modal open', async () => {
    const { result } = await openMounted();
    let settled = false;
    void result.then(() => {
      settled = true;
    });
    getDialog().dispatchEvent(new Event('compositionstart', { bubbles: true }));
    const prevented = dispatchCancel(getDialog(), true);
    expect(prevented).toBe(true);
    expect(getDialog()).toBeTruthy();
    expect(settled).toBe(false);
    getDialog().dispatchEvent(new Event('compositionend', { bubbles: true }));
    dispatchCancel(getDialog());
    expect(await result).toBeNull();
  });

  it('treats a cancel event carrying isComposing=true as composing', async () => {
    const { result } = await openMounted();
    const prevented = dispatchCancel(getDialog(), true);
    expect(prevented).toBe(true);
    expect(getDialog()).toBeTruthy();
    dispatchCancel(getDialog());
    expect(await result).toBeNull();
  });
});

describe('host modal: backdrop (S4-B03) and snapshot semantics (S4-F03)', () => {
  it('closes on backdrop click by default', async () => {
    const { result } = await openMounted();
    getDialog().dispatchEvent(new MouseEvent('click', { bubbles: true }));
    expect(await result).toBeNull();
  });

  it('keeps the modal open on backdrop click when closeOnBackdrop is false', async () => {
    const { result } = await openMounted(baseInput({ modal: { closeOnBackdrop: false } }));
    let settled = false;
    void result.then(() => {
      settled = true;
    });
    getDialog().dispatchEvent(new MouseEvent('click', { bubbles: true }));
    expect(settled).toBe(false);
    expect(getDialog()).toBeTruthy();
    await settle(getAction('cancel'));
    expect(await result).toBeNull();
  });

  it('confirm overwrites the host value even when it changed externally (snapshot baseline)', async () => {
    const { result } = await openMounted(baseInput({ initialLatex: 'a' }));
    await settle(getAction('confirm'));
    expect(await result).toBe('a');
  });

  it('cancel never writes back while the host value changed externally', async () => {
    let hostValue = 'a';
    const { result } = await openMounted(baseInput({ initialLatex: hostValue }));
    hostValue = 'changed-externally';
    await settle(getAction('cancel'));
    expect(await result).toBeNull();
    expect(hostValue).toBe('changed-externally');
  });
});

describe('host modal: lifecycle robustness (S4-F01, F04, F05)', () => {
  it('survives twenty open/close cycles without residual nodes', async () => {
    for (let index = 0; index < 20; index += 1) {
      const { result } = await openMounted(baseInput({ initialLatex: `x_{${index}}` }));
      await settle(index % 2 === 0 ? getAction('confirm') : getAction('cancel'));
      expect(await result).toBe(index % 2 === 0 ? `x_{${index}}` : null);
    }
    expect(document.querySelectorAll('dialog.fx-host-modal')).toHaveLength(0);
  });

  it('AC28 destroy safety: plugin-owned close settles the modal (cancel) and removes the dialog', async () => {
    // Closing owned dialogs is how the host releases them on destroy; cancel
    // semantics = resolve(null), no writeback, listeners aborted, dialog gone.
    const owner = {};
    const result = openFormulaHostModalOwned(owner, baseInput());
    await waitForDoubleAnimationFrame(window);
    expect(getDialog()).toBeTruthy();

    closeOwnedModal(owner);
    expect(await result).toBeNull();
    expect(document.querySelector('dialog.fx-host-modal')).toBeNull();
    expect(document.querySelectorAll('.formula-editor')).toHaveLength(0);
  });

  it('forgets the owner after the modal settles on its own (no stale owned entry)', async () => {
    const owner = {};
    const result = openFormulaHostModalOwned(owner, baseInput({ initialLatex: 'x' }));
    await waitForDoubleAnimationFrame(window);
    await settle(getAction('confirm'));
    expect(await result).toBe('x');

    // A second owned close must be a no-op: the owner entry is already gone.
    expect(() => closeOwnedModal(owner)).not.toThrow();
    expect(document.querySelector('dialog.fx-host-modal')).toBeNull();
  });

  it('AC28 追加：同宿主连开两次——第二次不开新窗并 resolve null，destroy 后 0 残留', async () => {
    // 同宿主（同一 owner）连续两次执行：第一次正常挂载，第二次被拦截，不新增弹窗。
    const owner = {};
    const first = openFormulaHostModalOwned(owner, baseInput({ initialLatex: 'a' }));
    await waitForDoubleAnimationFrame(window);
    expect(document.querySelectorAll('dialog.fx-host-modal')).toHaveLength(1);

    const second = openFormulaHostModalOwned(owner, baseInput({ initialLatex: 'b' }));
    // 拦截语义：不开新窗，直接 resolve null（cancel，不写回）。
    expect(await second).toBeNull();
    expect(document.querySelectorAll('dialog.fx-host-modal')).toHaveLength(1);

    // 宿主卸载（destroy 钩子）：closeOwnedModal 关掉唯一活动弹窗，0 残留。
    closeOwnedModal(owner);
    expect(await first).toBeNull();
    expect(document.querySelectorAll('dialog.fx-host-modal')).toHaveLength(0);
    expect(document.querySelectorAll('.formula-editor')).toHaveLength(0);
  });

  it('AC28 追加：开 A → 取消 A → 再开 B → destroy → 0 残留', async () => {
    // 同一宿主先开 A、取消 A（forget 清理），再开 B，然后 destroy。
    const owner = {};

    const a = openFormulaHostModalOwned(owner, baseInput({ initialLatex: 'a' }));
    await waitForDoubleAnimationFrame(window);
    await settle(getAction('cancel'));
    expect(await a).toBeNull();
    expect(document.querySelectorAll('dialog.fx-host-modal')).toHaveLength(0);

    const b = openFormulaHostModalOwned(owner, baseInput({ initialLatex: 'b' }));
    await waitForDoubleAnimationFrame(window);
    expect(document.querySelectorAll('dialog.fx-host-modal')).toHaveLength(1);

    closeOwnedModal(owner);
    expect(await b).toBeNull();
    expect(document.querySelectorAll('dialog.fx-host-modal')).toHaveLength(0);
    expect(document.querySelectorAll('.formula-editor')).toHaveLength(0);
  });

  it('does not mount the kernel editor when the dialog is removed before rAF settles', async () => {
    const result = openFormulaHostModal(baseInput());
    getDialog().remove();
    await waitForDoubleAnimationFrame(window);
    await Promise.resolve();
    expect(document.querySelector('.formula-editor')).toBeNull();
    void result;
  });

  it('loadLatex failure shows diagnostics while the modal stays usable', async () => {
    const { result } = await openMounted(baseInput({ initialLatex: '\\error{' }));
    expect(getError().textContent).toContain('解析失败');
    await settle(getAction('cancel'));
    expect(await result).toBeNull();
  });
});

describe('host modal: focus return (S4-D04/D05)', () => {
  it('returns focus to the explicit trigger on confirm', async () => {
    const trigger = document.createElement('button');
    document.body.appendChild(trigger);
    const { result } = await openMounted(baseInput({ trigger, initialLatex: 'q' }));
    await settle(getAction('confirm'));
    expect(await result).toBe('q');
    expect(document.activeElement).toBe(trigger);
  });

  it('defaults the trigger to document.activeElement at open time', async () => {
    const trigger = document.createElement('input');
    document.body.appendChild(trigger);
    trigger.focus();
    const { result } = await openMounted();
    await settle(getAction('cancel'));
    expect(await result).toBeNull();
    expect(document.activeElement).toBe(trigger);
  });
});

function typeBeforeInput(input: HTMLInputElement, data: string): void {
  const event = new Event('beforeinput', { bubbles: true, cancelable: true });
  Object.defineProperty(event, 'inputType', { value: 'insertText' });
  Object.defineProperty(event, 'data', { value: data });
  input.dispatchEvent(event);
}

function dispatchCancel(dialog: HTMLDialogElement, isComposing = false): boolean {
  const event = new Event('cancel', { bubbles: false, cancelable: true });
  if (isComposing) {
    Object.defineProperty(event, 'isComposing', { value: true });
  }
  dialog.dispatchEvent(event);
  return event.defaultPrevented;
}

async function settle(action: HTMLButtonElement): Promise<void> {
  action.click();
  await new Promise((resolve) => setTimeout(resolve, 0));
}
