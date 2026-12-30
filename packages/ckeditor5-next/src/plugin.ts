import {
  ButtonView,
  Command,
  Plugin,
  Widget,
  toWidget,
  viewToModelPositionOutsideModelElement,
} from 'ckeditor5';
import { createBrowserMetrics } from '@formulaxjs/formula-editor/browser';
import { renderFormula } from '@formulaxjs/formula-editor/readonly';
import { resolveHostModalMessages, resolveToolbarLabel } from './messages';
import { closeOwnedModal, openFormulaHostModalOwned } from './modal';
import {
  DEFAULT_BUTTON_NAME,
  DEFAULT_MODEL_NAME,
  FORMULA_NEXT_WIDGET_FLAG_ATTRIBUTE,
} from './names';
import type {
  FormulaHostMetrics,
  FormulaNextCKEditor5Options,
  RequiredFormulaNextConfig,
} from './types';

export { DEFAULT_BUTTON_NAME, DEFAULT_MODEL_NAME } from './names';

const DEFAULT_WIDGET_FONT_SIZE = 20;
const DEFAULT_BUTTON_ICON_SVG =
  '<svg viewBox="0 0 20 20" xmlns="http://www.w3.org/2000/svg">' +
  '<path d="M6.5 15.5 4 8h1.6l1.5 5.1L9.2 5h1.9l2.2 8.1L14.8 8h1.6l-2.5 7.5h-1.9L10.2 8l-2 7.5z" ' +
  'fill="currentColor" fill-rule="evenodd"/></svg>';

export function resolveOptions(
  options: FormulaNextCKEditor5Options = {},
): RequiredFormulaNextConfig {
  const locale = options.modal?.locale ?? 'zh_CN';
  return {
    buttonName: options.buttonName ?? DEFAULT_BUTTON_NAME,
    toolbarText: options.toolbarText ?? resolveToolbarLabel(locale),
    tooltip: options.tooltip ?? (locale === 'en' ? 'Insert or edit formula' : '插入或编辑公式'),
    buttonIcon: options.buttonIcon ?? DEFAULT_BUTTON_ICON_SVG,
    widgetFontSize: options.widgetFontSize ?? DEFAULT_WIDGET_FONT_SIZE,
    editor: {
      metrics: options.editor?.metrics,
      toolbar: options.editor?.toolbar,
    },
    modal: options.modal ?? {},
  };
}

export class FormulaNextCommand extends Command {
  private readonly options: RequiredFormulaNextConfig;
  private readonly owner: FormulaNext;

  constructor(editor: unknown, options: RequiredFormulaNextConfig, owner: FormulaNext) {
    super(editor as any);
    this.options = options;
    this.owner = owner;
  }

  override refresh(): void {
    this.isEnabled = true;
  }

  override execute(): void {
    const editor = this.editor as any;
    const selectedFormula = getSelectedFormulaModelElement(editor, DEFAULT_MODEL_NAME);
    const initialLatex = String(selectedFormula?.getAttribute('latex') ?? '');

    void openFormulaHostModalOwned(this.owner, {
      initialLatex,
      editor: this.options.editor,
      modal: this.options.modal,
    }).then((latex) => {
      if (latex === null) {
        return;
      }
      // Defense-in-depth (AC28): never write back into a destroyed host model.
      if (editor.state === 'destroyed') {
        return;
      }
      try {
        applyFormulaLatex(editor, selectedFormula, latex);
      } catch {
        // A destroyed mid-edit host must not surface an uncaught error.
      }
    }, () => {
      if (editor.state !== 'destroyed') {
        editor.ui?.ariaLiveAnnouncer?.announce(resolveHostModalMessages(this.options.modal).openFailed);
      }
    });
  }
}

export class FormulaNext extends Plugin {
  static get pluginName(): string {
    return 'FormulaNext';
  }

  static get requires(): readonly [typeof Widget] {
    return [Widget];
  }

  override destroy(): void {
    // AC28: tear down any still-open modal this plugin owns (cancel semantics),
    // so editor.destroy() leaves no dialog node or listeners on document.body.
    closeOwnedModal(this);
    super.destroy();
  }

  init(): void {
    const editor = this.editor as any;
    const options = resolveOptions(
      editor.config.get('formulaNext') as FormulaNextCKEditor5Options | undefined,
    );

    if (hasRegisteredFormulaModelName(editor, DEFAULT_MODEL_NAME)) {
      console.error(
        `[FormulaNext] CKEditor 5 model name "${DEFAULT_MODEL_NAME}" is already registered. ` +
        'Pass a unique plugin configuration to avoid schema collisions.',
      );
      return;
    }

    defineFormulaSchema(editor);
    defineFormulaConverters(editor, options);
    editor.editing.mapper.on(
      'viewToModelPosition',
      viewToModelPositionOutsideModelElement(editor.model, isFormulaWidgetView),
    );

    const command = new FormulaNextCommand(editor, options, this);
    editor.commands.add(options.buttonName, command);

    editor.ui.componentFactory.add(options.buttonName, (locale: unknown) => {
      const button = new ButtonView(locale as any);
      button.set({
        label: options.toolbarText,
        icon: options.buttonIcon,
        tooltip: options.tooltip,
        withText: false,
      });
      button.bind('isEnabled').to(command, 'isEnabled');
      this.listenTo(button, 'execute', () => editor.execute(options.buttonName));
      return button;
    });
  }
}

export default FormulaNext;

function applyFormulaLatex(editor: any, selectedFormula: any, latex: string): void {
  editor.model.change((writer: any) => {
    const trimmed = latex.trim();

    // 常规再编辑：打开时捕获的公式仍在文档中，原地更新（保留位置）。
    if (selectedFormula && isFormulaAttached(editor, selectedFormula)) {
      if (!trimmed) {
        writer.remove(selectedFormula);
        return;
      }
      writer.setAttribute('latex', latex, selectedFormula);
      return;
    }

    // 全新插入（打开时无选中）或快照语义（S4-F03/AC27）：弹窗打开期间宿主被外部
    // 改写，捕获的 formula 节点已被 detach。确认 = 用弹窗最终值覆盖宿主当前值，
    // 故先移除现有公式再写回编辑后的 latex（空 latex 则只移除）。
    for (const formula of collectFormulaModelElements(editor, DEFAULT_MODEL_NAME)) {
      writer.remove(formula);
    }
    if (!trimmed) {
      return;
    }
    const formula = writer.createElement(DEFAULT_MODEL_NAME, { latex });
    editor.model.insertObject(formula, null, null, { setSelection: 'after' });
  });
}

/**
 * Whether the model element still belongs to the host document (not detached by
 * an external model write). A detached CKEditor model node is its own root; an
 * attached one's root is the document root. Host mocks without a model root
 * (unit tests) are treated as attached so re-edit keeps its original semantics.
 */
function isFormulaAttached(editor: any, element: any): boolean {
  if (!element) {
    return false;
  }
  const root = editor.model?.document?.getRoot?.();
  if (!root) {
    return true;
  }
  try {
    const elementRoot = element.root;
    return elementRoot != null && elementRoot !== element && elementRoot === root;
  } catch {
    return true;
  }
}

/** Collect every formula model element reachable under the document root. */
function collectFormulaModelElements(editor: any, modelName: string): any[] {
  const root = editor.model?.document?.getRoot?.();
  if (!root || typeof root.getChildren !== 'function') {
    return [];
  }
  const result: any[] = [];
  const stack = Array.from(root.getChildren() as Iterable<any>);
  while (stack.length > 0) {
    const node = stack.pop();
    if (!node || typeof node.is !== 'function') {
      continue;
    }
    if (node.is('element', modelName)) {
      result.push(node);
      continue;
    }
    if (typeof node.getChildren === 'function') {
      stack.push(...Array.from(node.getChildren()));
    }
  }
  return result;
}

function hasRegisteredFormulaModelName(editor: any, modelName: string): boolean {
  const schema = editor?.model?.schema;
  if (!schema) {
    return false;
  }
  if (typeof schema.isRegistered === 'function') {
    return Boolean(schema.isRegistered(modelName));
  }
  if (typeof schema.getDefinition === 'function') {
    return Boolean(schema.getDefinition(modelName));
  }
  return false;
}

function defineFormulaSchema(editor: any): void {
  editor.model.schema.register(DEFAULT_MODEL_NAME, {
    allowWhere: '$text',
    isInline: true,
    isObject: true,
    allowAttributes: ['latex'],
  });
}

function defineFormulaConverters(editor: any, options: RequiredFormulaNextConfig): void {
  editor.conversion.for('upcast').elementToElement({
    view: {
      name: 'span',
      attributes: {
        [FORMULA_NEXT_WIDGET_FLAG_ATTRIBUTE]: true,
      },
    },
    model: (viewElement: any, { writer }: any) => writer.createElement(DEFAULT_MODEL_NAME, {
      latex: readFormulaLatexFromView(viewElement),
    }),
  });

  editor.conversion.for('dataDowncast').elementToElement({
    model: { name: DEFAULT_MODEL_NAME, attributes: ['latex'] },
    view: (modelElement: any, { writer }: any) => {
      const latex = String(modelElement.getAttribute('latex') ?? '');
      const element = writer.createContainerElement('span', {
        [FORMULA_NEXT_WIDGET_FLAG_ATTRIBUTE]: 'true',
        'data-latex': latex,
      });
      writer.insert(
        writer.createPositionAt(element, 0),
        writer.createText(latex || '\\square'),
      );
      return element;
    },
  });

  editor.conversion.for('editingDowncast').elementToElement({
    model: { name: DEFAULT_MODEL_NAME, attributes: ['latex'] },
    view: (modelElement: any, { writer }: any) => {
      const latex = String(modelElement.getAttribute('latex') ?? '');
      const widgetElement = writer.createContainerElement('span', {
        [FORMULA_NEXT_WIDGET_FLAG_ATTRIBUTE]: 'true',
        'data-latex': latex,
        contenteditable: 'false',
        role: 'button',
        tabindex: '0',
      });
      const contentElement = writer.createRawElement(
        'span',
        { class: 'fx-next-formula__content', 'aria-hidden': 'false' },
        (domElement: HTMLElement) => {
          renderFormulaIntoElement(domElement, latex, options);
          bindFormulaWidgetDomEvents(domElement, editor, options.buttonName);
        },
      );
      writer.insert(writer.createPositionAt(widgetElement, 0), contentElement);
      return toWidget(widgetElement, writer, { label: 'Formula (formula-next)' });
    },
  });
}

function renderFormulaIntoElement(
  domElement: HTMLElement,
  latex: string,
  options: RequiredFormulaNextConfig,
): void {
  domElement.innerHTML = '';
  const document = domElement.ownerDocument;
  const trimmed = latex.trim();
  if (!trimmed) {
    domElement.textContent = '\\square';
    return;
  }
  // The CKEditor raw element can still be detached during downcast. Measure
  // in its document and remove the probe as soon as the SVG has been drawn.
  const browserMetrics = !options.editor.metrics && document.body
    ? createBrowserMetrics(document.body)
    : undefined;
  try {
    const result = renderFormula(trimmed, {
      document,
      metrics: options.editor.metrics ?? browserMetrics ?? createFallbackMetrics(),
      fontSize: options.widgetFontSize,
    });
    if (result.ok) {
      domElement.appendChild(result.element);
    } else {
      domElement.textContent = trimmed;
    }
  } finally {
    browserMetrics?.destroy();
  }
}

/**
 * Single click on the widget display reopens the edit modal (S4-C02,
 * EDITOR-007: 点 widget 重开弹窗). The dblclick reopen of the old adapter is
 * not part of the new contract.
 */
function bindFormulaWidgetDomEvents(
  domElement: HTMLElement,
  editor: any,
  buttonName: string,
): void {
  domElement.addEventListener('click', (event) => {
    event.preventDefault();
    editor.execute(buttonName);
  });
}

function createFallbackMetrics(): FormulaHostMetrics {
  return {
    measureText: (text, style) => ({
      width: text.length * style.fontSize * 0.5,
      height: style.fontSize,
    }),
  };
}

function getSelectedFormulaModelElement(editor: any, modelName: string): any | null {
  const selectedElement = editor.model.document.selection.getSelectedElement();
  return selectedElement?.is?.('element', modelName) ? selectedElement : null;
}

/** True when the view node is a formula widget (used for cursor positioning). */
export function isFormulaWidgetView(node: any): boolean {
  return Boolean(node?.is?.('element') && node.hasAttribute?.(FORMULA_NEXT_WIDGET_FLAG_ATTRIBUTE));
}

function readFormulaLatexFromView(viewElement: any): string {
  return String(viewElement.getAttribute('data-latex') ?? '');
}
