import type { Editor, TinyMCE } from 'tinymce';
import {
  createHostDialogs, createHostCodec, isValidId,
  type HostModalInput, type HostOptions, type EditCommandOptions,
  type RefCommandOptions,
} from '@formulaxjs/formula-editor/host';
import { HostDocument } from './document';
import {
  configureMarkup, FORMULA_SELECTOR, createFormula, createRef, readFormula,
} from './markup';
import { attachWidgetStyling } from './style';

export { createHostCodec } from '@formulaxjs/formula-editor/host';
export type {
  HostRecord, HostCodec, HostCodecOptions, HostEnvelope,
  HostModalChromeOptions, HostModalEditorOptions, HostNumberingOptions,
  HostOptions, HostWrapOptions, EditCommandOptions, RefCommandOptions,
} from '@formulaxjs/formula-editor/host';

export const FORMULAX_TINYMCE_PLUGIN = 'formulax';
export const FORMULAX_TINYMCE_BUTTON = 'formulax';
export const FORMULAX_TINYMCE_REFERENCE_BUTTON = 'formulaxreference';

const FORMULA_COMMAND = 'FormulaXInsert';
const REFERENCE_COMMAND = 'FormulaXInsertReference';
const PLUGIN_OPTIONS = 'formulax_options';
const registered = new WeakSet<TinyMCE>();

function resolveOptions(defaults: HostOptions, overrides: HostOptions): HostOptions {
  const numbering = overrides.numbering === false ? false
    : overrides.numbering ? { ...(defaults.numbering || {}), ...overrides.numbering }
    : defaults.numbering;
  return {
    ...defaults, ...overrides, numbering,
    editor: { ...defaults.editor, ...overrides.editor },
    modal: { ...defaults.modal, ...overrides.modal },
    wrap: { ...defaults.wrap, ...overrides.wrap },
  };
}

function findFormula(from: Node | null, body: HTMLElement): HTMLElement | undefined {
  for (let element = from?.nodeType === 1 ? from as Element : from?.parentElement;
    element && element !== body; element = element.parentElement) {
    if (element.matches(FORMULA_SELECTOR) && body.contains(element) && readFormula(element)) {
      return element as HTMLElement;
    }
  }
}

function trackSelection(editor: Editor) {
  const body = editor.getBody();
  const range = editor.selection.getRng().cloneRange();
  const bookmark = editor.selection.getBookmark(2, true);
  const anchors = [range.startContainer, range.endContainer];
  const available = () => body.isConnected && anchors.every((node) => body.contains(node));

  return {
    range,
    available,
    restore(): boolean {
      if (!available()) return false;
      editor.focus();
      editor.selection.moveToBookmark(bookmark);
      const restored = editor.selection.getRng();
      if (restored.startContainer !== range.startContainer || restored.endContainer !== range.endContainer
        || restored.startOffset !== range.startOffset || restored.endOffset !== range.endOffset) {
        editor.selection.setRng(range);
      }
      return editor.selection.isEditable();
    },
  };
}

function openPlugin(editor: Editor, tinymce: TinyMCE, defaults: HostOptions): void {
  editor.options.register(PLUGIN_OPTIONS, { processor: 'object', default: {} });
  const options = resolveOptions(defaults, editor.options.get(PLUGIN_OPTIONS) as HostOptions);
  const numbering = new HostDocument(editor, options);
  const codec = createHostCodec(options.codec);
  const dialogs = createHostDialogs();
  const english = options.modal?.locale === 'en';
  const formulaText = english ? 'Insert formula' : '插入公式';
  const referenceText = english ? 'Insert formula reference' : '插入公式引用';
  const active = () => editor.initialized && !editor.removed && editor.getBody().isConnected
    && editor.hasEditableRoot() && !editor.mode.isReadOnly();
  let releaseStyle: (() => void) | undefined;
  let draggingFromEditor = false;
  let nativeMovePending = false;

  const refresh = () => numbering.refresh();

  function dialogLocation() {
    const document = editor.getContainer().ownerDocument;
    const trigger = document.activeElement as HTMLElement | null;
    return { document, trigger: trigger && trigger !== document.body ? trigger : undefined };
  }

  function reportFailure() {
    if (!editor.removed) {
      editor.notificationManager.open({
        type: 'error',
        text: english ? 'Could not open the formula editor.' : '无法打开公式编辑器。',
      });
    }
  }

  function canEditFormula(element: HTMLElement): boolean {
    const body = editor.getBody();
    const ancestor = element.parentElement;
    return active() && body.contains(element) && ancestor !== null
      && editor.dom.getContentEditableParent(ancestor) !== 'false';
  }

  async function editFormula(command: EditCommandOptions = {}, existing?: HTMLElement): Promise<void> {
    if (!active()) return;
    const body = editor.getBody();
    const selected = existing ?? findFormula(editor.selection.getNode(), body);
    if (selected ? !canEditFormula(selected) : !editor.selection.isEditable()) return;
    const original = selected ? readFormula(selected) : null;
    const configuredDisplay = options.numbering ? options.numbering.defaultDisplay : undefined;
    const display = original?.display ?? (command.display === 'block' || command.display === 'inline'
      ? command.display : configuredDisplay ?? 'inline');
    const selection = trackSelection(editor);
    const location = dialogLocation();
    const input: HostModalInput = {
      ...location, initialLatex: original?.latex, allowEmpty: Boolean(original),
      editor: options.editor, modal: options.modal,
    };

    let result: { latex: string; numbered?: boolean } | null;
    if (options.numbering === false) {
      const latex = await dialogs.edit(input);
      result = latex === null ? null : { latex, numbered: original?.numbered };
    } else {
      result = await dialogs.editNumbered({
        ...input, display, initialNumbered: original?.numbered,
        previewNumbering: (latex, numbered) => numbering.preview(display, original?.id, latex, numbered, selection.range),
      });
    }
    if (!result || !active()) return;

    const id = original?.id;
    if (selected) {
      const current = readFormula(selected);
      if (!canEditFormula(selected) || !current || !original || current.id !== id || current.latex !== original.latex
        || current.display !== original.display || current.numbered !== original.numbered) return;
      if (result.latex === current.latex && result.numbered === current.numbered) return;
      editor.undoManager.transact(() => {
        if (!result.latex.trim()) {
          editor.selection.select(selected);
          editor.execCommand('Delete');
        } else {
          const element = createFormula(body.ownerDocument, { ...current, ...result });
          selected.replaceWith(element);
          editor.selection.select(element);
        }
        refresh();
      });
    } else {
      if (!result.latex.trim() || !selection.available()) return;
      const id = numbering.allocateId(display);
      if (!active() || !selection.restore()) return;
      editor.undoManager.transact(() => {
        editor.insertContent(createFormula(body.ownerDocument, { id, display, ...result }).outerHTML);
        numbering.rememberId(id);
        refresh();
      });
    }
    if (location.trigger?.isConnected) location.trigger.focus({ preventScroll: true });
  }

  async function insertReference(command: RefCommandOptions = {}): Promise<void> {
    if (!active() || options.numbering === false || !editor.selection.isEditable()) return;
    const selection = trackSelection(editor);
    const location = dialogLocation();
    const canChoose = (id: string) => active() && selection.available()
      && Boolean(numbering.coordinator.getEntry(id)?.primary)
      && Boolean(numbering.coordinator.getElement(id)?.isConnected);
    const id = command.targetId ?? await dialogs.chooseReference({
      ...location, options,
      choices: () => numbering.choices(),
      subscribe: (listener) => numbering.coordinator.subscribe(listener),
      canChoose,
    });
    if (!isValidId(id) || !canChoose(id) || !selection.restore()) return;
    editor.undoManager.transact(() => {
      const label = numbering.formatReference(id, '[??]');
      editor.insertContent(createRef(editor.getDoc(), id, label).outerHTML);
      refresh();
    });
    if (location.trigger?.isConnected) location.trigger.focus({ preventScroll: true });
  }

  editor.addCommand(FORMULA_COMMAND, (_ui, value?: EditCommandOptions) => {
    void editFormula(value ?? {}).catch(reportFailure);
  });
  editor.addCommand(REFERENCE_COMMAND, (_ui, value?: RefCommandOptions) => {
    void insertReference(value ?? {}).catch(reportFailure);
  });
  editor.ui.registry.addButton(FORMULAX_TINYMCE_BUTTON, {
    text: formulaText,
    tooltip: formulaText,
    onAction: () => editor.execCommand(FORMULA_COMMAND),
  });
  editor.ui.registry.addButton(FORMULAX_TINYMCE_REFERENCE_BUTTON, {
    text: referenceText,
    tooltip: referenceText,
    onAction: () => editor.execCommand(REFERENCE_COMMAND),
    onSetup: (button) => {
      button.setEnabled(options.numbering !== false);
      return () => {};
    },
  });

  editor.on('PreInit', () => configureMarkup(editor, tinymce, (id, fallback) => numbering.formatReference(id, fallback), codec));
  editor.on('init', () => {
    const body = editor.getBody();
    releaseStyle = attachWidgetStyling(body);
    numbering.observe(body);
    refresh();
    // The initial undo level must contain the normalized identifiers.
    editor.undoManager.reset();
  });
  editor.on('SetContent Undo Redo change input ExecCommand', refresh);
  editor.on('dblclick', (event) => {
    const node = event.target as Node | null;
    const formula = findFormula(node, editor.getBody());
    if (!formula) return;
    event.preventDefault();
    void editFormula({}, formula).catch(reportFailure);
  });

  // TinyMCE normally moves a selection natively. Its custom same-editor drop
  // path can also route through PastePostProcess; keep identity for that case.
  editor.on('dragstart', () => { draggingFromEditor = true; });
  editor.on('dragend', () => { draggingFromEditor = false; });
  editor.on('drop', (event) => {
    if (!draggingFromEditor || event.ctrlKey || event.altKey || event.dataTransfer?.dropEffect === 'copy') return;
    nativeMovePending = true;
    queueMicrotask(() => editor.getWin().setTimeout(() => { nativeMovePending = false; }, 0));
  });
  editor.on('PastePostProcess', (event) => {
    if (!nativeMovePending) numbering.paste(event.node);
  });
  editor.on('remove', () => {
    dialogs.destroy();
    numbering.destroy();
    releaseStyle?.();
  });
}

export function registerFormulaXTinyMCE(tinymce: TinyMCE, options: HostOptions = {}): void {
  if (registered.has(tinymce)) return;
  tinymce.PluginManager.add(FORMULAX_TINYMCE_PLUGIN, (editor) => openPlugin(editor, tinymce, options));
  registered.add(tinymce);
}
