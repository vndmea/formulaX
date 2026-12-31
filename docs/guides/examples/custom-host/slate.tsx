import { createRoot } from 'react-dom/client';
import { createEditor, Editor, Element, Node, Transforms, type BaseEditor, type Descendant } from 'slate';
import { Editable, ReactEditor, Slate, withReact, type RenderElementProps } from 'slate-react';
import type { HostEnvelope } from '@formulaxjs/formula-editor/host';
import { FormulaView } from './formula-view';
import { codec, readFormula, type Adapter, type Formula, type Session } from './shared';

type Text = { text: string };
type FormulaElement = { type: 'formula'; value: HostEnvelope; children: [Text] };
type Paragraph = { type: 'paragraph'; children: Array<Text | FormulaElement> };

declare module 'slate' {
  interface CustomTypes {
    Editor: BaseEditor & ReactEditor;
    Element: Paragraph | FormulaElement;
    Text: Text;
  }
}

function isFormula(node: Node): node is FormulaElement {
  return Element.isElement(node) && node.type === 'formula';
}

function readDocument(value: unknown): Descendant[] {
  if (!Array.isArray(value) || value.length === 0) throw new TypeError('Expected Slate document');
  function readChild(child: unknown): Text | FormulaElement {
    if (typeof child !== 'object' || child === null) throw new TypeError('Expected Slate child');
    if ('type' in child && child.type === 'formula' && 'value' in child) {
      return { type: 'formula', value: codec.serialize(readFormula(child.value)), children: [{ text: '' }] };
    }
    if ('text' in child && typeof child.text === 'string') return { text: child.text };
    throw new TypeError('Expected formula or text');
  }
  return value.map((node: unknown) => {
    if (typeof node !== 'object' || node === null) throw new TypeError('Expected Slate node');
    if ('type' in node && node.type === 'paragraph' && 'children' in node && Array.isArray(node.children)) {
      const children = node.children.map(readChild);
      return { type: 'paragraph', children: children.length ? children : [{ text: '' }] };
    }
    return readChild(node);
  });
}

export function startSlate(el: HTMLElement, session: Session): Adapter {
  const editor = withReact(createEditor());
  const { isInline, isVoid } = editor;
  editor.isInline = element => isFormula(element) ? element.value.formula.display === 'inline' : isInline(element);
  editor.isVoid = element => isFormula(element) || isVoid(element);

  function records(): Formula[] {
    return Array.from(Editor.nodes<FormulaElement>(editor, {
      at: [], match: isFormula,
    }), ([node]) => readFormula(node.value));
  }

  async function edit(node: FormulaElement, button: HTMLButtonElement) {
    const record = readFormula(node.value);
    const path = Editor.pathRef(editor, ReactEditor.findPath(editor, node));
    try {
      const change = await session.edit(record.display, button, record);
      const at = path.current;
      if (!change || !at || !Node.has(editor, at)) return;
      const current = Node.get(editor, at);
      if (isFormula(current) && current.value.formula.id === record.id) {
        Transforms.setNodes(editor, { value: codec.serialize({ ...record, ...change }) }, { at, voids: true });
      }
    } finally {
      path.unref();
    }
  }

  function renderElement({ attributes, children, element }: RenderElementProps) {
    if (!isFormula(element)) return <p {...attributes}>{children}</p>;
    const record = readFormula(element.value);
    const Wrapper = record.display === 'inline' ? 'span' : 'div';
    return (
      <Wrapper {...attributes}>
        <FormulaView session={session} record={record} onEdit={button => { void edit(element, button); }}
          onDelete={() => Transforms.removeNodes(editor, { at: ReactEditor.findPath(editor, element), voids: true })} />
        {children}
      </Wrapper>
    );
  }

  const reactRoot = createRoot(el);
  const initialValue: Descendant[] = [{ type: 'paragraph', children: [{ text: 'A paragraph for inline formulas.' }] }];
  reactRoot.render(
    <Slate editor={editor} initialValue={initialValue} onChange={session.refresh}>
      <Editable renderElement={renderElement} aria-label="Slate document" />
    </Slate>,
  );

  return {
    async insert(display, trigger) {
      const range = editor.selection ? Editor.rangeRef(editor, editor.selection) : undefined;
      try {
        const change = await session.edit(display, trigger);
        if (!change) return;
        const value = codec.serialize(session.create(display, change, records()));
        const formula: FormulaElement = { type: 'formula', value, children: [{ text: '' }] };
        const at = range?.current;
        if (at) Transforms.select(editor, at);
        if (display === 'block') {
          const top = Editor.above(editor, { mode: 'highest', match: node => Element.isElement(node) })?.[1][0];
          const index = top === undefined ? editor.children.length : top + 1;
          Transforms.insertNodes(editor, formula, { at: [index] });
        } else {
          const paragraph = Editor.above(editor, { match: node => Element.isElement(node) && node.type === 'paragraph' });
          if (!paragraph) {
            const index = editor.children.length;
            Transforms.insertNodes(editor, { type: 'paragraph', children: [{ text: '' }, formula, { text: '' }] }, { at: [index] });
          } else {
            Transforms.insertNodes(editor, formula);
          }
        }
      } finally {
        range?.unref();
      }
    },
    save: () => JSON.stringify(editor.children),
    restore(json) {
      const children = readDocument(JSON.parse(json) as unknown);
      Editor.withoutNormalizing(editor, () => {
        Transforms.deselect(editor);
        for (let index = editor.children.length - 1; index >= 0; index -= 1) {
          Transforms.removeNodes(editor, { at: [index], voids: true });
        }
        Transforms.insertNodes(editor, children, { at: [0], voids: true });
      });
    },
    destroy: () => reactRoot.unmount(),
  };
}
