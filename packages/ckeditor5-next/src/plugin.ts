
import {
  ButtonView, ClipboardPipeline, Command, Plugin, Widget, toWidget, viewToModelPositionOutsideModelElement,
  type Editor, type ModelElement,
} from 'ckeditor5';
import type { BrowserFontOptions } from '@formulaxjs/formula-editor/browser';
import type { FormulaDisplay } from '@formulaxjs/formula-editor/numbering/core';
import { FormulaWidgetRenders } from './widget-renders';
import { resolveHostModalMessages, resolveToolbarLabel } from './messages';
import { closeOwnedModal, openFormulaHostModalOwned, openFormulaHostNumberedModalOwned } from './modal';
import {
  DEFAULT_BLOCK_MODEL_NAME, DEFAULT_BUTTON_NAME, DEFAULT_MODEL_NAME, DEFAULT_REFERENCE_BUTTON_NAME,
  DEFAULT_REFERENCE_MODEL_NAME, FORMULA_DISPLAY_ATTRIBUTE, FORMULA_ID_ATTRIBUTE, FORMULA_NUMBERED_ATTRIBUTE,
  FORMULA_NEXT_WIDGET_FLAG_ATTRIBUTE, FORMULA_REFERENCE_TARGET_ATTRIBUTE, FORMULA_REFERENCE_TYPE_ATTRIBUTE,
} from './names';
import { DocumentNumbering, formulaAttributes, formulaDisplay, isFormula, referenceAttributes } from './numbering';
import { referenceLabel, selectFormulaReference } from './reference-picker';
import { ensureHostModalStyles } from './styles';
import type { FormulaNextCKEditor5Options, FormulaNextExecuteOptions, FormulaNextReferenceExecuteOptions, RequiredFormulaNextConfig } from './types';

export { DEFAULT_BUTTON_NAME, DEFAULT_MODEL_NAME } from './names';

const DEFAULT_WIDGET_FONT_SIZE = 20;
const DEFAULT_BUTTON_ICON_SVG =
  '<svg viewBox="0 0 20 20" xmlns="http://www.w3.org/2000/svg">' +
  '<path d="M6.5 15.5 4 8h1.6l1.5 5.1L9.2 5h1.9l2.2 8.1L14.8 8h1.6l-2.5 7.5h-1.9L10.2 8l-2 7.5z" ' +
  'fill="currentColor" fill-rule="evenodd"/></svg>';

export function resolveOptions(options: FormulaNextCKEditor5Options = {}): RequiredFormulaNextConfig {
  const locale = options.modal?.locale ?? 'zh_CN';
  return {
    buttonName: options.buttonName ?? DEFAULT_BUTTON_NAME,
    toolbarText: options.toolbarText ?? resolveToolbarLabel(locale),
    tooltip: options.tooltip ?? (locale === 'en' ? 'Insert or edit formula' : '插入或编辑公式'),
    buttonIcon: options.buttonIcon ?? DEFAULT_BUTTON_ICON_SVG,
    widgetFontSize: options.widgetFontSize ?? DEFAULT_WIDGET_FONT_SIZE,
    numbering: options.numbering ?? {},
    wrap: options.wrap ?? {},
    editor: { ...options.editor },
    modal: options.modal ?? {},
  };
}

function canInsert(editor: Editor, modelName: string): boolean {
  const selection = editor.model.document.selection;
  const at = selection.getFirstPosition();
  if (!at) return false;
  return editor.model.canEditAt(selection) && (editor.model.schema.findAllowedParent?.(at, modelName) !== null);
}

function selectedFormula(editor: Editor): ModelElement | null {
  const element = editor.model.document.selection.getSelectedElement();
  return isFormula(element) ? element : null;
}

export class FormulaNextCommand extends Command {
  constructor(editor: unknown, private readonly options: RequiredFormulaNextConfig, private readonly owner: FormulaNext) {
    super(editor as Editor);
  }

  override refresh(): void {
    this.isEnabled = true;
  }

  override execute(input: FormulaNextExecuteOptions = {}): void {
    const editor = this.editor;
    const existing = selectedFormula(editor);
    const options = this.options;
    const numbering = this.owner.documentNumbering;
    const defaultDisplay = options.numbering ? options.numbering.defaultDisplay : undefined;
    const display = existing ? formulaDisplay(existing) : input.display ?? defaultDisplay ?? 'inline';
    const modelName = display === 'block' ? DEFAULT_BLOCK_MODEL_NAME : DEFAULT_MODEL_NAME;
    if (!existing && !canInsert(editor, modelName)) return;
    const initialLatex = String(existing?.getAttribute('latex') ?? '');
    const initialNumbered = existing?.getAttribute('fxNumbered');
    const modal = { initialLatex, editor: { ...options.editor }, modal: options.modal };

    const confirmed = (latex: string, numbered?: boolean): void => {
      if (editor.state === 'destroyed') return;
      editor.model.change((writer) => {
        const attached = existing && (typeof editor.model.document.getRoots === 'function' ? numbering.isAttached(existing) : true);
        if (existing && attached) {
          if (!latex.trim()) writer.remove(existing);
          else {
            if (latex !== initialLatex) writer.setAttribute('latex', latex, existing);
            if (numbered !== undefined) writer.setAttribute('fxNumbered', numbered, existing);
          }
          return;
        }
        if (existing) return;
        if (!latex.trim() || !canInsert(editor, modelName)) return;
        const attributes: Record<string, string | boolean> = { latex, fxId: numbering.createId() };
        if (numbered !== undefined) attributes.fxNumbered = numbered;
        editor.model.insertObject(writer.createElement(modelName, attributes), null, null, { setSelection: 'after' });
      });
    };
    const onFailure = (): void => {
      if (editor.state !== 'destroyed') {
        (editor as any).ui?.ariaLiveAnnouncer?.announce(resolveHostModalMessages(options.modal).openFailed);
      }
    };
    if (options.numbering === false) {
      void openFormulaHostModalOwned(this.owner, modal).then((latex) => { if (latex !== null) confirmed(latex); }).catch(onFailure);
    } else {
      void openFormulaHostNumberedModalOwned(this.owner, {
        ...modal, display, initialNumbered: typeof initialNumbered === 'boolean' ? initialNumbered : undefined,
      }, numbering.preview(existing, display, initialLatex)).then((result) => {
        if (result) confirmed(result.latex, result.numbered);
      }).catch(onFailure);
    }
  }
}

class ReferenceCommand extends Command {
  constructor(editor: Editor, private readonly owner: FormulaNext, private readonly options: RequiredFormulaNextConfig) {
    super(editor);
  }

  override refresh(): void {
    this.isEnabled = canInsert(this.editor, DEFAULT_REFERENCE_MODEL_NAME);
  }

  override execute({ targetId }: FormulaNextReferenceExecuteOptions = {}): void {
    const editor = this.editor;
    const numbering = this.owner.documentNumbering;
    const allowed = () => editor.state !== 'destroyed' && canInsert(editor, DEFAULT_REFERENCE_MODEL_NAME);
    const insert = (id: string): void => {
      if (!allowed()) return;
      const formula = numbering.target(id);
      if (!formula || !numbering.isAttached(formula)) return;
      editor.model.change((writer) => {
        const persisted = formula.getAttribute('fxId');
        const actualId = typeof persisted === 'string' ? persisted : numbering.createId();
        if (!persisted) writer.setAttribute('fxId', actualId, formula);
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
    const document = editor.editing.view.domRoots.values().next().value?.ownerDocument;
    if (document && allowed()) {
      void selectFormulaReference(this.owner, document, numbering, this.options, allowed)
        .then((id) => { if (id) insert(id); })
        .catch(() => {
          if (editor.state !== 'destroyed') {
            (editor as any).ui?.ariaLiveAnnouncer?.announce(resolveHostModalMessages(this.options.modal).openFailed);
          }
        });
    }
  }
}

export class FormulaNext extends Plugin {
  private options?: RequiredFormulaNextConfig;
  private readonly widgetRenders = new FormulaWidgetRenders();
  documentNumbering!: DocumentNumbering;

  static get pluginName(): string {
    return 'FormulaNext';
  }

  static get requires(): readonly [typeof Widget] {
    return [Widget];
  }

  setFontOptions(font?: BrowserFontOptions): void {
    if (!this.options || this.options.editor.font === font) return;
    this.options.editor.font = font;
    this.widgetRenders.refresh(font !== undefined);
  }

  override destroy(): void {
    this.options = undefined;
    closeOwnedModal(this);
    this.widgetRenders.destroy();
    this.documentNumbering?.destroy();
    super.destroy();
  }

  init(): void {
    const editor = this.editor as any;
    const options = resolveOptions(editor.config.get('formulaNext') as FormulaNextCKEditor5Options | undefined);
    if ([DEFAULT_MODEL_NAME, DEFAULT_BLOCK_MODEL_NAME, DEFAULT_REFERENCE_MODEL_NAME].some((name) => editor.model.schema.isRegistered(name))) {
      console.error('[FormulaNext] A formula or reference model name is already registered.');
      return;
    }

    editor.model.schema.register(DEFAULT_MODEL_NAME, { inheritAllFrom: '$inlineObject', allowAttributes: [...formulaAttributes] });
    editor.model.schema.register(DEFAULT_BLOCK_MODEL_NAME, { inheritAllFrom: '$blockObject', allowAttributes: [...formulaAttributes] });
    editor.model.schema.register(DEFAULT_REFERENCE_MODEL_NAME, { inheritAllFrom: '$inlineObject', allowAttributes: [...referenceAttributes] });
    this.options = options;
    const numbering = this.documentNumbering = new DocumentNumbering(this.editor, options.numbering);
    defineFormulaConverters(editor, options, this.widgetRenders, numbering);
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
        editor.model.change((writer: any) => numbering.preparePaste(data.content, writer));
      }, { priority: 'high' });
    }
    editor.editing.mapper.on('viewToModelPosition',
      viewToModelPositionOutsideModelElement(editor.model, isFormulaWidgetView));

    const command = new FormulaNextCommand(editor, options, this);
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
        const label = referenceLabel(options);
        button.set({ label, tooltip: label, withText: true });
        button.bind('isEnabled').to(reference, 'isEnabled');
        this.listenTo(button, 'execute', () => editor.execute(name));
        return button;
      });
    }
  }
}

export default FormulaNext;

function formulaViewAttributes(node: ModelElement, display: FormulaDisplay): Record<string, string> {
  const attributes: Record<string, string> = {
    [FORMULA_NEXT_WIDGET_FLAG_ATTRIBUTE]: 'true',
    'data-latex': String(node.getAttribute('latex') ?? ''),
  };
  if (display === 'block') attributes[FORMULA_DISPLAY_ATTRIBUTE] = display;
  const id = node.getAttribute('fxId');
  const numbered = node.getAttribute('fxNumbered');
  if (typeof id === 'string') attributes[FORMULA_ID_ATTRIBUTE] = id;
  if (typeof numbered === 'boolean') attributes[FORMULA_NUMBERED_ATTRIBUTE] = String(numbered);
  return attributes;
}

function defineFormulaConverters(
  editor: any, options: RequiredFormulaNextConfig, widgets: FormulaWidgetRenders, numbering: DocumentNumbering,
): void {
  for (const display of ['inline', 'block'] as const) {
    const name = display === 'block' ? 'div' : 'span';
    const model = display === 'block' ? DEFAULT_BLOCK_MODEL_NAME : DEFAULT_MODEL_NAME;
    const attributes: Record<string, string | true> = { [FORMULA_NEXT_WIDGET_FLAG_ATTRIBUTE]: true };
    if (display === 'block') attributes[FORMULA_DISPLAY_ATTRIBUTE] = 'block';
    editor.conversion.for('upcast').elementToElement({
      view: { name, attributes },
      model: (view: any, { writer }: any) => {
        const values: Record<string, string | boolean> = { latex: String(view.getAttribute('data-latex') ?? '') };
        const id = view.getAttribute(FORMULA_ID_ATTRIBUTE);
        const numbered = view.getAttribute(FORMULA_NUMBERED_ATTRIBUTE);
        if (typeof id === 'string' && /^[A-Za-z][A-Za-z0-9_-]{0,127}$/u.test(id)) values.fxId = id;
        if (numbered === 'true' || numbered === 'false') values.fxNumbered = numbered === 'true';
        return writer.createElement(model, values);
      },
    });

    editor.conversion.for('dataDowncast').elementToElement({
      model: { name: model, attributes: [...formulaAttributes] },
      view: (node: ModelElement, { writer }: any) => {
        const values = formulaViewAttributes(node, display);
        const element = writer.createContainerElement(name, values);
        writer.insert(writer.createPositionAt(element, 0), writer.createText(values['data-latex'] || '\\square'));
        return element;
      },
    });

    editor.conversion.for('editingDowncast').elementToElement({
      model: { name: model, attributes: [...formulaAttributes] },
      view: (node: ModelElement, { writer }: any) => {
        const values = formulaViewAttributes(node, display);
        const element = writer.createContainerElement(name, {
          ...values, contenteditable: 'false', role: 'button', tabindex: '0',
        });
        const render = (host: HTMLElement) => {
          ensureHostModalStyles(host.ownerDocument);
          numbering.registerFormula(node, host);
          widgets.mount(host, values['data-latex'], options, () => {
            const selection = editor.model.document.selection;
            if (selection.getSelectedElement() !== node && node.root !== node && node.root?.rootName !== '$graveyard'
              && editor.model.document.getRoots) editor.model.change((modelWriter: any) => modelWriter.setSelection(node, 'on'));
            editor.execute(options.buttonName);
          }, display, numbering, node);
        };
        const content = writer.createRawElement(name, { class: 'fx-next-formula__content', 'aria-hidden': 'false' }, render);
        writer.insert(writer.createPositionAt(element, 0), content);
        return toWidget(element, writer, { label: 'Formula (formula-next)' });
      },
    });
  }
}

function readViewText(view: any): string {
  if (view.is('$text')) return view.data;
  return Array.from(view.getChildren(), readViewText).join('');
}

function defineReferenceConverters(editor: any, numbering: DocumentNumbering): void {
  editor.conversion.for('upcast').elementToElement({
    view: { name: 'span', attributes: { [FORMULA_REFERENCE_TYPE_ATTRIBUTE]: 'ref', [FORMULA_REFERENCE_TARGET_ATTRIBUTE]: true } },
    model: (view: any, { writer }: any) => writer.createElement(DEFAULT_REFERENCE_MODEL_NAME, {
      fxTarget: String(view.getAttribute(FORMULA_REFERENCE_TARGET_ATTRIBUTE) ?? ''), fxFallback: readViewText(view),
    }),
  });

  editor.conversion.for('dataDowncast').elementToElement({
    model: { name: DEFAULT_REFERENCE_MODEL_NAME, attributes: [...referenceAttributes] },
    view: (node: ModelElement, { writer }: any) => {
      const target = String(node.getAttribute('fxTarget') ?? '');
      const fallback = String(node.getAttribute('fxFallback') ?? '[??]');
      const element = writer.createContainerElement('span', {
        [FORMULA_REFERENCE_TYPE_ATTRIBUTE]: 'ref', [FORMULA_REFERENCE_TARGET_ATTRIBUTE]: target,
      });
      writer.insert(writer.createPositionAt(element, 0), writer.createText(numbering.formatRef(target, fallback)));
      return element;
    },
  });

  editor.conversion.for('editingDowncast').elementToElement({
    model: { name: DEFAULT_REFERENCE_MODEL_NAME, attributes: [...referenceAttributes] },
    view: (node: ModelElement, { writer }: any) => {
      const target = String(node.getAttribute('fxTarget') ?? '');
      const fallback = String(node.getAttribute('fxFallback') ?? '[??]');
      const widget = writer.createContainerElement('span', {
        [FORMULA_REFERENCE_TYPE_ATTRIBUTE]: 'ref', [FORMULA_REFERENCE_TARGET_ATTRIBUTE]: target,
      });
      const content = writer.createRawElement('span', { class: 'fx-next-reference__content' },
        (host: HTMLSpanElement) => numbering.registerReference(host, target, fallback));
      writer.insert(writer.createPositionAt(widget, 0), content);
      return toWidget(widget, writer, { label: 'Formula reference' });
    },
  });
}

export function isFormulaWidgetView(node: any): boolean {
  return Boolean(node?.is?.('element') && (node.hasAttribute?.(FORMULA_NEXT_WIDGET_FLAG_ATTRIBUTE)
    || node.getAttribute?.(FORMULA_REFERENCE_TYPE_ATTRIBUTE) === 'ref'));
}
