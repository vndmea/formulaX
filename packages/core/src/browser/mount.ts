import { isNumberingControl, isNumberingEnv } from '../kernel/multiline-env';
import { createKernelSession } from '../kernel/session';
import { collectRequiredEmptyRows, getSelectionRange, textSelectionMode } from '../kernel/selection';
import { serializeFormulaDoc } from '../kernel/latex/serialize';
import type { FormulaDoc, FormulaLoadResult, FormulaSaveResult, FormulaSelection, FormulaStructure } from '../kernel/types';
import type { FormulaMetrics, FormulaNumberingPlacement } from '../layout/types';
import { createFontController } from '../metrics/font-controller';
import { createBrowserMetrics } from '../metrics/browser';
import { createSvgView } from '../view/svg';
import { createMathMLTrack, syncMathMLNumbering } from '../view/mathml';
import { createSurfaceBridge } from './focus';
import { bindInput } from './input';
import { validateLayout, validatePlugins } from './options';
import type {
  FormulaEditorHandle,
  FormulaEditorInsertResult,
  FormulaEditorMountedCommands,
  FormulaEditorNumberingHandle,
  FormulaEditorOptions,
  FormulaEditorPluginCommands,
  FormulaEditorPluginContext,
  FormulaEditorPluginReadContext,
  FormulaEditorPluginSlot,
  FormulaEditorPluginState,
} from './types';

const liveEditors = new WeakMap<HTMLElement, FormulaEditorHandle>();

const EDITOR_STYLES = `
.formula-editor > .formula-editor__plugin:has(> .fx-toolbar:not([hidden])):has(+ .formula-editor__surface) > .fx-toolbar {
  --fx-toolbar-shadow: none;
  border-inline: 1px solid #d1d5db;
}
.formula-editor__plugin:has(> .fx-toolbar:not([hidden])) + .formula-editor__surface {
  margin-block-start: calc(0px - var(--formula-editor-gap, 6px));
  --formula-editor-surface-top-border: 0px;
  --formula-editor-surface-top-radius: 0px;
}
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
    borderBlockStartWidth: 'var(--formula-editor-surface-top-border, 1px)',
    borderRadius: 'var(--formula-editor-surface-top-radius, 6px) var(--formula-editor-surface-top-radius, 6px) 6px 6px',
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
  }, () => composition.active);
  const view = createSvgView(document, fonts?.metrics(metrics, resolvedLayout.displayMode) ?? metrics, {
    ...options.layout,
    displayMode: resolvedLayout.displayMode,
    fonts,
    numberPlacement: 'svg',
  });
  surface.appendChild(view.getElement());
  const editorStyle = document.createElement('style');
  editorStyle.textContent = EDITOR_STYLES;
  root.append(feedback, editorStyle);
  el.appendChild(root);

  const composition = { active: false };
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
      composing: composition.active,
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

  const mathml = options.mathml === true;
  let mathDoc: FormulaDoc | undefined;
  let mathTrack: HTMLSpanElement | undefined;

  function syncMathML(doc: FormulaDoc): void {
    if (mathDoc === doc) return;
    mathDoc = doc;
    mathTrack?.remove();
    const svg = view.getElement();
    const empty = doc.root.children.length === 0;
    const incomplete = !empty && collectRequiredEmptyRows(doc).length > 0;
    mathTrack = empty || incomplete ? undefined : createMathMLTrack(
      document, doc, resolvedLayout.displayMode ? 'block' : 'inline',
    );
    if (mathTrack) {
      surface.appendChild(mathTrack);
      svg.setAttribute('aria-hidden', 'true');
      svg.removeAttribute('aria-label');
      syncMathMLNumbering(mathTrack, svg);
    } else {
      svg.removeAttribute('aria-hidden');
      svg.setAttribute('aria-label', empty ? 'Empty formula' : incomplete ? 'Incomplete formula' : serializeFormulaDoc(doc));
    }
  }

  function syncView(): void {
    const style = document.defaultView?.getComputedStyle(surface);
    const padding = (Number.parseFloat(style?.paddingLeft ?? '') || 0)
      + (Number.parseFloat(style?.paddingRight ?? '') || 0);
    const doc = session.getDoc();
    const computed = Number.parseFloat(style?.width ?? '');
    const borders = style?.boxSizing === 'border-box'
      ? (Number.parseFloat(style.borderLeftWidth) || 0) + (Number.parseFloat(style.borderRightWidth) || 0) : 0;
    const available = Number.isFinite(computed)
      ? computed - (style?.boxSizing === 'border-box' ? padding + borders : 0)
      : surface.clientWidth - padding;
    view.sync(doc, session.getSelection(), available);
    if (mathml) syncMathML(doc);
  }
  function setNumberingView(placement: FormulaNumberingPlacement): void {
    if (lifecycle.signal.aborted) return;
    view.setNumberingView({ ...placement, numberPlacement: 'svg' });
    syncView();
    if (mathTrack) syncMathMLNumbering(mathTrack, view.getElement());
  }
  const unsubscribe = session.subscribe(() => {
    syncView();
    publishPluginState();
  });
  const ResizeObserverClass = document.defaultView?.ResizeObserver;
  const resizeObserver = ResizeObserverClass ? new ResizeObserverClass(syncView) : undefined;
  resizeObserver?.observe(surface);
  syncView();

  const navigation = createSurfaceBridge({
    input, surface, session, view, eventOptions, isComposing: () => composition.active, syncView,
  });
  bindInput({
    input, feedback, session, eventOptions, composition, publishPluginState,
    clipboardMathML: options.clipboardMathML === true,
    resumeFonts: () => fonts?.resume(),
    moveHorizontalOnScreen: navigation.moveHorizontalOnScreen,
    moveVerticalOnScreen: navigation.moveVerticalOnScreen,
  });
  navigation.bindPointerEvents();
  function focus(): void {
    navigation.focus();
  }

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
    if (lifecycle.signal.aborted || composition.active) {
      return false;
    }
    const applied = session.insertStructure(structure);
    if (applied) {
      focus();
    }
    return applied;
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
        if (lifecycle.signal.aborted || composition.active) return false;
        const before = session.getDoc();
        if (session.insertStructure(structure)) focus();
        return before !== session.getDoc();
      },
      insertLatex(source: string, options?: { focusFirstSlot?: boolean }): FormulaEditorInsertResult {
        if (lifecycle.signal.aborted) return { ok: false, reason: 'disposed' };
        if (composition.active) return { ok: false, reason: 'composing' };
        const before = session.getDoc();
        const result = session.pasteLatex(source, options?.focusFirstSlot);
        if (!result.ok) return { ok: false, reason: 'invalid', diagnostics: result.diagnostics };
        const changed = before !== session.getDoc();
        if (changed) focus();
        return { ok: true, changed };
      },
      undo: () => editHistory('undo'),
      redo: () => editHistory('redo'),
      focus() {
        if (!composition.active) focus();
      },
      getSelectedMathLatex() {
        if (composition.active || lifecycle.signal.aborted || !hasSingleMathRange()) return null;
        const result = session.copySelection();
        return result.ok ? result.latex || null : null;
      },
    });

    function editHistory(action: 'undo' | 'redo'): boolean {
      if (lifecycle.signal.aborted || composition.active || !session[action]()) return false;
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
