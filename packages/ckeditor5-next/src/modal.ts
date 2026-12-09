import { createFormulaEditor } from '@formulaxjs/formula-editor/browser';
import type { FormulaEditorHandle } from '@formulaxjs/formula-editor/browser';
import {
  closeDialogIfSupported,
  markHostPerf,
  showModalIfSupported,
  waitForDoubleAnimationFrame,
} from './dialog';
import { createCanvasMetrics } from './metrics';
import { resolveHostModalMessages } from './messages';
import { ensureHostModalStyles } from './styles';
import type { FormulaHostModalInput, FormulaHostModalChromeOptions } from './types';

/**
 * Host modal state machine on a native <dialog> (EDITOR-007).
 *
 * - resolve(latex): only on confirm AND a successful kernel save().
 * - resolve(null): cancel, close control, backdrop (when enabled) or Esc via
 *   the dialog `cancel` event — never during an active IME composition.
 * - save() failure keeps the promise pending, keeps the dialog open, shows a
 *   visible failure message and moves focus to the first required slot.
 * - Snapshot semantics (S4-F03): the editor starts from initialLatex at open
 *   time; confirm overwrites the host value with the edited latex, cancel
 *   never writes back.
 * - All listeners attach to the dialog node itself, so external removal of
 *   the dialog leaves no document-level residue.
 */
function mountFormulaHostModal(input: FormulaHostModalInput): {
  promise: Promise<string | null>;
  close: () => void;
} {
  const document = (input.trigger?.ownerDocument
    ?? (typeof globalThis.document === 'undefined' ? null : globalThis.document)) as Document | null;
  if (!document) {
    return {
      promise: Promise.reject(new TypeError('[formula-next] openFormulaHostModal requires a document.')),
      close: () => undefined,
    };
  }
  if (!document.body) {
    return {
      promise: Promise.reject(new TypeError('[formula-next] openFormulaHostModal requires a document body.')),
      close: () => undefined,
    };
  }

  const chrome: FormulaHostModalChromeOptions = input.modal ?? {};
  const messages = resolveHostModalMessages(chrome);
  const closeOnBackdrop = chrome.closeOnBackdrop ?? true;
  const trigger = input.trigger
    ?? (document.activeElement instanceof HTMLElement ? document.activeElement : null);

  ensureHostModalStyles(document);

  const dialog = document.createElement('dialog');
  dialog.className = 'fx-host-modal';
  dialog.setAttribute('aria-modal', 'true');
  dialog.setAttribute('aria-label', messages.title);
  dialog.innerHTML = `
    <header class="fx-host-modal__header">
      <h2 class="fx-host-modal__title"></h2>
      <button class="fx-host-modal__close" type="button" data-action="close" aria-label="${escapeAttribute(messages.closeLabel)}">&times;</button>
    </header>
    <section class="fx-host-modal__body">
      <div class="fx-host-modal__editor-host" data-fx-host-role="editor-host" aria-label="${escapeAttribute(messages.editorAriaLabel)}"></div>
      <p class="fx-host-modal__error" role="alert" data-fx-host-role="error"></p>
    </section>
    <footer class="fx-host-modal__footer">
      <button class="fx-host-modal__button" type="button" data-action="cancel"></button>
      <button class="fx-host-modal__button fx-host-modal__button--primary" type="button" data-action="confirm"></button>
    </footer>
  `;

  setText(dialog, '.fx-host-modal__title', messages.title);
  setText(dialog, '[data-action="cancel"]', messages.cancelText);
  setText(dialog, '[data-action="confirm"]', messages.confirmText);

  const host = requireChild<HTMLElement>(dialog, '[data-fx-host-role="editor-host"]');
  const error = requireChild<HTMLElement>(dialog, '[data-fx-host-role="error"]');

  document.body.appendChild(dialog);
  showModalIfSupported(dialog);
  markHostPerf('fx:host:modal-open');

  const AbortControllerClass = document.defaultView?.AbortController ?? globalThis.AbortController;
  const lifecycle = new AbortControllerClass();
  const eventOptions = { signal: lifecycle.signal } as AddEventListenerOptions;

  let closed = false;
  let handle: FormulaEditorHandle | null = null;
  let composing = false;

  const mounted = waitForDoubleAnimationFrame(document.defaultView).then(() => {
    if (closed || !dialog.isConnected) {
      return null;
    }
    handle = createFormulaEditor({
      el: host,
      metrics: input.editor?.metrics ?? createCanvasMetrics(document),
    });
    const load = handle.loadLatex(input.initialLatex ?? '');
    if (!load.ok) {
      const first = load.diagnostics[0];
      showError(first ? `${messages.loadFailed} ${first.message}` : messages.loadFailed);
    }
    handle.focus();
    markHostPerf('fx:host:modal-first-frame');
    return handle;
  });

  function showError(message: string): void {
    error.textContent = message;
  }

  function focusTrigger(): void {
    try {
      trigger?.focus?.();
    } catch {
      // The trigger may have been removed while the modal was open.
    }
  }

  function settle(result: string | null): void {
    if (closed) {
      return;
    }
    closed = true;
    try {
      handle?.destroy();
    } catch {
      // Kernel teardown must never crash the host flow.
    }
    lifecycle.abort();
    if (dialog.isConnected) {
      closeDialogIfSupported(dialog, result ?? '');
    }
    dialog.remove();
    focusTrigger();
    resolve(result);
  }

  function submit(): void {
    void mounted.then((active) => {
      if (closed || !active) {
        return;
      }
      const result = active.save();
      if (result.ok) {
        settle(result.latex);
        return;
      }
      // Kernel save() already moved the caret to the first required slot for
      // 'incomplete'; focus the editor and surface the reason visibly.
      active.focus();
      showError(result.reason === 'empty' ? messages.saveEmpty : messages.saveIncomplete);
    });
  }

  dialog.addEventListener('click', (event) => {
    const action = (event.target instanceof Element
      ? event.target.closest<HTMLElement>('[data-action]')
      : null)?.dataset.action;
    if (action === 'confirm') {
      submit();
      return;
    }
    if (action === 'cancel' || action === 'close') {
      settle(null);
      return;
    }
    if (event.target === dialog && closeOnBackdrop) {
      settle(null);
    }
  }, eventOptions);

  dialog.addEventListener('cancel', (event) => {
    if ((event as Event & { isComposing?: boolean }).isComposing === true || composing) {
      if (event.cancelable) {
        event.preventDefault();
      }
      return;
    }
    settle(null);
  }, eventOptions);

  dialog.addEventListener('compositionstart', () => {
    composing = true;
  }, eventOptions);

  dialog.addEventListener('compositionend', () => {
    composing = false;
  }, eventOptions);

  // AC15：原生 <dialog> 焦点陷阱在最后一个可聚焦元素（确认）后 Tab 会先把焦点落回
  // <body>（activeElement 短暂逃出弹窗）而非直接回绕到首个元素。这里在首末两端显式
  // 回绕，其余位置沿用原生顺序导航；内核 input 的占位符 Tab 导航优先级不变（其
  // preventDefault 后本处理器因 active 非首末而不插手）。
  dialog.addEventListener('keydown', (event) => {
    if (closed || event.key !== 'Tab') {
      return;
    }
    const focusables = getModalFocusables(dialog);
    if (focusables.length === 0) {
      return;
    }
    const first = focusables[0];
    const last = focusables[focusables.length - 1];
    const active = document.activeElement;
    if (event.shiftKey) {
      if (active === first || !dialog.contains(active)) {
        event.preventDefault();
        last.focus();
      }
    } else if (active === last || !dialog.contains(active)) {
      event.preventDefault();
      first.focus();
    }
  }, eventOptions);

  let resolve: (result: string | null) => void;
  const promise = new Promise<string | null>((res) => {
    resolve = res;
  });
  // `close` = cancel semantics: resolve(null), kernel handle destroy,
  // lifecycle.abort() removes listeners, dialog node removed, no uncaught error.
  return { promise, close: () => settle(null) };
}

const ownedModals = new WeakMap<object, () => void>();

/** Public entry (EDITOR-007 adapter contract): open the host modal. */
export function openFormulaHostModal(input: FormulaHostModalInput): Promise<string | null> {
  return mountFormulaHostModal(input).promise;
}

/**
 * Package-internal owned open (AC28): registers the modal's close callback
 * under `owner` so `FormulaNext.destroy()` can settle a still-open modal it
 * opened. Not exported from the public entry — the owned-close API stays
 * package-internal (glm 钉死：勿动公开导出面).
 */
export function openFormulaHostModalOwned(
  owner: object,
  input: FormulaHostModalInput,
): Promise<string | null> {
  // AC28 追加（拦截式）：同宿主同时至多一个活动弹窗。showModal 是阻断态，UI 无法
  // 二次触发，二次执行只来自宿主代码/测试 API；拦截直接消除整类失联弹窗——
  // 不开新窗、按 cancel 语义 resolve(null)（不写回）。
  if (ownedModals.has(owner)) {
    return Promise.resolve(null);
  }
  const mounted = mountFormulaHostModal(input);
  const close = mounted.close;
  ownedModals.set(owner, close);
  // forget 仅在记录仍指向自身 close 时删除（纵深防御）：防先结束的旧弹窗
  // 删掉已指向新弹窗的记录，也防与 closeOwnedModal 的删除竞争。
  const forget = () => {
    if (ownedModals.get(owner) === close) {
      ownedModals.delete(owner);
    }
  };
  mounted.promise.then(forget, forget);
  return mounted.promise;
}

/** Package-internal owned close (AC28): cancel-settles the modal owned by `owner`. */
export function closeOwnedModal(owner: object): void {
  const close = ownedModals.get(owner);
  if (close) {
    ownedModals.delete(owner);
    close();
  }
}

function setText(root: ParentNode, selector: string, text: string): void {
  const element = root.querySelector<HTMLElement>(selector);
  if (element) {
    element.textContent = text;
  }
}

/** 弹窗内参与顺序焦点导航的可聚焦元素（按 DOM 顺序，禁用项除外）。 */
function getModalFocusables(dialog: HTMLElement): HTMLElement[] {
  return Array.from(
    dialog.querySelectorAll<HTMLElement>(
      'button:not([disabled]), input:not([disabled]), select:not([disabled]), '
      + 'textarea:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])',
    ),
  );
}

function requireChild<T extends Element>(root: ParentNode, selector: string): T {
  const element = root.querySelector<T>(selector);
  if (!element) {
    throw new Error(`[formula-next] modal structure is missing ${selector}.`);
  }
  return element;
}

function escapeAttribute(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('"', '&quot;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;');
}
