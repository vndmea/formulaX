import {
  ButtonView, ClipboardPipeline, Command, ModelLiveRange, Plugin, Widget, toWidget,
  viewToModelPositionOutsideModelElement,
  type Editor, type ModelDocumentSelection, type ModelElement, type ModelSelection, type ModelWriter, type ViewElement, type ViewNode,
} from 'ckeditor5';
import type { BrowserFontOptions } from '@formulaxjs/formula-editor/browser';
import {
  createHostDialogs, createHostCodec, decodeRefHtml, encodeHtml,
  encodeRefHtml, ensureHostModalStyles, htmlViewMatchers, refLabel,
  resolveHostModalMessages, resolveToolbarLabel, isValidId,
} from '@formulaxjs/formula-editor/host';
import type { HostRecord, HostMeta } from '@formulaxjs/formula-editor/host';
import type { FormulaDisplay } from '@formulaxjs/formula-editor/numbering/core';
import {
  DEFAULT_BLOCK_MODEL_NAME, DEFAULT_BUTTON_NAME, DEFAULT_MODEL_NAME, DEFAULT_REFERENCE_BUTTON_NAME,
  DEFAULT_REFERENCE_MODEL_NAME,
} from './names';
import { DocumentNumbering, formulaAttributes, formulaDisplay, isFormula, referenceAttributes } from './numbering';
import type { CKEditorOptions, EditCommandOptions, RefCommandOptions, ResolvedCKEditorOptions } from './types';
import { FormulaWidgetRenders } from './widget-renders';

export { DEFAULT_BUTTON_NAME, DEFAULT_MODEL_NAME } from './names';

const DEFAULT_WIDGET_FONT_SIZE = 20;
const DEFAULT_BUTTON_ICON_SVG =
  '<svg viewBox="0 0 20 20" xmlns="http://www.w3.org/2000/svg">' +
  '<path d="M6.5 15.5 4 8h1.6l1.5 5.1L9.2 5h1.9l2.2 8.1L14.8 8h1.6l-2.5 7.5h-1.9L10.2 8l-2 7.5z" ' +
  'fill="currentColor" fill-rule="evenodd"/></svg>';

export function resolveOptions(options: CKEditorOptions = {}): ResolvedCKEditorOptions {
  const locale = options.modal?.locale ?? 'zh_CN';
  return {
    buttonName: options.buttonName ?? DEFAULT_BUTTON_NAME,
    toolbarText: options.toolbarText ?? resolveToolbarLabel(locale),
    tooltip: options.tooltip ?? (locale === 'en' ? 'Insert or edit formula' : '插入或编辑公式'),
    buttonIcon: options.buttonIcon ?? DEFAULT_BUTTON_ICON_SVG,
    widgetFontSize: options.widgetFontSize ?? DEFAULT_WIDGET_FONT_SIZE,
    numbering: options.numbering ?? {},
    ...(options.generateId ? { generateId: options.generateId } : {}),
    ...(options.codec ? { codec: options.codec } : {}),
    wrap: options.wrap ?? {},
    editor: { ...options.editor },
    modal: options.modal ?? {},
  };
}

function canInsert(
  editor: Editor, modelName: string,
  selection: ModelDocumentSelection | ModelSelection = editor.model.document.selection,
): boolean {
  const at = selection.getFirstPosition();
  return Boolean(at && editor.state !== 'destroyed' && !editor.isReadOnly
    && editor.model.canEditAt(selection) && editor.model.schema.findAllowedParent?.(at, modelName) !== null);
}

function selectionBookmark(editor: Editor): { read: () => ModelSelection | null; destroy: () => void } {
  const ranges = Array.from(editor.model.document.selection.getRanges(), (range) => ModelLiveRange.fromRange(range));
  const initial = ranges[0]?.root;
  return {
    read() {
      if (!initial?.is('rootElement') || initial.rootName === '$graveyard' || !initial.isAttached()
        || ranges.some((range) => range.root !== initial)) return null;
      return editor.model.createSelection(ranges);
    },
    destroy() { for (const range of ranges) range.detach(); },
  };
}

function editorDocument(editor: Editor): Document | undefined {
  const root = editor.model.document.selection.getFirstPosition()?.root;
  if (root?.is?.('rootElement')) {
    const document = editor.editing.view.domRoots.get(root.rootName)?.ownerDocument;
    if (document) return document;
  }
  return editor.editing.view.domRoots.values().next().value?.ownerDocument;
}

function restoreEditorFocus(editor: Editor, document: Document | undefined): void {
  if (editor.state !== 'destroyed' && document && document.activeElement === document.body
    && Array.from(editor.editing.view.domRoots.values()).some((root) => root.isConnected)) {
    editor.editing.view.focus();
  }
}

function announceOpenFailure(editor: Editor, options: ResolvedCKEditorOptions): void {
  if (editor.state !== 'destroyed') {
    editor.ui?.ariaLiveAnnouncer?.announce(resolveHostModalMessages(options.modal).openFailed);
  }
}

function selectedFormula(editor: Editor): ModelElement | null {
  const element = editor.model.document.selection.getSelectedElement();
  return isFormula(element) ? element : null;
}

export class FormulaXCommand extends Command {
  constructor(editor: Editor, private readonly options: ResolvedCKEditorOptions, private readonly owner: FormulaX) {
    super(editor);
  }

  override refresh(): void {
    this.isEnabled = true;
  }

  override execute(input: EditCommandOptions = {}): void {
    const editor = this.editor;
    const existing = selectedFormula(editor);
    const options = this.options;
    const numbering = this.owner.documentNumbering;
    const defaultDisplay = options.numbering ? options.numbering.defaultDisplay : undefined;
    const display = existing ? formulaDisplay(existing) : input.display ?? defaultDisplay ?? 'inline';
    const modelName = display === 'block' ? DEFAULT_BLOCK_MODEL_NAME : DEFAULT_MODEL_NAME;
    if (editor.state === 'destroyed' || editor.isReadOnly || !editor.model.canEditAt(editor.model.document.selection)
      || (!existing && !canInsert(editor, modelName))) return;
    const document = editorDocument(editor);
    const bookmark = existing ? null : selectionBookmark(editor);
    const initialLatex = String(existing?.getAttribute('latex') ?? '');
    const initialNumbered = existing?.getAttribute('fxNumbered');
    const modal = {
      document, initialLatex, editor: { ...options.editor }, modal: options.modal, allowEmpty: Boolean(existing),
    };
    const confirmed = (latex: string, numbered?: boolean): void => {
      if (editor.state === 'destroyed' || editor.isReadOnly) return;
      if (existing && (!numbering.isAttached(existing) || !editor.model.canEditAt(editor.model.createRangeOn(existing)))) return;
      const selection = bookmark?.read();
      if (!existing && (!latex.trim() || !selection || !canInsert(editor, modelName, selection))) return;
      editor.model.change((writer) => {
        if (existing) {
          if (!latex.trim()) writer.remove(existing);
          else {
            if (latex !== initialLatex) writer.setAttribute('latex', latex, existing);
            if (numbered !== undefined) writer.setAttribute('fxNumbered', numbered, existing);
          }
          return;
        }
        if (!selection) return;
        const id = numbering.createId(display);
        const currentSelection = bookmark?.read();
        if (!currentSelection || !canInsert(editor, modelName, currentSelection)) return;
        writer.setSelection(currentSelection);
        const attributes: Record<string, string | boolean> = { latex, fxId: id };
        if (numbered !== undefined) attributes.fxNumbered = numbered;
        editor.model.insertObject(writer.createElement(modelName, attributes), null, null, { setSelection: 'after' });
        numbering.rememberId(id);
      });
    };
    const dialogs = this.owner.dialogs;
    const request = options.numbering === false
      ? dialogs.edit(modal).then((latex) => { if (latex !== null) confirmed(latex); })
      : dialogs.editNumbered({
        ...modal, display, initialNumbered: typeof initialNumbered === 'boolean' ? initialNumbered : undefined,
        previewNumbering: numbering.preview(existing, display, () => bookmark?.read()?.getFirstPosition() ?? null),
      }).then((result) => { if (result) confirmed(result.latex, result.numbered); });
    void request.catch(() => announceOpenFailure(editor, options)).finally(() => {
      bookmark?.destroy();
      restoreEditorFocus(editor, document);
    });
  }
}

class ReferenceCommand extends Command {
  constructor(editor: Editor, private readonly owner: FormulaX, private readonly options: ResolvedCKEditorOptions) {
    super(editor);
  }

  override refresh(): void {
    this.isEnabled = canInsert(this.editor, DEFAULT_REFERENCE_MODEL_NAME);
  }

  override execute({ targetId }: RefCommandOptions = {}): void {
    const editor = this.editor;
    const numbering = this.owner.documentNumbering;
    const insert = (id: string, selection?: ModelSelection): void => {
      if (!canInsert(editor, DEFAULT_REFERENCE_MODEL_NAME, selection)) return;
      const formula = numbering.target(id);
      if (!formula || !numbering.isAttached(formula)) return;
      editor.model.change((writer) => {
        if (selection) writer.setSelection(selection);
        const persisted = formula.getAttribute('fxId');
        const actualId = isValidId(persisted) ? persisted : numbering.createId(formulaDisplay(formula));
        if (actualId !== persisted) {
          writer.setAttribute('fxId', actualId, formula);
          numbering.rememberId(actualId);
        }
        const reference = writer.createElement(DEFAULT_REFERENCE_MODEL_NAME, {
          fxTarget: actualId, fxFallback: numbering.formatRef(id, '[??]'),
        });
        editor.model.insertObject(reference, null, null, { setSelection: 'after' });
      });
    };

    if (targetId !== undefined) {
      insert(targetId);
      return;
    }
    const document = editorDocument(editor);
    if (!document || !canInsert(editor, DEFAULT_REFERENCE_MODEL_NAME)) return;
    const bookmark = selectionBookmark(editor);
    void this.owner.dialogs.chooseReference({
      document,
      options: this.options,
      choices: () => numbering.coordinator.getSnapshot().entries.flatMap((entry) => {
        const formula = numbering.target(entry.id);
        return entry.primary && formula
          ? [{ id: entry.id, label: entry.primary.text, latex: String(formula.getAttribute('latex') ?? '') }]
          : [];
      }),
      subscribe: (refresh) => numbering.coordinator.subscribe(refresh),
      canChoose: (id) => {
        const selection = bookmark.read();
        return Boolean(selection && canInsert(editor, DEFAULT_REFERENCE_MODEL_NAME, selection) && numbering.target(id));
      },
    }).then((id) => {
      const selection = bookmark.read();
      if (id && selection) insert(id, selection);
    }).catch(() => announceOpenFailure(editor, this.options)).finally(() => {
      bookmark.destroy();
      restoreEditorFocus(editor, document);
    });
  }
}

export class FormulaX extends Plugin {
  private options?: ResolvedCKEditorOptions;
  private readonly widgetRenders = new FormulaWidgetRenders();
  readonly dialogs = createHostDialogs();
  documentNumbering!: DocumentNumbering;

  static get pluginName(): string {
    return 'FormulaX';
  }

  static get requires(): readonly [typeof Widget] {
    return [Widget];
  }

  setFontOptions(font?: BrowserFontOptions): void {
    if (!this.options || this.options.editor.font === font) return;
    this.options.editor = { ...this.options.editor, font };
    this.widgetRenders.refresh(font !== undefined);
  }

  override destroy(): void {
    this.options = undefined;
    this.dialogs.destroy();
    this.widgetRenders.destroy();
    this.documentNumbering?.destroy();
    super.destroy();
  }

  init(): void {
    const editor = this.editor as any;
    const options = resolveOptions(editor.config.get('formulaX') as CKEditorOptions | undefined);
    if ([DEFAULT_MODEL_NAME, DEFAULT_BLOCK_MODEL_NAME, DEFAULT_REFERENCE_MODEL_NAME].some((name) => editor.model.schema.isRegistered(name))) {
      console.error('[FormulaX] A formula or reference model name is already registered.');
      return;
    }

    const dataAttributes = options.codec ? [...formulaAttributes, 'fxMeta'] : [...formulaAttributes];
    editor.model.schema.register(DEFAULT_MODEL_NAME, { inheritAllFrom: '$inlineObject', allowAttributes: dataAttributes });
    editor.model.schema.register(DEFAULT_BLOCK_MODEL_NAME, { inheritAllFrom: '$blockObject', allowAttributes: dataAttributes });
    editor.model.schema.register(DEFAULT_REFERENCE_MODEL_NAME, { inheritAllFrom: '$inlineObject', allowAttributes: [...referenceAttributes] });
    this.options = options;
    const numbering = this.documentNumbering = new DocumentNumbering(this.editor, options.numbering, options.generateId);
    defineFormulaConverters(editor, options, this.widgetRenders, numbering, dataAttributes);
    defineReferenceConverters(editor, numbering);
    this.listenTo(editor.model.document, 'change:data', () => numbering.sync(), { priority: 'highest' });
    this.listenTo(editor.editing.view, 'render', () => {
      const roots: HTMLElement[] = Array.from(editor.editing.view.domRoots.values());
      this.widgetRenders.removeDetached(roots);
      numbering.removeDetached(roots);
      numbering.sync();
    }, { priority: 'lowest' });
    if (editor.plugins?.has(ClipboardPipeline)) {
      this.listenTo(editor.plugins.get(ClipboardPipeline), 'contentInsertion', (_event, data) => {
        if (data.method === 'drop' && data.sourceEditorId === editor.id) return;
        editor.model.change((writer: ModelWriter) => numbering.preparePaste(data.content, writer));
      }, { priority: 'high' });
    }
    editor.editing.mapper.on('viewToModelPosition',
      viewToModelPositionOutsideModelElement(editor.model, isFormulaWidgetView));

    const command = new FormulaXCommand(editor, options, this);
    editor.commands.add(options.buttonName, command);
    editor.ui.componentFactory.add(options.buttonName, (locale: unknown) => {
      const button = new ButtonView(locale as any);
      button.set({ label: options.toolbarText, icon: options.buttonIcon, tooltip: options.tooltip, withText: false });
      button.bind('isEnabled').to(command, 'isEnabled');
      this.listenTo(button, 'execute', () => editor.execute(options.buttonName));
      return button;
    });
    if (options.numbering !== false) {
      const name = options.numbering.referenceButtonName ?? DEFAULT_REFERENCE_BUTTON_NAME;
      const reference = new ReferenceCommand(editor, this, options);
      editor.commands.add(name, reference);
      editor.ui.componentFactory.add(name, (locale: unknown) => {
        const button = new ButtonView(locale as any);
        const label = refLabel(options);
        button.set({ label, tooltip: label, withText: true });
        button.bind('isEnabled').to(reference, 'isEnabled');
        this.listenTo(button, 'execute', () => editor.execute(name));
        return button;
      });
    }
  }
}

export default FormulaX;

function formulaRecord(node: ModelElement, display: FormulaDisplay): HostRecord {
  const latex = String(node.getAttribute('latex') ?? '');
  const id = node.getAttribute('fxId');
  const numbered = node.getAttribute('fxNumbered');
  const meta = node.getAttribute('fxMeta') as HostMeta | undefined;
  return {
    display, latex,
    ...(isValidId(id) ? { id } : {}),
    ...(typeof numbered === 'boolean' ? { numbered } : {}),
    ...(meta ? { meta } : {}),
  };
}

function defineFormulaConverters(
  editor: any, options: ResolvedCKEditorOptions, widgets: FormulaWidgetRenders, numbering: DocumentNumbering,
  dataAttributes: string[],
): void {
  const codec = createHostCodec(options.codec);
  for (const display of ['inline', 'block'] as const) {
    const name = display === 'block' ? 'div' : 'span';
    const model = display === 'block' ? DEFAULT_BLOCK_MODEL_NAME : DEFAULT_MODEL_NAME;
    for (const match of htmlViewMatchers(display)) {
      editor.conversion.for('upcast').elementToElement({
        view: match,
        model: (view: ViewElement, { writer }: { writer: ModelWriter }) => {
          const value = codec.decodeHtml(view.name, { get: (attribute) => view.getAttribute(attribute) });
          if (value?.display !== display) return null;
          const attributes: Record<string, unknown> = { latex: value.latex };
          if (value.id !== undefined) attributes.fxId = value.id;
          if (value.numbered !== undefined) attributes.fxNumbered = value.numbered;
          if (value.meta) attributes.fxMeta = value.meta;
          return writer.createElement(model, attributes);
        },
        converterPriority: 'high',
      });
    }

    editor.conversion.for('dataDowncast').elementToElement({
      model: { name: model, attributes: dataAttributes },
      view: (node: ModelElement, { writer }: any) => {
        const { tag, attributes, text } = codec.encodeHtml(formulaRecord(node, display));
        const element = writer.createContainerElement(tag, attributes);
        writer.insert(writer.createPositionAt(element, 0), writer.createText(text));
        return element;
      },
    });

    editor.conversion.for('editingDowncast').elementToElement({
      model: { name: model, attributes: [...formulaAttributes] },
      view: (node: ModelElement, { writer }: any) => {
        const formula = formulaRecord(node, display);
        const { tag, attributes } = encodeHtml(formula);
        const element = writer.createContainerElement(tag, {
          ...attributes, contenteditable: 'false', role: 'button', tabindex: '0',
        });
        const render = (host: HTMLElement) => {
          ensureHostModalStyles(host.ownerDocument);
          numbering.registerFormula(node, host);
          widgets.mount(host, formula.latex, options, () => {
            const selection = editor.model.document.selection;
            if (selection.getSelectedElement() !== node && node.root !== node && node.root?.rootName !== '$graveyard'
              && editor.model.document.getRoots) editor.model.change((modelWriter: ModelWriter) => modelWriter.setSelection(node, 'on'));
            editor.execute(options.buttonName);
          }, display, numbering, node);
        };
        const content = writer.createRawElement(name, { class: 'fx-formula__content', 'aria-hidden': 'false' }, render);
        writer.insert(writer.createPositionAt(element, 0), content);
        return toWidget(element, writer, { label: 'Formula' });
      },
    });
  }
}

function readViewText(view: ViewNode): string {
  if (view.is('$text')) return view.data;
  return view.is('element') ? Array.from(view.getChildren(), readViewText).join('') : '';
}

function defineReferenceConverters(editor: any, numbering: DocumentNumbering): void {
  editor.conversion.for('upcast').elementToElement({
    view: { name: 'span', attributes: { 'data-fx-type': 'ref', 'data-fx-target': true } },
    model: (view: ViewElement, { writer }: { writer: ModelWriter }) => {
      const reference = decodeRefHtml(view.name, { get: (name) => view.getAttribute(name) }, readViewText(view));
      return reference ? writer.createElement(DEFAULT_REFERENCE_MODEL_NAME, {
        fxTarget: reference.target, fxFallback: reference.label,
      }) : null;
    },
  });

  editor.conversion.for('dataDowncast').elementToElement({
    model: { name: DEFAULT_REFERENCE_MODEL_NAME, attributes: [...referenceAttributes] },
    view: (node: ModelElement, { writer }: any) => {
      const target = String(node.getAttribute('fxTarget') ?? '');
      const fallback = String(node.getAttribute('fxFallback') ?? '[??]');
      const view = encodeRefHtml(target, numbering.formatRef(target, fallback));
      const element = writer.createContainerElement(view.tag, view.attributes);
      writer.insert(writer.createPositionAt(element, 0), writer.createText(view.text));
      return element;
    },
  });

  editor.conversion.for('editingDowncast').elementToElement({
    model: { name: DEFAULT_REFERENCE_MODEL_NAME, attributes: [...referenceAttributes] },
    view: (node: ModelElement, { writer }: any) => {
      const target = String(node.getAttribute('fxTarget') ?? '');
      const fallback = String(node.getAttribute('fxFallback') ?? '[??]');
      const view = encodeRefHtml(target, fallback);
      const widget = writer.createContainerElement(view.tag, view.attributes);
      const content = writer.createRawElement('span', { class: 'fx-reference__content' },
        (host: HTMLSpanElement) => numbering.registerReference(host, target, fallback));
      writer.insert(writer.createPositionAt(widget, 0), content);
      return toWidget(widget, writer, { label: 'Formula reference' });
    },
  });
}

export function isFormulaWidgetView(node: ViewNode | null): boolean {
  if (!node?.is?.('element')) return false;
  const type = node.getAttribute?.('data-fx-type');
  return type === 'formula' || type === 'ref';
}
