import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ModelLiveRange, type ViewNode } from 'ckeditor5';
import {
  DEFAULT_BUTTON_NAME,
  DEFAULT_MODEL_NAME,
  FormulaX,
  resolveOptions,
} from '../src/plugin';
import type { FormulaHostModalInput } from '@formulaxjs/formula-editor/host';

const openFormulaHostModalMock = vi.hoisted(() => vi.fn());
const destroyDialogsMock = vi.hoisted(() => vi.fn());

vi.mock('@formulaxjs/formula-editor/host', async (importOriginal) => ({
  ...await importOriginal<Record<string, unknown>>(),
  createFormulaHostDialogs: () => ({
    edit: (input: unknown) => openFormulaHostModalMock(input),
    editNumbered: (input: unknown) => openFormulaHostModalMock(input),
    chooseReference: vi.fn(),
    destroy: destroyDialogsMock,
  }),
}));

function fixedMetrics() {
  return {
    measureText: (text: string, style: { fontSize: number }) => ({
      width: text.length * style.fontSize * 0.5,
      height: style.fontSize,
    }),
  };
}

interface MockModelWriter {
  createElement: ReturnType<typeof vi.fn>;
  insertObject: ReturnType<typeof vi.fn>;
  setAttribute: ReturnType<typeof vi.fn>;
  remove: ReturnType<typeof vi.fn>;
  setSelection: ReturnType<typeof vi.fn>;
}

function createMockEditor(config: Record<string, unknown> = {}) {
  const writer: MockModelWriter = {
    createElement: vi.fn((name: string, attrs: Record<string, unknown>) => ({ name, attrs, is: (kind: string, elementName: string) => elementName === name })),
    insertObject: vi.fn(),
    setAttribute: vi.fn(),
    remove: vi.fn(),
    setSelection: vi.fn(),
  };
  // CKEditor 5 v46 Command: setting isEnabled runs the constructor's
  // 'set:isEnabled' guard, which probes the model selection and canEditAt.
  const selection = {
    getSelectedElement: vi.fn(() => null) as any,
    getFirstPosition: vi.fn(() => ({ root })),
    getRanges: vi.fn(() => [{ root }]),
  };
  const root = {
    rootName: '$root',
    is: (kind: string) => kind === 'rootElement',
    isAttached: () => true,
    getChildren: () => {
      const selected = selection.getSelectedElement();
      return selected ? [selected] : [];
    },
  };
  const pipelines: Record<string, { elementToElement: ReturnType<typeof vi.fn> }> = {};
  const editor = {
    state: 'ready',
    isReadOnly: false,
    config: {
      get: vi.fn((key: string) => (key === 'formulaX' ? config.formulaX : undefined)),
    },
    model: {
      change: vi.fn((fn: (writer: MockModelWriter) => void) => fn(writer)),
      insertObject: writer.insertObject,
      createRangeOn: vi.fn(),
      createSelection: vi.fn(() => selection),
      canEditAt: vi.fn(() => true),
      schema: {
        register: vi.fn(),
        isRegistered: vi.fn(() => false),
      },
      document: { selection, getRoots: () => [root] },
    },
    conversion: {
      for: vi.fn((name: string) => {
        if (!pipelines[name]) {
          pipelines[name] = { elementToElement: vi.fn() };
        }
        return pipelines[name];
      }),
    },
    editing: {
      mapper: { on: vi.fn() },
      view: { focus: vi.fn(), on: vi.fn(), off: vi.fn(), domRoots: new Map() },
    },
    commands: { add: vi.fn() },
    ui: {
      componentFactory: { add: vi.fn() },
      getEditableElement: vi.fn(() => null),
      ariaLiveAnnouncer: { announce: vi.fn() },
    },
    execute: vi.fn(),
    listenTo: vi.fn(),
  };
  return { editor, writer, pipelines };
}

/**
 * CKEditor 5 Command decorates `execute` with an event wrapper that stops
 * dispatch when `isEnabled` is falsy (v46: a 'high' priority guard listener).
 * In a real editor the model 'change' events refresh the command; here the
 * refresh is triggered manually so the decorated execute reaches the override.
 */
function getRegisteredCommand(editor: ReturnType<typeof createMockEditor>['editor']): any {
  const command = (editor.commands.add as ReturnType<typeof vi.fn>).mock.calls[0][1];
  command.refresh();
  return command;
}

beforeEach(() => {
  openFormulaHostModalMock.mockReset();
  destroyDialogsMock.mockReset();
  vi.spyOn(ModelLiveRange, 'fromRange').mockImplementation((range) => ({ root: range.root, detach: vi.fn() }) as unknown as ModelLiveRange);
});

afterEach(() => {
  document.body.innerHTML = '';
  document.head.querySelectorAll('style').forEach((style) => style.remove());
  vi.restoreAllMocks();
});

describe('resolveOptions', () => {
  it('resolves default names and localized toolbar copy', () => {
    expect(resolveOptions()).toMatchObject({
      buttonName: DEFAULT_BUTTON_NAME,
      toolbarText: '公式',
      modal: {},
    });
  });

  it('resolves English toolbar copy from the modal locale', () => {
    expect(resolveOptions({ modal: { locale: 'en' } })).toMatchObject({
      toolbarText: 'Formula',
      tooltip: 'Insert or edit formula',
    });
  });

  it('keeps the editor metrics pass-through (no maxWidth: container controls wrapping)', () => {
    const metrics = fixedMetrics();
    expect(resolveOptions({ editor: { metrics } })).toMatchObject({
      editor: { metrics },
    });
  });
});

describe('FormulaX plugin init', () => {
  it('registers the schema, converters, command, toolbar button and cursor mapper', () => {
    const { editor } = createMockEditor();
    const plugin = new FormulaX(editor as any);
    plugin.init();

    expect(editor.model.schema.register).toHaveBeenCalledWith(
      DEFAULT_MODEL_NAME,
      expect.objectContaining({ allowAttributes: ['latex', 'fxId', 'fxNumbered'], inheritAllFrom: '$inlineObject' }),
    );
    expect(editor.conversion.for).toHaveBeenCalledWith('upcast');
    expect(editor.conversion.for).toHaveBeenCalledWith('dataDowncast');
    expect(editor.conversion.for).toHaveBeenCalledWith('editingDowncast');
    expect(editor.commands.add).toHaveBeenCalledWith(DEFAULT_BUTTON_NAME, expect.anything());
    expect(editor.ui.componentFactory.add).toHaveBeenCalledWith(
      DEFAULT_BUTTON_NAME,
      expect.any(Function),
    );
    expect(editor.editing.mapper.on).toHaveBeenCalledWith(
      'viewToModelPosition',
      expect.any(Function),
    );
  });

  it('aborts with a console error when the model name is already registered', () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const { editor } = createMockEditor();
    editor.model.schema.isRegistered = vi.fn(() => true);
    const plugin = new FormulaX(editor as any);
    plugin.init();

    expect(error).toHaveBeenCalled();
    expect(editor.model.schema.register).not.toHaveBeenCalled();
    expect(editor.commands.add).not.toHaveBeenCalled();
  });

  it('creates a toolbar button bound to the command and executes it on click', () => {
    const { editor } = createMockEditor();
    const plugin = new FormulaX(editor as any);
    plugin.init();

    const factory = (editor.ui.componentFactory.add as ReturnType<typeof vi.fn>).mock.calls[0][1];
    const locale = { t: (value: string) => value };
    const button = factory(locale);

    expect(button.label).toBe('公式');
    expect(button.tooltip).toBe('插入或编辑公式');
    expect(typeof button.icon).toBe('string');

    openFormulaHostModalMock.mockResolvedValue(null);
    button.fire('execute');
    expect(editor.execute).toHaveBeenCalledWith(DEFAULT_BUTTON_NAME);
  });
});

describe('FormulaXCommand', () => {
  it('passes the modal toolbar configuration and announces opening failures', async () => {
    const toolbar = { preset: 'full' };
    const { editor } = createMockEditor({ formulaX: { editor: { toolbar }, modal: { locale: 'en' } } });
    const plugin = new FormulaX(editor as any);
    plugin.init();
    const command = getRegisteredCommand(editor);
    openFormulaHostModalMock.mockRejectedValue(new TypeError('Invalid toolbar'));

    command.execute();
    await Promise.resolve();
    expect(openFormulaHostModalMock).toHaveBeenCalledWith(
      expect.objectContaining({ editor: expect.objectContaining({ toolbar }) }),
    );
    await vi.waitFor(() => expect(editor.ui.ariaLiveAnnouncer.announce).toHaveBeenCalledWith('The formula editor could not be opened.'));
    expect(editor.model.change).not.toHaveBeenCalled();
  });

  it('passes the selected formula latex as the modal baseline', async () => {
    const { editor } = createMockEditor();
    const plugin = new FormulaX(editor as any);
    plugin.init();
    const command = getRegisteredCommand(editor);

    const selected = { is: vi.fn((kind: string, name?: string) => kind === 'element' && (name === undefined || name === DEFAULT_MODEL_NAME)), getAttribute: vi.fn(() => 'x^2'), getChildren: () => [] };
    editor.model.document.selection.getSelectedElement = vi.fn(() => selected);

    openFormulaHostModalMock.mockResolvedValue(null);
    command.execute();

    expect(openFormulaHostModalMock).toHaveBeenCalledWith(
      expect.objectContaining({ initialLatex: 'x^2' }),
    );
    await Promise.resolve();
    expect(editor.model.change).not.toHaveBeenCalled();
  });

  it('applies confirmed latex by inserting a formula model element', async () => {
    const { editor, writer } = createMockEditor();
    const plugin = new FormulaX(editor as any);
    plugin.init();
    const command = getRegisteredCommand(editor);

    openFormulaHostModalMock.mockResolvedValue({ latex: 'a+b', numbered: false });
    command.execute();
    await Promise.resolve();
    await Promise.resolve();

    expect(editor.model.change).toHaveBeenCalled();
    expect(writer.createElement).toHaveBeenCalledWith(DEFAULT_MODEL_NAME, { latex: 'a+b', fxId: expect.stringMatching(/^fx-/u), fxNumbered: false });
    expect(writer.insertObject).toHaveBeenCalled();
    // Focus return is unified through the modal layer's settle/focusTrigger;
    // the command continuation must not move focus itself.
    expect(editor.editing.view.focus).not.toHaveBeenCalled();
  });

  it('updates the selected formula attribute on re-edit', async () => {
    const { editor, writer } = createMockEditor();
    const plugin = new FormulaX(editor as any);
    plugin.init();
    const command = getRegisteredCommand(editor);

    const selected = { is: vi.fn((kind: string, name?: string) => kind === 'element' && (name === undefined || name === DEFAULT_MODEL_NAME)), getAttribute: vi.fn(() => 'x'), getChildren: () => [] };
    editor.model.document.selection.getSelectedElement = vi.fn(() => selected);

    openFormulaHostModalMock.mockResolvedValue({ latex: 'y', numbered: false });
    command.execute();
    await Promise.resolve();
    await Promise.resolve();

    expect(writer.setAttribute).toHaveBeenCalledWith('latex', 'y', selected);
    expect(writer.createElement).not.toHaveBeenCalled();
  });

  it('removes the formula element when confirm clears the latex', async () => {
    const { editor, writer } = createMockEditor();
    const plugin = new FormulaX(editor as any);
    plugin.init();
    const command = getRegisteredCommand(editor);

    const selected = { is: vi.fn((kind: string, name?: string) => kind === 'element' && (name === undefined || name === DEFAULT_MODEL_NAME)), getAttribute: vi.fn(() => 'x'), getChildren: () => [] };
    editor.model.document.selection.getSelectedElement = vi.fn(() => selected);

    openFormulaHostModalMock.mockResolvedValue({ latex: '   ', numbered: false });
    command.execute();
    await Promise.resolve();
    await Promise.resolve();

    expect(writer.remove).toHaveBeenCalledWith(selected);
  });

  it('forwards editor pass-through options to the modal', async () => {
    const metrics = fixedMetrics();
    const { editor } = createMockEditor({
      formulaX: { editor: { metrics }, modal: { locale: 'en' } },
    });
    const plugin = new FormulaX(editor as any);
    plugin.init();
    const command = getRegisteredCommand(editor);

    openFormulaHostModalMock.mockResolvedValue(null);
    command.execute();

    const input: FormulaHostModalInput = openFormulaHostModalMock.mock.calls[0][0];
    expect(input.editor?.metrics).toBe(metrics);
    expect(input.editor && 'maxWidth' in input.editor).toBe(false);
    expect(input.modal?.locale).toBe('en');
  });
});

describe('FormulaX destroy (AC28 owned-close)', () => {
  it('closes the owner-annotated modal when the plugin is destroyed', () => {
    const { editor } = createMockEditor();
    const plugin = new FormulaX(editor as any);
    plugin.init();
    plugin.destroy();
    expect(destroyDialogsMock).toHaveBeenCalledOnce();
  });
});

describe('editingDowncast widget (single-click reopen, S4-C02)', () => {
  it('reopens the edit modal on a single click on the widget display', () => {
    const { editor, pipelines } = createMockEditor();
    const plugin = new FormulaX(editor as any);
    plugin.init();

    const createRawElement = vi.fn((_name: string, _attrs: unknown, render: (dom: HTMLElement) => void) => {
      const node = { raw: true, render };
      return node;
    });
    const view = pipelines.editingDowncast.elementToElement.mock.calls[0][0].view;
    const modelElement = {
      getAttribute: vi.fn((name: string) => (name === 'latex' ? 'a+b' : null)),
    };
    const widgetLabel: unknown[] = [];
    view(modelElement, {
      writer: {
        createContainerElement: vi.fn((name: string, attrs: Record<string, unknown>) => ({
          name,
          attrs,
          is: (kind: string) => kind === 'element' || kind === 'containerElement',
          getAttribute: (key: string) => attrs[key],
          hasAttribute: (key: string) => key in attrs,
          getCustomProperty: (key: string) => (key === 'widgetLabel' ? widgetLabel : undefined),
          getChildren: () => [],
        })),
        createRawElement,
        createText: vi.fn((data: string) => ({ data })),
        createPositionAt: vi.fn(() => ({})),
        insert: vi.fn(),
        setAttribute: vi.fn(),
        removeAttribute: vi.fn(),
        addClass: vi.fn(),
        removeClass: vi.fn(),
        setCustomProperty: vi.fn(),
      },
    });

    const rendered = createRawElement.mock.calls[0][2] as (dom: HTMLElement) => void;
    const domElement = document.createElement('span');
    document.body.appendChild(domElement);
    rendered(domElement);

    expect(domElement.querySelector('.formula-readonly__svg')).toBeTruthy();

    domElement.click();
    expect(editor.execute).toHaveBeenCalledWith(DEFAULT_BUTTON_NAME);
  });
});

describe('formula widget view helpers', () => {
  it('flags formula widget views for cursor positioning', async () => {
    const { isFormulaWidgetView } = await import('../src/plugin');
    expect(isFormulaWidgetView({ is: () => true, getAttribute: (name: string) => name === 'data-fx-type' && 'formula' } as unknown as ViewNode)).toBe(true);
    expect(isFormulaWidgetView({ is: () => true, getAttribute: () => undefined } as unknown as ViewNode)).toBe(false);
    expect(isFormulaWidgetView(null)).toBe(false);
  });
});
