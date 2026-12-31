import { createFormulaEditor } from '../browser';
import type { FormulaEditorMountPlugin } from '../browser';
import { createFormulaToolbar, createToolbarUsage } from '../toolbar/index';
import type { ToolbarOptions, ToolbarUsage } from '../toolbar/index';
import {
  closeDialogIfSupported,
  markHostPerf,
  showModalIfSupported,
  waitForDoubleAnimationFrame,
} from './dialog';
import { createCanvasMetrics } from './metrics';
import { resolveHostModalMessages } from './messages';
import { ensureHostModalStyles } from './styles';
import type {
  FormulaHostModalInput, FormulaHostModalChromeOptions, FormulaHostNumberedModalInput,
  FormulaHostNumberedModalResult, FormulaModalNumberingPreview,
} from './types';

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
function mountFormulaHostModal(
  input: FormulaHostModalInput,
  owner?: object,
  numbering?: FormulaHostNumberedModalInput,
  preview?: FormulaModalNumberingPreview,
): {
  promise: Promise<FormulaHostNumberedModalResult | null>;
  close: () => void;
} {
  const document = (input.document ?? input.trigger?.ownerDocument
    ?? (typeof globalThis.document === 'undefined' ? null : globalThis.document)) as Document | null;
  if (!document) {
    return {
      promise: Promise.reject(new TypeError('[formulax] openFormulaHostModal requires a document.')),
      close: () => undefined,
    };
  }
  if (!document.body) {
    return {
      promise: Promise.reject(new TypeError('[formulax] openFormulaHostModal requires a document body.')),
      close: () => undefined,
    };
  }

  const chrome: FormulaHostModalChromeOptions = input.modal ?? {};
  const messages = resolveHostModalMessages(chrome);
  const closeOnBackdrop = chrome.closeOnBackdrop ?? true;
  const HTMLElementClass = document.defaultView?.HTMLElement ?? globalThis.HTMLElement;
  const ElementClass = document.defaultView?.Element ?? globalThis.Element;
  const trigger = input.trigger
    ?? (document.activeElement instanceof HTMLElementClass ? document.activeElement : null);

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

  const confirm = requireChild<HTMLButtonElement>(dialog, '[data-action="confirm"]');
  const checkbox = numbering && document.createElement('input');
  if (checkbox) {
    checkbox.type = 'checkbox';
    checkbox.checked = numbering.initialNumbered ?? numbering.display === 'block';
    checkbox.dataset.fxHostRole = 'numbered';
    const label = document.createElement('label');
    label.className = 'fx-host-modal__numbered';
    label.append(checkbox, numbering.numberedLabel ?? (chrome.locale === 'en' ? 'Show number' : '显示编号'));
    confirm.before(label);
  }

  const host = requireChild<HTMLElement>(dialog, '[data-fx-host-role="editor-host"]');
  const error = requireChild<HTMLElement>(dialog, '[data-fx-host-role="error"]');

  const AbortControllerClass = document.defaultView?.AbortController ?? globalThis.AbortController;
  const lifecycle = new AbortControllerClass();
  const eventOptions = { signal: lifecycle.signal } as AddEventListenerOptions;

  let closed = false;
  let handle: ReturnType<typeof createFormulaEditor> | null = null;
  let initialCanonical: string | undefined;
  let composing = false;
  let resolve!: (result: FormulaHostNumberedModalResult | null) => void;
  let reject!: (reason: unknown) => void;
  const promise = new Promise<FormulaHostNumberedModalResult | null>((res, rej) => {
    resolve = res;
    reject = rej;
  });

  try {
    document.body.appendChild(dialog);
    showModalIfSupported(dialog);
    markHostPerf('fx:host:modal-open');
  } catch (cause) {
    fail(cause);
    return { promise, close: () => undefined };
  }

  let previewLatex: string | undefined;
  let previewNumbered: boolean | undefined;
  function refreshPreview(): void {
    if (!checkbox || !handle || closed) return;
    const latex = handle.getLatex();
    const numbered = checkbox.checked;
    if (previewLatex === latex && previewNumbered === numbered) return;
    previewLatex = latex;
    previewNumbered = numbered;
    handle.setNumberingView(preview?.(latex, numbered) ?? { numbered });
  }
  checkbox?.addEventListener('change', refreshPreview, eventOptions);

  const previewPlugin: FormulaEditorMountPlugin = {
    id: 'formulax-number-preview',
    slot: confirm.parentElement ?? 'bottom',
    mount: (context) => context.subscribe(refreshPreview),
  };

  const mounted = waitForDoubleAnimationFrame(document.defaultView).then(() => {
    if (closed || !dialog.isConnected) {
      settle(null);
      return null;
    }
    const existingUsage = owner && ownedToolbarUsage.get(owner);
    try {
      const toolbar = resolveModalToolbar(input, dialog, HTMLElementClass, owner);
      handle = createFormulaEditor({
        el: host,
        metrics: input.editor?.metrics ?? (input.editor?.font ? undefined : createCanvasMetrics(document)),
        font: input.editor?.font,
        layout: input.editor?.wrap !== undefined ? { wrap: input.editor.wrap } : undefined,
        plugins: [...(toolbar ? [toolbar] : []), ...(checkbox ? [previewPlugin] : [])],
      });
    } catch (error) {
      if (owner && !existingUsage) disposeOwnedToolbarUsage(owner);
      throw error;
    }
    if (closed || !dialog.isConnected) {
      // A custom renderer can close or detach its dialog during synchronous mount.
      handle.destroy();
      settle(null);
      return null;
    }
    const load = handle.loadLatex(input.initialLatex ?? '');
    if (!load.ok) {
      const first = load.diagnostics[0];
      showError(first ? `${messages.loadFailed} ${first.message}` : messages.loadFailed);
    } else {
      initialCanonical = handle.getLatex();
    }
    refreshPreview();
    handle.focus();
    markHostPerf('fx:host:modal-first-frame');
    return handle;
  }).catch((cause: unknown) => {
    fail(cause);
    return null;
  });

  function showError(message: string): void {
    error.textContent = message;
  }

  function focusTrigger(): void {
    try {
      if (trigger?.isConnected && !dialog.contains(trigger)) trigger.focus();
    } catch {
      // The trigger may have been removed while the modal was open.
    }
  }

  function teardown(returnValue: string): boolean {
    if (closed) return false;
    closed = true;
    try {
      handle?.destroy();
    } catch {
      // Kernel teardown must never crash the host flow.
    }
    lifecycle.abort();
    if (dialog.isConnected) {
      closeDialogIfSupported(dialog, returnValue);
    }
    dialog.remove();
    focusTrigger();
    return true;
  }

  function settle(result: FormulaHostNumberedModalResult | null): void {
    if (teardown(result?.latex ?? '')) resolve(result);
  }

  function fail(cause: unknown): void {
    if (teardown('')) reject(cause);
  }

  function submit(): void {
    void mounted.then((active) => {
      if (closed || !active) {
        return;
      }
      const unchanged = checkbox && initialCanonical === active.getLatex();
      const result = active.save();
      if (result.ok) {
        const latex = unchanged && input.initialLatex !== undefined ? input.initialLatex : result.latex;
        settle({ latex, numbered: checkbox?.checked ?? false });
        return;
      }
      if (result.reason === 'empty' && input.allowEmpty) {
        settle({ latex: '', numbered: checkbox?.checked ?? false });
        return;
      }
      // Kernel save() already moved the caret to the first required slot for
      // 'incomplete'; focus the editor and surface the reason visibly.
      active.focus();
      showError(result.reason === 'empty' ? messages.saveEmpty : messages.saveIncomplete);
    });
  }

  dialog.addEventListener('click', (event) => {
    if (event.defaultPrevented) return;
    const control = event.target instanceof ElementClass
      ? event.target.closest<HTMLElement>('button[data-action]')
      : null;
    const action = control && !host.contains(control) ? control.dataset.action : undefined;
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
    if (closed || event.defaultPrevented || event.key !== 'Tab') {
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

  // `close` = cancel semantics: resolve(null), kernel handle destroy,
  // lifecycle.abort() removes listeners, dialog node removed, no uncaught error.
  return { promise, close: () => settle(null) };
}

const ownedModals = new WeakMap<object, () => void>();
const ownedToolbarUsage = new WeakMap<object, ToolbarUsage>();

function resolveModalToolbar(
  input: FormulaHostModalInput,
  dialog: HTMLDialogElement,
  HTMLElementClass: typeof HTMLElement,
  owner?: object,
): ReturnType<typeof createFormulaToolbar> | undefined {
  const configured = input.editor?.toolbar;
  if (configured === false) return undefined;
  if (configured !== undefined && (!configured || typeof configured !== 'object' || Array.isArray(configured))) {
    throw new TypeError('[formulax] editor.toolbar must be an options object or false.');
  }

  const options: ToolbarOptions = { locale: input.modal?.locale ?? 'zh_CN', ...configured };
  const slot = options.slot;
  if (slot !== undefined && slot !== 'top' && slot !== 'bottom'
    && (!(slot instanceof HTMLElementClass) || !slot.isConnected || !dialog.contains(slot))) {
    throw new TypeError('[formulax] editor.toolbar.slot must be inside the current dialog.');
  }

  const hasFrequent = Array.isArray(options.layout)
    && options.layout.some((section) => section?.id === 'frequent');
  if (!owner || !hasFrequent) return createFormulaToolbar(options);

  const frequent = options.frequent;
  const existing = ownedToolbarUsage.get(owner);
  const usage = existing ?? createToolbarUsage({ storage: frequent?.storage });
  let normalized = options;
  if (frequent && typeof frequent === 'object' && !Array.isArray(frequent)) {
    const settings = { ...frequent };
    delete settings.storage;
    normalized = { ...options, frequent: settings };
  }
  try {
    const toolbar = createFormulaToolbar(normalized, { usage });
    if (!existing) ownedToolbarUsage.set(owner, usage);
    return toolbar;
  } catch (error) {
    if (!existing) usage.dispose();
    throw error;
  }
}

/** Public entry (EDITOR-007 adapter contract): open the host modal. */
export function openFormulaHostModal(input: FormulaHostModalInput): Promise<string | null> {
  return mountFormulaHostModal(input).promise.then((result) => result?.latex ?? null);
}

/** Open the native formula dialog with a separate host numbering option. */
export function openFormulaHostNumberedModal(input: FormulaHostNumberedModalInput): Promise<FormulaHostNumberedModalResult | null> {
  return mountFormulaHostModal(input, undefined, input, input.previewNumbering).promise;
}

/**
 * Package-internal owned open (AC28): registers the modal's close callback
 * under `owner` so `the host plugin destroy` can settle a still-open modal it
 * opened. Not exported from the public entry — the owned-close API stays
 * package-internal (glm 钉死：勿动公开导出面).
 */
export function openFormulaHostModalOwned(
  owner: object,
  input: FormulaHostModalInput,
): Promise<string | null> {
  return openOwnedDialog(owner, () => mountFormulaHostModal(input, owner)).then((result) => result?.latex ?? null);
}

export function openFormulaHostNumberedModalOwned(
  owner: object,
  input: FormulaHostNumberedModalInput,
  preview?: FormulaModalNumberingPreview,
): Promise<FormulaHostNumberedModalResult | null> {
  return openOwnedDialog(owner, () => mountFormulaHostModal(input, owner, input, preview));
}

export function openOwnedDialog<T>(
  owner: object,
  mount: () => { readonly promise: Promise<T | null>; readonly close: () => void },
): Promise<T | null> {
  // AC28 追加（拦截式）：同宿主同时至多一个活动弹窗。showModal 是阻断态，UI 无法
  // 二次触发，二次执行只来自宿主代码/测试 API；拦截直接消除整类失联弹窗——
  // 不开新窗、按 cancel 语义 resolve(null)（不写回）。
  if (ownedModals.has(owner)) {
    return Promise.resolve(null);
  }
  const mounted = mount();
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
export function closeOwnedModal(owner: object, disposeUsage = true): void {
  const close = ownedModals.get(owner);
  if (close) {
    ownedModals.delete(owner);
    close();
  }
  if (disposeUsage) disposeOwnedToolbarUsage(owner);
}

function disposeOwnedToolbarUsage(owner: object): void {
  ownedToolbarUsage.get(owner)?.dispose();
  ownedToolbarUsage.delete(owner);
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
    dialog.querySelectorAll<HTMLElement>('button, input, select, textarea, a[href], [tabindex]'),
  ).filter((element) =>
    element.tabIndex >= 0
    && !element.matches(':disabled, input[type="hidden"]')
    && !element.closest('[hidden], [inert]')
    && (element.checkVisibility?.({ checkVisibilityCSS: true }) ?? true),
  );
}

function requireChild<T extends Element>(root: ParentNode, selector: string): T {
  const element = root.querySelector<T>(selector);
  if (!element) {
    throw new Error(`[formulax] modal structure is missing ${selector}.`);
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
