import { moveCaretLeft, moveCaretRight, replaceSelection } from './kernel/commands';
import { isNumberingControl, isNumberingEnv } from './kernel/multiline-env';
import { createKernelSession } from './kernel/session';
import { findRowEntry, getSelectionRange, textSelectionMode } from './kernel/selection';
import { serializeFormulaDoc } from './kernel/latex/serialize';
import type {
  FormulaCaretSelection,
  FormulaDiagnostic,
  FormulaLoadResult,
  FormulaSaveResult,
  FormulaSelection,
  FormulaStructure,
} from './kernel/types';
import type { FormulaLayoutWrapOptions, FormulaMetrics, FormulaNumberingPlacement } from './layout/types';
import { createFontController, type BrowserFontOptions } from './metrics/font-controller';
import { createBrowserMetrics } from './metrics/browser';
import { createSvgView } from './view/svg';

export type { BrowserFontOptions, FontLease, FontLoader } from './metrics/font-controller';
export { createBrowserMetrics } from './metrics/browser';

export interface FormulaEditorPluginCommands {
  insertFraction(): boolean;
  insertStructure(structure: FormulaStructure): boolean;
  focus(): void;
}

export interface FormulaEditorPluginAction {
  id: string;
  label: string;
  run: (commands: FormulaEditorPluginCommands) => void;
}

export interface FormulaEditorPlugin {
  id: string;
  actions: FormulaEditorPluginAction[];
}

export type FormulaEditorPluginSlot = 'top' | 'bottom' | HTMLElement;
export type FormulaEditorMode = 'math' | 'text' | 'colorBox' | 'operatorName' | 'formulaTag';

export interface FormulaEditorPluginState {
  readonly canUndo: boolean;
  readonly canRedo: boolean;
  readonly mode: FormulaEditorMode;
  readonly selection: 'caret' | 'range';
  readonly hasSingleMathRange: boolean;
  readonly composing: boolean;
}

export type FormulaEditorInsertResult =
  | { ok: true; changed: boolean }
  | { ok: false; reason: 'invalid'; diagnostics: readonly FormulaDiagnostic[] }
  | { ok: false; reason: 'composing' | 'disposed' };

export interface FormulaEditorMountedCommands {
  insertStructure(structure: FormulaStructure): boolean;
  insertLatex(source: string): FormulaEditorInsertResult;
  undo(): boolean;
  redo(): boolean;
  focus(): void;
  getSelectedMathLatex(): string | null;
}

export interface FormulaEditorPluginReadContext {
  getLatex(): string;
  readonly font?: BrowserFontOptions;
  readonly metrics?: FormulaMetrics;
}

export interface FormulaEditorPluginContext {
  readonly editor?: FormulaEditorPluginReadContext;
  readonly container: HTMLElement;
  readonly signal: AbortSignal;
  readonly commands: FormulaEditorMountedCommands;
  getState(): FormulaEditorPluginState;
  subscribe(listener: (state: FormulaEditorPluginState) => void): () => void;
}

export interface FormulaEditorMountPlugin {
  id: string;
  slot?: FormulaEditorPluginSlot;
  mount(ctx: FormulaEditorPluginContext): () => void;
}

export interface FormulaEditorToolbarLayout {
  visible?: boolean;
  position?: 'top' | 'bottom';
}

export interface FormulaEditorLayoutOptions extends FormulaNumberingPlacement, FormulaLayoutWrapOptions {
  displayMode?: boolean;
  toolbar?: FormulaEditorToolbarLayout;
  className?: string;
}

export interface FormulaEditorOptions {
  el: HTMLElement;
  layout?: FormulaEditorLayoutOptions;
  plugins?: (FormulaEditorPlugin | FormulaEditorMountPlugin)[];
  metrics?: FormulaMetrics;
  font?: BrowserFontOptions;
}

export type FontEditorOptions = FormulaEditorOptions;

export interface FormulaEditorHandle extends FormulaEditorPluginCommands {
  loadLatex(source: string): FormulaLoadResult;
  save(): FormulaSaveResult;
  destroy(): void;
  getLatex(): string;
  getSelection(): FormulaSelection | null;
  canUndo(): boolean;
  canRedo(): boolean;
}

export interface FormulaEditorNumberingHandle extends FormulaEditorHandle {
  setNumberingView(options: FormulaNumberingPlacement): void;
}

interface ResolvedLayout {
  displayMode: boolean;
  toolbarVisible: boolean;
  toolbarPosition: 'top' | 'bottom';
  className?: string;
}

const liveEditors = new WeakMap<HTMLElement, FormulaEditorHandle>();

const CARET_STYLES = `
.formula-editor__svg [data-fx-role="caret"] {
  visibility: hidden;
}
.formula-editor__input:focus + .formula-editor__svg [data-fx-role="caret"] {
  visibility: visible;
}
@media (prefers-reduced-motion: no-preference) {
  .formula-editor__input:focus + .formula-editor__svg [data-fx-role="caret"] {
    animation: formulax-caret-blink 1s step-end infinite;
  }
}
@keyframes formulax-caret-blink {
  0% { opacity: 1; }
  50%, 100% { opacity: 0; }
}
`;

export function createFormulaEditor(options: FormulaEditorOptions): FormulaEditorNumberingHandle {
  if (!options || typeof options !== 'object') {
    throw new TypeError('createFormulaEditor requires an options object with an el property.');
  }
  const el = options.el;
  const HTMLElementClass = el?.ownerDocument?.defaultView?.HTMLElement ?? globalThis.HTMLElement;
  if (!HTMLElementClass || !(el instanceof HTMLElementClass)) {
    throw new TypeError('createFormulaEditor requires options.el to be an HTMLElement.');
  }
  const resolvedLayout = validateLayout(options.layout);
  const plugins = validatePlugins(options.plugins, el.ownerDocument);
  if (options.metrics !== undefined
    && (typeof options.metrics !== 'object' || options.metrics === null || typeof options.metrics.measureText !== 'function')) {
    throw new TypeError('createFormulaEditor metrics must be an object providing measureText.');
  }
  if (liveEditors.has(el)) {
    throw new Error('createFormulaEditor: the provided el already hosts a live formula editor instance.');
  }

  const document = el.ownerDocument;
  const AbortControllerClass = document.defaultView?.AbortController ?? globalThis.AbortController;
  const lifecycle = new AbortControllerClass();
  const eventOptions = { signal: lifecycle.signal };
  const session = createKernelSession();

  const root = document.createElement('div');
  root.className = ['formula-editor', resolvedLayout.className].filter(Boolean).join(' ');
  Object.assign(root.style, {
    display: 'flex',
    width: '100%',
    minWidth: '0',
    flexDirection: 'column',
    gap: 'var(--formula-editor-gap, 6px)',
  } satisfies Partial<CSSStyleDeclaration>);

  const surface = document.createElement('div');
  surface.className = 'formula-editor__surface';
  surface.setAttribute('data-fx-role', 'surface');
  Object.assign(surface.style, {
    position: 'relative',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'flex-start',
    minHeight: 'var(--formula-editor-surface-min-height, 56px)',
    padding: 'var(--formula-editor-surface-padding, 8px 12px)',
    border: '1px solid #d1d5db',
    borderRadius: '6px',
    background: 'var(--formula-editor-surface-background, #ffffff)',
    cursor: 'text',
    overflowX: 'auto',
    minWidth: '0',
  } satisfies Partial<CSSStyleDeclaration>);

  const input = document.createElement('input');
  input.className = 'formula-editor__input';
  input.type = 'text';
  input.setAttribute('aria-label', 'Formula editor');
  input.setAttribute('autocomplete', 'off');
  input.setAttribute('autocapitalize', 'off');
  input.setAttribute('spellcheck', 'false');
  Object.assign(input.style, {
    position: 'absolute',
    top: '0',
    left: '0',
    width: '1px',
    height: '1px',
    padding: '0',
    margin: '0',
    border: 'none',
    // 视觉隐藏：input 是真实的焦点/输入目标（1px + pointerEvents:none），隐藏方式
    // 不影响焦点与 beforeinput 投递。重开弹窗后 beforeinput 的恢复由 focus() 里的
    // blur+focus 重置编辑上下文负责（见下 focus()）。
    clipPath: 'inset(50%)',
    overflow: 'hidden',
    pointerEvents: 'none',
  } satisfies Partial<CSSStyleDeclaration>);

  const feedback = document.createElement('div');
  feedback.className = 'formula-editor__feedback';
  feedback.setAttribute('role', 'status');
  feedback.setAttribute('data-fx-role', 'feedback');
  const pluginCommands: FormulaEditorPluginCommands = Object.freeze({ insertFraction, insertStructure, focus });

  surface.appendChild(input);
  const bottomSlot = document.createComment('formula-editor bottom slot');
  root.append(surface, bottomSlot);
  const injectedMetrics = options.metrics;
  let browserMetrics: ReturnType<typeof createBrowserMetrics> | null = null;
  let metrics: FormulaMetrics;
  if (injectedMetrics === undefined) {
    browserMetrics = createBrowserMetrics(root);
    metrics = browserMetrics;
  } else {
    metrics = injectedMetrics;
  }
  const fonts = options.font && createFontController(document, options.font, (relayout) => {
    view.refreshFonts(relayout);
    if (relayout) syncView();
  }, () => composing);
  const view = createSvgView(document, fonts?.metrics(metrics, resolvedLayout.displayMode) ?? metrics, {
    ...options.layout,
    displayMode: resolvedLayout.displayMode,
    fonts,
    numberPlacement: 'svg',
  });
  surface.appendChild(view.getElement());
  const caretStyle = document.createElement('style');
  caretStyle.textContent = CARET_STYLES;
  root.append(feedback, caretStyle);
  el.appendChild(root);

  let composing = false;
  let completedComposition: string | undefined;
  let dragStart: FormulaCaretSelection | null = null;
  let dragPointer: number | null = null;
  const disposers: (() => void)[] = [];
  const pluginContainers: HTMLElement[] = [];
  const pluginListeners = new Set<(state: FormulaEditorPluginState) => void>();
  const hasMountedPlugins = resolvedLayout.toolbarVisible && plugins.some((plugin) => 'mount' in plugin);
  let pluginState: FormulaEditorPluginState;

  function hasSingleMathRange(): boolean {
    const doc = session.getDoc();
    const selection = session.getSelection();
    if (!selection.anchor || selection.anchor.rowId !== selection.rowId || textSelectionMode(doc, selection)) {
      return false;
    }
    const range = getSelectionRange(doc, selection);
    return !!range && range.end > range.start && !range.followingCells
      && !range.row.children.slice(range.start, range.end).some((node) =>
        isNumberingControl(node) || node.type === 'cr'
        || (node.type === 'multiline' && isNumberingEnv(node.env)),
      );
  }

  function readPluginState(): FormulaEditorPluginState {
    return Object.freeze({
      canUndo: session.canUndo(),
      canRedo: session.canRedo(),
      mode: textSelectionMode(session.getDoc(), session.getSelection()) ?? 'math',
      selection: session.getSelection().anchor ? 'range' : 'caret',
      hasSingleMathRange: hasSingleMathRange(),
      composing,
    });
  }

  if (hasMountedPlugins) pluginState = readPluginState();

  const pendingStates: FormulaEditorPluginState[] = [];
  let notifyingPlugins = false;

  function publishPluginState(): void {
    if (!hasMountedPlugins || lifecycle.signal.aborted) return;
    const next = readPluginState();
    if (next.canUndo === pluginState.canUndo && next.canRedo === pluginState.canRedo
      && next.mode === pluginState.mode && next.selection === pluginState.selection
      && next.hasSingleMathRange === pluginState.hasSingleMathRange && next.composing === pluginState.composing) return;
    pluginState = next;
    pendingStates.push(next);
    if (notifyingPlugins) return;

    notifyingPlugins = true;
    try {
      while (pendingStates.length) {
        const state = pendingStates.shift()!;
        for (const listener of [...pluginListeners]) {
          if (!pluginListeners.has(listener)) continue;
          try {
            listener(state);
          } catch {
            // Subscriber failures must not interrupt editor commands or other plugins.
          }
        }
      }
    } finally {
      notifyingPlugins = false;
    }
  }

  function syncView(): void {
    const style = document.defaultView?.getComputedStyle(surface);
    const padding = (Number.parseFloat(style?.paddingLeft ?? '') || 0)
      + (Number.parseFloat(style?.paddingRight ?? '') || 0);
    view.sync(session.getDoc(), session.getSelection(), surface.clientWidth - padding);
  }
  function setNumberingView(placement: FormulaNumberingPlacement): void {
    if (lifecycle.signal.aborted) return;
    view.setNumberingView({ ...placement, numberPlacement: 'svg' });
    syncView();
  }
  const unsubscribe = session.subscribe(() => {
    syncView();
    publishPluginState();
  });
  const ResizeObserverClass = document.defaultView?.ResizeObserver;
  const resizeObserver = ResizeObserverClass ? new ResizeObserverClass(syncView) : undefined;
  resizeObserver?.observe(surface);
  syncView();

  input.addEventListener('compositionstart', () => {
    composing = true;
    completedComposition = undefined;
    input.value = '';
    feedback.textContent = '';
    publishPluginState();
  }, eventOptions);

  input.addEventListener('compositionend', (event) => {
    composing = false;
    completedComposition = event.data;
    input.value = '';
    if (event.data) commitText(event.data, false);
    fonts?.resume();
    publishPluginState();
  }, eventOptions);

  input.addEventListener('beforeinput', (event) => {
    if (composing || event.isComposing) {
      return;
    }
    event.preventDefault();
    const completed = completedComposition;
    completedComposition = undefined;
    if (event.inputType === 'insertText' && typeof event.data === 'string' && event.data !== completed) {
      insertInput(event.data);
    }
  }, eventOptions);

  input.addEventListener('input', () => {
    if (!composing) {
      input.value = '';
    }
  }, eventOptions);

  input.addEventListener('copy', (event) => copyToClipboard(event, false), eventOptions);
  input.addEventListener('cut', (event) => copyToClipboard(event, true), eventOptions);
  input.addEventListener('paste', (event) => {
    if (composing) {
      return;
    }
    event.preventDefault();
    const result = session.pasteLatex(event.clipboardData?.getData('text/plain') ?? '');
    if (result.ok) {
      feedback.textContent = '';
    } else {
      const diagnostic = result.diagnostics[0];
      feedback.textContent = 'Cannot paste formula at character ' + (diagnostic.position + 1) + '. ' + diagnostic.message + '.';
    }
  }, eventOptions);

  function copyToClipboard(event: ClipboardEvent, cut: boolean): void {
    if (composing) {
      return;
    }
    event.preventDefault();
    if (cut) {
      const doc = session.getDoc();
      const selection = session.getSelection();
      if (getSelectionRange(doc, selection)?.followingCells &&
        !replaceSelection(doc, selection, []).changed) {
        feedback.textContent = 'Cut would leave an alignment row empty.';
        return;
      }
    }
    const result = session.copySelection();
    if (!result.ok) {
      if (result.reason === 'incomplete') {
        feedback.textContent = 'Fill each required slot before copying or cutting.';
      }
      return;
    }
    if (!event.clipboardData) {
      feedback.textContent = 'The clipboard is unavailable.';
      return;
    }
    try {
      event.clipboardData.setData('text/plain', result.latex);
    } catch {
      feedback.textContent = 'The clipboard is unavailable.';
      return;
    }
    feedback.textContent = '';
    if (cut) {
      session.deleteBackward();
    }
  }

  function editingTag(): boolean {
    return textSelectionMode(session.getDoc(), session.getSelection()) === 'formulaTag';
  }

  function insertInput(text: string): void {
    feedback.textContent = '';
    const mode = textSelectionMode(session.getDoc(), session.getSelection());
    if (mode !== undefined) {
      commitText(text, true);
    } else if (text === '&' && session.insertStructure({ type: 'multilineEdit', action: 'insertColumn' })) {
      return;
    } else if (text === '(' || text === '[') {
      session.insertStructure({ type: 'delimiters', open: text });
    } else if (text === ')' || text === ']') {
      if (!session.closeDelimiter(text)) {
        feedback.textContent = 'Move to the end of the matching bracket.';
      }
    } else if (text === '^' || text === '_') {
      if (!session.insertStructure({ type: 'scripts', role: text === '^' ? 'sup' : 'sub' })) {
        feedback.textContent = 'Choose a base that does not already have that script.';
      }
    } else {
      commitText(text, true);
    }
  }

  function commitText(text: string, mergeable: boolean): void {
    const inputText = editingTag() ? text : Array.from(text, normalizeMathCharacter).join('');
    if (!session.insertText(inputText, mergeable)) {
      feedback.textContent = 'This input contains unsupported characters.';
    }
  }

  function moveHorizontalOnScreen(right: boolean, extend: boolean): void {
    const doc = session.getDoc();
    const selection = session.getSelection();
    const range = extend ? null : getSelectionRange(doc, selection);
    if (range) {
      const forward = right !== view.isReflected(range.row.id);
      const edge = forward ? range.followingCells?.at(-1) ?? range : range;
      session.setCaret(edge.row.id, forward ? edge.end : edge.start);
      return;
    }
    const diagramTarget = view.moveDiagramHorizontal(selection, right ? 1 : -1);
    if (diagramTarget) {
      session.setCaret(diagramTarget.rowId, diagramTarget.offset, extend);
      return;
    }

    const reflected = view.isReflected(selection.rowId);
    const move = right !== reflected ? moveCaretRight : moveCaretLeft;
    const target = move(doc, selection);
    const targetReflected = view.isReflected(target.rowId);
    let offset = target.offset;
    if (reflected !== targetReflected) {
      const forward = right !== targetReflected;
      const parent = findRowEntry(doc.root, selection.rowId)?.parent;
      if (parent?.row.id === target.rowId) {
        // Leaving a mirrored row must reach the adjacent side of its wrapper.
        offset = parent.index + Number(forward);
      } else {
        // Enter at the visual edge near the starting position.
        const length = findRowEntry(doc.root, target.rowId)?.row.children.length ?? 0;
        offset = forward ? 0 : length;
      }
    }
    session.setCaret(target.rowId, offset, extend);
  }

  input.addEventListener('keydown', (keyEvent) => {
    if (composing || keyEvent.isComposing) {
      return;
    }
    completedComposition = undefined;
    const mod = keyEvent.ctrlKey || keyEvent.metaKey;
    if (keyEvent.key === 'Tab') {
      const moved = keyEvent.shiftKey
        ? session.movePreviousPlaceholder()
        : session.moveNextPlaceholder();
      if (moved) {
        keyEvent.preventDefault();
      }
      return;
    }
    if (mod && keyEvent.key.toLowerCase() === 'a') {
      keyEvent.preventDefault();
      session.selectAll();
      return;
    }
    if (mod && (keyEvent.key === 'z' || keyEvent.key === 'Z')) {
      keyEvent.preventDefault();
      if (keyEvent.shiftKey) {
        session.redo();
      } else {
        session.undo();
      }
      return;
    }
    if (mod && (keyEvent.key === 'y' || keyEvent.key === 'Y')) {
      keyEvent.preventDefault();
      session.redo();
      return;
    }
    if (!mod && !keyEvent.shiftKey) {
      const action = keyEvent.key === 'Enter' && !keyEvent.altKey ? 'insertRow'
        : keyEvent.key === 'Backspace' && keyEvent.altKey ? 'deleteRow'
        : keyEvent.key === 'Delete' && keyEvent.altKey ? 'deleteColumn'
        : undefined;
      if (action && session.insertStructure({ type: 'multilineEdit', action })) {
        keyEvent.preventDefault();
        return;
      }
    }
    if (keyEvent.key === 'Backspace' || keyEvent.key === 'Delete') {
      keyEvent.preventDefault();
      if (keyEvent.key === 'Backspace') {
        session.deleteBackward();
      } else {
        session.deleteForward();
      }
      return;
    }
    if (keyEvent.key === 'ArrowLeft' || keyEvent.key === 'ArrowRight') {
      keyEvent.preventDefault();
      moveHorizontalOnScreen(keyEvent.key === 'ArrowRight', keyEvent.shiftKey);
      return;
    }
    if (keyEvent.key === 'ArrowUp' || keyEvent.key === 'ArrowDown') {
      const up = keyEvent.key === 'ArrowUp';
      keyEvent.preventDefault();
      const moved = up ? session.moveCaretUp(keyEvent.shiftKey) : session.moveCaretDown(keyEvent.shiftKey);
      if (!moved) {
        const hit = view.moveVisualLine(session.getSelection(), up ? -1 : 1);
        if (hit) {
          session.setCaret(hit.rowId, hit.offset, keyEvent.shiftKey);
          syncView();
        }
      }
    }
  }, eventOptions);

  surface.addEventListener('pointerdown', (event) => {
    if (event.button !== 0 || composing) {
      return;
    }
    const hit = view.hitTest(event.clientX, event.clientY);
    if (!hit && event.target !== surface) {
      return;
    }
    event.preventDefault();
    if (hit) {
      const selection = session.getSelection();
      dragStart = event.shiftKey ? selection.anchor ?? selection : hit;
      dragPointer = event.pointerId;
      session.setRange(dragStart, hit);
      // Clicking the same logical point can change its wrapped line and always restarts the caret.
      if (!selection.anchor && selection.rowId === hit.rowId && selection.offset === hit.offset) {
        syncView();
      }
    }
    focus();
  }, eventOptions);

  surface.addEventListener('pointermove', (event) => {
    if (dragStart && dragPointer === event.pointerId && event.buttons === 1 && !composing) {
      if (!surface.hasPointerCapture?.(event.pointerId)) {
        surface.setPointerCapture?.(event.pointerId);
      }
      const bounds = surface.getBoundingClientRect();
      const inside = event.clientX >= bounds.left && event.clientX <= bounds.right
        && event.clientY >= bounds.top && event.clientY <= bounds.bottom;
      const hit = view.hitTest(event.clientX, event.clientY, inside);
      if (hit) {
        session.setRange(dragStart, hit);
      }
    }
  }, eventOptions);

  function endDrag(event: PointerEvent): void {
    if (dragPointer === event.pointerId) {
      dragPointer = null;
      dragStart = null;
    }
  }
  surface.addEventListener('pointerup', endDrag, eventOptions);
  surface.addEventListener('pointercancel', endDrag, eventOptions);
  surface.addEventListener('lostpointercapture', endDrag, eventOptions);
  surface.addEventListener('dblclick', (event) => {
    if (composing) {
      return;
    }
    const hit = view.hitStructure(event.clientX, event.clientY);
    if (hit) {
      event.preventDefault();
      session.setRange(hit.start, hit.end);
      focus();
    }
  }, eventOptions);

  function loadLatex(source: string): FormulaLoadResult {
    return session.loadLatex(source);
  }

  function save(): FormulaSaveResult {
    const result = session.save();
    if (!result.ok && result.reason === 'incomplete') {
      session.setCaret(result.target.rowId, result.target.offset);
      focus();
    }
    return result;
  }

  function insertFraction(): boolean {
    return insertStructure({ type: 'frac' });
  }

  function insertStructure(structure: FormulaStructure): boolean {
    if (lifecycle.signal.aborted || composing) {
      return false;
    }
    const applied = session.insertStructure(structure);
    if (applied) {
      focus();
    }
    return applied;
  }

  function focus(): void {
    if (!lifecycle.signal.aborted) {
      input.focus();
      // Chromium 会在弹窗由 contenteditable 内的触发器（CKEditor widget）重开时
      // 残留陈旧的 editing host：input 已是 activeElement、keydown 照常投递，但
      // beforeinput 不再触发（裸 focus() 对已聚焦元素是 no-op）。对已聚焦的 input
      // 再做一次 blur+focus，重置编辑上下文即可恢复 beforeinput 投递。
      const doc = input.ownerDocument;
      if (doc && doc.activeElement === input) {
        input.blur();
        input.focus();
      }
    }
  }

  function getLatex(): string {
    return serializeFormulaDoc(session.getDoc());
  }

  function getSelection(): FormulaSelection | null {
    return session.getSelection();
  }

  function canUndo(): boolean {
    return session.canUndo();
  }

  function canRedo(): boolean {
    return session.canRedo();
  }

  function mountPlugins(): void {
    if (!resolvedLayout.toolbarVisible) return;
    const commands: FormulaEditorMountedCommands = Object.freeze({
      insertStructure(structure: FormulaStructure) {
        if (lifecycle.signal.aborted || composing) return false;
        const before = session.getDoc();
        if (session.insertStructure(structure)) focus();
        return before !== session.getDoc();
      },
      insertLatex(source: string): FormulaEditorInsertResult {
        if (lifecycle.signal.aborted) return { ok: false, reason: 'disposed' };
        if (composing) return { ok: false, reason: 'composing' };
        const before = session.getDoc();
        const result = session.pasteLatex(source);
        if (!result.ok) return { ok: false, reason: 'invalid', diagnostics: result.diagnostics };
        const changed = before !== session.getDoc();
        if (changed) focus();
        return { ok: true, changed };
      },
      undo: () => editHistory('undo'),
      redo: () => editHistory('redo'),
      focus() {
        if (!composing) focus();
      },
      getSelectedMathLatex() {
        if (composing || lifecycle.signal.aborted || !hasSingleMathRange()) return null;
        const result = session.copySelection();
        return result.ok ? result.latex || null : null;
      },
    });

    function editHistory(action: 'undo' | 'redo'): boolean {
      if (lifecycle.signal.aborted || composing || !session[action]()) return false;
      focus();
      return true;
    }

    function place(container: HTMLElement, slot: FormulaEditorPluginSlot): void {
      if (typeof slot === 'string') root.insertBefore(container, slot === 'top' ? surface : bottomSlot);
      else slot.appendChild(container);
      pluginContainers.push(container);
    }

    let legacyToolbar: HTMLDivElement | undefined;
    for (const plugin of plugins) {
      if ('actions' in plugin) {
        if (plugin.actions.length === 0) continue;
        if (!legacyToolbar) {
          legacyToolbar = document.createElement('div');
          legacyToolbar.className = 'formula-editor__toolbar';
          legacyToolbar.setAttribute('data-fx-role', 'toolbar');
          Object.assign(legacyToolbar.style, { display: 'flex', flexWrap: 'wrap', gap: '6px' });
          place(legacyToolbar, resolvedLayout.toolbarPosition);
        }
        for (const { label, run } of plugin.actions) {
          const button = document.createElement('button');
          button.type = 'button';
          button.className = 'formula-editor__toolbar-button';
          button.textContent = label;
          button.setAttribute('aria-label', label);
          Object.assign(button.style, {
            fontSize: '13px', lineHeight: '1.4', padding: '2px 10px', border: '1px solid #d1d5db',
            borderRadius: '4px', background: '#f9fafb', color: '#111827', cursor: 'pointer',
          });
          button.addEventListener('click', () => run(pluginCommands), eventOptions);
          legacyToolbar.appendChild(button);
        }
        continue;
      }

      legacyToolbar = undefined;
      const container = document.createElement('div');
      container.className = 'formula-editor__plugin';
      container.dataset.fxPlugin = plugin.id;
      place(container, plugin.slot ?? resolvedLayout.toolbarPosition);

      const dispose = plugin.mount(Object.freeze<FormulaEditorPluginContext>({
        container,
        signal: lifecycle.signal,
        commands,
        editor: Object.freeze<FormulaEditorPluginReadContext>({
          getLatex: () => lifecycle.signal.aborted ? '' : getLatex(),
          font: options.font,
          metrics: injectedMetrics,
        }),
        getState: () => pluginState,
        subscribe(listener) {
          const notify = (state: FormulaEditorPluginState) => listener(state);
          if (!lifecycle.signal.aborted) pluginListeners.add(notify);
          return () => { pluginListeners.delete(notify); };
        },
      }));
      if (typeof dispose !== 'function') {
        throw new TypeError('plugin ' + plugin.id + ' mount must return a disposal function.');
      }
      disposers.push(dispose);
    }
  }

  function destroy(): void {
    if (lifecycle.signal.aborted) {
      return;
    }
    lifecycle.abort();
    pluginListeners.clear();
    pendingStates.length = 0;
    for (const dispose of disposers.splice(0).reverse()) {
      try {
        dispose();
      } catch {
        // A failing plugin must not prevent cleanup of other plugins or the editor.
      }
    }
    for (const container of pluginContainers.splice(0)) container.remove();
    resizeObserver?.disconnect();
    fonts?.destroy();
    liveEditors.delete(el);
    unsubscribe();
    view.destroy();
    if (browserMetrics) {
      browserMetrics.destroy();
    }
    root.remove();
  }

  const handle: FormulaEditorNumberingHandle = {
    loadLatex,
    save,
    insertFraction,
    insertStructure,
    focus,
    destroy,
    getLatex,
    getSelection,
    canUndo,
    canRedo,
    setNumberingView,
  };
  liveEditors.set(el, handle);
  try {
    mountPlugins();
  } catch (error) {
    destroy();
    throw error;
  }
  return handle;
}

function normalizeMathCharacter(char: string): string {
  switch (char) {
    case '＋': return '+';
    case '－': return '-';
    case '＝': return '=';
    case '＜': return '<';
    case '＞': return '>';
    default: return /^[Ａ-Ｚａ-ｚ０-９]$/.test(char) ? char.normalize('NFKC') : char;
  }
}

function validateLayout(layout?: FormulaEditorLayoutOptions): ResolvedLayout {
  if (layout === undefined) {
    return { toolbarVisible: true, toolbarPosition: 'top', displayMode: true };
  }
  if (!layout || typeof layout !== 'object') {
    throw new TypeError('formula editor layout options must be an object.');
  }
  const toolbar = layout.toolbar === undefined ? {} : layout.toolbar;
  if (!toolbar || typeof toolbar !== 'object') {
    throw new TypeError('formula editor toolbar layout options must be an object.');
  }
  const position = toolbar.position === undefined ? 'top' : toolbar.position;
  if (position !== 'top' && position !== 'bottom') {
    throw new TypeError(
      `formula editor toolbar position must be "top" or "bottom", received ${JSON.stringify(String(position))}.`,
    );
  }
  const visible = toolbar.visible === undefined ? true : toolbar.visible;
  if (typeof visible !== 'boolean') {
    throw new TypeError('formula editor toolbar visible flag must be a boolean.');
  }
  if (layout.className !== undefined && typeof layout.className !== 'string') {
    throw new TypeError('formula editor layout className must be a string.');
  }
  if (layout.displayMode !== undefined && typeof layout.displayMode !== 'boolean') {
    throw new TypeError('formula editor layout displayMode must be a boolean.');
  }
  return {
    toolbarVisible: visible, toolbarPosition: position, className: layout.className,
    displayMode: layout.displayMode ?? true,
  };
}

function validatePlugins(
  plugins: FormulaEditorOptions['plugins'],
  document: Document,
): NonNullable<FormulaEditorOptions['plugins']> {
  if (plugins === undefined) {
    return [];
  }
  if (!Array.isArray(plugins)) {
    throw new TypeError('formula editor plugins must be an array.');
  }
  const seenPluginIds = new Set<string>();
  for (const plugin of plugins) {
    if (!plugin || typeof plugin !== 'object') {
      throw new TypeError('each formula editor plugin must be an object.');
    }
    if (typeof plugin.id !== 'string' || plugin.id.length === 0) {
      throw new TypeError('each formula editor plugin requires a non-empty string id.');
    }
    if (seenPluginIds.has(plugin.id)) {
      throw new TypeError(`duplicate formula editor plugin id: ${plugin.id}.`);
    }
    seenPluginIds.add(plugin.id);
    if ('mount' in plugin) {
      if ('actions' in plugin || typeof plugin.mount !== 'function') {
        throw new TypeError('plugin ' + plugin.id + ' requires either mount or actions.');
      }
      const slot = plugin.slot;
      if (slot !== undefined && slot !== 'top' && slot !== 'bottom') {
        const ElementClass = document.defaultView?.HTMLElement ?? globalThis.HTMLElement;
        if (!ElementClass || !(slot instanceof ElementClass) || !slot.isConnected || slot.ownerDocument !== document) {
          throw new TypeError('plugin ' + plugin.id + ' slot requires a connected HTMLElement in the editor document.');
        }
      }
      continue;
    }
    if (!Array.isArray(plugin.actions)) {
      throw new TypeError(`plugin ${plugin.id} requires an actions array.`);
    }
    const seenActionIds = new Set<string>();
    for (const action of plugin.actions) {
      if (!action || typeof action !== 'object') {
        throw new TypeError(`each action of plugin ${plugin.id} must be an object.`);
      }
      if (typeof action.id !== 'string' || action.id.length === 0) {
        throw new TypeError(`each action of plugin ${plugin.id} requires a non-empty string id.`);
      }
      if (seenActionIds.has(action.id)) {
        throw new TypeError(`duplicate action id "${action.id}" in plugin "${plugin.id}".`);
      }
      seenActionIds.add(action.id);
      if (typeof action.label !== 'string' || action.label.trim().length === 0) {
        throw new TypeError(`action ${plugin.id}.${action.id} requires a non-empty string label.`);
      }
      if (typeof action.run !== 'function') {
        throw new TypeError(`action ${plugin.id}.${action.id} requires a run function.`);
      }
    }
  }
  return plugins;
}
