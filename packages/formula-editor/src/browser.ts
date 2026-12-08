import { createKernelSession } from './kernel/session';
import { serializeFormulaDoc } from './kernel/latex/serialize';
import type {
  FormulaCaretSelection,
  FormulaLoadResult,
  FormulaSaveResult,
} from './kernel/types';
import { createBrowserMetrics } from './metrics/browser';
import { createSvgView } from './view/svg';

export interface FormulaEditorPluginCommands {
  insertFraction(): boolean;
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

export interface FormulaEditorToolbarLayout {
  visible?: boolean;
  position?: 'top' | 'bottom';
}

export interface FormulaEditorLayoutOptions {
  toolbar?: FormulaEditorToolbarLayout;
  className?: string;
}

export interface FormulaEditorOptions {
  el: HTMLElement;
  layout?: FormulaEditorLayoutOptions;
  plugins?: FormulaEditorPlugin[];
}

export interface FormulaEditorHandle {
  loadLatex(source: string): FormulaLoadResult;
  save(): FormulaSaveResult;
  insertFraction(): boolean;
  focus(): void;
  destroy(): void;
  getLatex(): string;
  getSelection(): FormulaCaretSelection | null;
  canUndo(): boolean;
  canRedo(): boolean;
}

interface ResolvedLayout {
  toolbarVisible: boolean;
  toolbarPosition: 'top' | 'bottom';
  className?: string;
}

const liveEditors = new WeakMap<HTMLElement, FormulaEditorHandle>();

export function createFormulaEditor(options: FormulaEditorOptions): FormulaEditorHandle {
  if (!options || typeof options !== 'object') {
    throw new TypeError('createFormulaEditor requires an options object with an el property.');
  }
  const el = options.el;
  const HTMLElementClass = el?.ownerDocument?.defaultView?.HTMLElement ?? globalThis.HTMLElement;
  if (!HTMLElementClass || !(el instanceof HTMLElementClass)) {
    throw new TypeError('createFormulaEditor requires options.el to be an HTMLElement.');
  }
  const resolvedLayout = validateLayout(options.layout);
  const plugins = validatePlugins(options.plugins);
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
    display: 'inline-flex',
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
    overflow: 'hidden',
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
    opacity: '0',
    overflow: 'hidden',
    pointerEvents: 'none',
  } satisfies Partial<CSSStyleDeclaration>);

  const pluginCommands: FormulaEditorPluginCommands = Object.freeze({ insertFraction, focus });

  const showToolbar = resolvedLayout.toolbarVisible && plugins.some((plugin) => plugin.actions.length > 0);
  let toolbar: HTMLDivElement | null = null;
  if (showToolbar) {
    toolbar = document.createElement('div');
    toolbar.className = 'formula-editor__toolbar';
    toolbar.setAttribute('data-fx-role', 'toolbar');
    Object.assign(toolbar.style, {
      display: 'flex',
      flexWrap: 'wrap',
      gap: '6px',
    } satisfies Partial<CSSStyleDeclaration>);
    for (const plugin of plugins) {
      for (const action of plugin.actions) {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'formula-editor__toolbar-button';
        button.textContent = action.label;
        button.setAttribute('aria-label', action.label);
        Object.assign(button.style, {
          fontSize: '13px',
          lineHeight: '1.4',
          padding: '2px 10px',
          border: '1px solid #d1d5db',
          borderRadius: '4px',
          background: '#f9fafb',
          color: '#111827',
          cursor: 'pointer',
        } satisfies Partial<CSSStyleDeclaration>);
        const { run } = action;
        button.addEventListener('click', () => {
          run(pluginCommands);
        }, eventOptions);
        toolbar.appendChild(button);
      }
    }
  }

  surface.appendChild(input);
  if (toolbar) {
    if (resolvedLayout.toolbarPosition === 'bottom') {
      root.appendChild(surface);
      root.appendChild(toolbar);
    } else {
      root.appendChild(toolbar);
      root.appendChild(surface);
    }
  } else {
    root.appendChild(surface);
  }
  const metrics = createBrowserMetrics(root);
  const view = createSvgView(document, metrics);
  surface.appendChild(view.getElement());
  el.appendChild(root);

  const syncView = (): void => {
    view.sync(session.getDoc(), session.getSelection());
  };
  const unsubscribe = session.subscribe(syncView);
  syncView();

  input.addEventListener('beforeinput', (event) => {
    event.preventDefault();
    if (event.inputType === 'insertText' && typeof event.data === 'string') {
      session.insertText(event.data);
    }
  }, eventOptions);

  input.addEventListener('keydown', (keyEvent) => {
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
    if (keyEvent.key === 'Backspace') {
      keyEvent.preventDefault();
      session.deleteBackward();
      return;
    }
    if (keyEvent.key === 'ArrowLeft') {
      keyEvent.preventDefault();
      session.moveCaretLeft();
      return;
    }
    if (keyEvent.key === 'ArrowRight') {
      keyEvent.preventDefault();
      session.moveCaretRight();
      return;
    }
    if (keyEvent.key === 'ArrowUp') {
      keyEvent.preventDefault();
      session.moveCaretUp();
      return;
    }
    if (keyEvent.key === 'ArrowDown') {
      keyEvent.preventDefault();
      session.moveCaretDown();
      return;
    }
  }, eventOptions);

  surface.addEventListener('pointerdown', (event) => {
    if (event.button !== 0) {
      return;
    }
    event.preventDefault();
    const hit = view.hitTest(event.clientX, event.clientY);
    if (hit) {
      session.setCaret(hit.rowId, hit.offset);
    }
    focus();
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
    if (lifecycle.signal.aborted) {
      return false;
    }
    const applied = session.insertFraction();
    if (applied) {
      focus();
    }
    return applied;
  }

  function focus(): void {
    if (!lifecycle.signal.aborted) {
      input.focus();
    }
  }

  function getLatex(): string {
    return serializeFormulaDoc(session.getDoc());
  }

  function getSelection(): FormulaCaretSelection | null {
    const selection = session.getSelection();
    return { rowId: selection.rowId, offset: selection.offset };
  }

  function canUndo(): boolean {
    return session.canUndo();
  }

  function canRedo(): boolean {
    return session.canRedo();
  }

  function destroy(): void {
    if (lifecycle.signal.aborted) {
      return;
    }
    lifecycle.abort();
    liveEditors.delete(el);
    unsubscribe();
    view.destroy();
    metrics.destroy();
    root.remove();
  }

  const handle: FormulaEditorHandle = {
    loadLatex,
    save,
    insertFraction,
    focus,
    destroy,
    getLatex,
    getSelection,
    canUndo,
    canRedo,
  };
  liveEditors.set(el, handle);
  return handle;
}

function validateLayout(layout?: FormulaEditorLayoutOptions): ResolvedLayout {
  if (layout === undefined) {
    return { toolbarVisible: true, toolbarPosition: 'top' };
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
  return { toolbarVisible: visible, toolbarPosition: position, className: layout.className };
}

function validatePlugins(plugins?: FormulaEditorPlugin[]): FormulaEditorPlugin[] {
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
