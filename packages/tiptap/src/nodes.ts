import { Node, type NodeViewRendererProps } from '@tiptap/core';
import type { Node as PMNode } from '@tiptap/pm/model';
import type { NodeView } from '@tiptap/pm/view';
import {
  decodeRefHtml, encodeHtml, encodeRefHtml, type HostCodec,
  type HostOptions,
} from '@formulaxjs/formula-editor/host';
import { mountRef, type FormulaDisplay, type RefBinding } from '@formulaxjs/formula-editor/numbering';
import { mountReadonly, type ReadonlyUpdateOptions } from '@formulaxjs/formula-editor/readonly';
import { formulaNames, readRecord, readReference, referenceName } from './document';
import { currentHost, hostFor } from './host';

function reader(element: HTMLElement) {
  return { get: (name: string) => element.getAttribute(name) };
}

function isElement(value: HTMLElement | string): value is HTMLElement {
  return typeof value !== 'string' && value.nodeType === 1;
}

function setAttributes(element: HTMLElement, attributes: Record<string, string>, previous: Set<string>): void {
  for (const name of previous) {
    if (!Object.hasOwn(attributes, name)) element.removeAttribute(name);
  }
  previous.clear();
  for (const [name, value] of Object.entries(attributes)) {
    element.setAttribute(name, value);
    previous.add(name);
  }
}

function formulaView(props: NodeViewRendererProps, display: FormulaDisplay, options: HostOptions): NodeView {
  const { editor, view, getPos } = props;
  const host = hostFor(editor, options);
  const dom = view.dom.ownerDocument.createElement(display === 'inline' ? 'span' : 'div');
  const attributes = new Set<string>();
  let current = props.node;
  let rendered: Extract<ReturnType<typeof mountReadonly>, { ok: true }> | undefined;
  dom.className = 'fx-tiptap-formula fx-tiptap-formula--' + display;
  dom.contentEditable = 'false';

  function render(): void {
    const record = readRecord(current)!;
    const html = encodeHtml(record);
    setAttributes(dom, html.attributes, attributes);
    const wrap = options.wrap?.[display];
    const numbering = options.numbering || {};
    const settings: ReadonlyUpdateOptions = {
      display,
      wrap,
      observeWidth: display === 'block' || typeof wrap === 'object',
      numberPlacement: 'external',
      numberingLabels: record.id ? host.coordinator.getEntry(record.id)?.labels ?? [] : [],
      leader: numbering.leader,
      ...(options.numbering === false ? { numbered: false } : record.numbered === undefined ? {} : { numbered: record.numbered }),
    };
    const latex = record.latex;
    if (latex.trim()) {
      if (rendered?.update(latex, settings).ok) {
        dom.removeAttribute('data-fx-invalid');
        return;
      }
      rendered?.destroy();
      rendered = undefined;
      const result = mountReadonly(latex, {
        ...settings,
        container: dom,
        displayMode: display === 'block',
        metrics: options.editor?.metrics,
        font: options.editor?.font,
        fontSize: options.widgetFontSize ?? 20,
      });
      if (result.ok) {
        rendered = result;
        dom.removeAttribute('data-fx-invalid');
        return;
      }
    }
    rendered?.destroy();
    rendered = undefined;
    dom.textContent = html.text;
    dom.toggleAttribute('data-fx-invalid', latex.trim().length > 0);
  }

  const unsubscribe = host.coordinator.subscribe(({ changedIds }) => {
    const id = readRecord(current)?.id;
    if (id && changedIds.includes(id)) render();
  });

  function doubleClick(event: Event): void {
    if (!editor.isEditable) return;
    const pos = getPos();
    if (typeof pos !== 'number' || view.state.doc.nodeAt(pos) !== current) return;
    event.preventDefault();
    event.stopPropagation();
    editor.chain().setNodeSelection(pos).openFormulaX({ display }).run();
  }

  render();
  dom.addEventListener('dblclick', doubleClick);
  return {
    dom,
    update(node) {
      if (node.type !== current.type || readRecord(node)?.display !== display) return false;
      if (!node.eq(current)) {
        current = node;
        render();
      } else current = node;
      return true;
    },
    stopEvent: (event) => event.type === 'dblclick' && editor.isEditable,
    ignoreMutation: (mutation) => mutation.type !== 'selection',
    destroy() {
      unsubscribe();
      rendered?.destroy();
      dom.removeEventListener('dblclick', doubleClick);
    },
  };
}

function referenceView(props: NodeViewRendererProps, options: HostOptions): NodeView {
  const { editor, view } = props;
  const host = hostFor(editor, options);
  const dom = view.dom.ownerDocument.createElement('span');
  dom.className = 'fx-tiptap-reference';
  dom.contentEditable = 'false';
  const attributes = new Set<string>();
  let current = props.node;
  let binding: RefBinding | undefined;

  function render(node: PMNode): void {
    const { target, label } = readReference(node);
    const html = encodeRefHtml(target, label);
    setAttributes(dom, html.attributes, attributes);
    if (options.numbering === false) dom.textContent = label;
    else if (binding) binding.setTarget(target);
    else binding = mountRef(dom, target, host.coordinator, options.numbering);
  }

  render(current);
  return {
    dom,
    update(node) {
      if (node.type !== current.type) return false;
      if (!node.eq(current)) render(node);
      current = node;
      return true;
    },
    stopEvent: (event) => dom.getAttribute('role') === 'link'
      && (event.type === 'click' || (event.type === 'keydown' && (event as KeyboardEvent).key === 'Enter')),
    ignoreMutation: (mutation) => mutation.type !== 'selection',
    destroy() { binding?.destroy(); },
  };
}

export function createFormulaNode(display: FormulaDisplay, options: HostOptions, codec: HostCodec) {
  const inline = display === 'inline';
  return Node.create<HostOptions>({
    name: formulaNames[display],
    group: display,
    inline,
    atom: true,
    selectable: true,
    draggable: true,
    isolating: true,
    addOptions: () => options,
    addAttributes: () => ({
      latex: { default: '', rendered: false },
      id: { default: null, rendered: false },
      numbered: { default: null, rendered: false },
      meta: { default: null, rendered: false },
    }),
    parseHTML() {
      return [{
        tag: inline ? 'span[data-latex]' : 'div[data-latex]',
        getAttrs: (value) => {
          if (!isElement(value)) return false;
          const record = codec.decodeHtml(value.localName, reader(value));
          return record?.display === display ? { latex: record.latex, id: record.id, numbered: record.numbered, meta: record.meta } : false;
        },
      }];
    },
    renderHTML({ node }) {
      const html = codec.encodeHtml(readRecord(node)!);
      return [html.tag, html.attributes, html.text];
    },
    renderText({ node }) { return readRecord(node)?.latex || '\\square'; },
    addNodeView() {
      return (props) => formulaView(props, display, this.options);
    },
  });
}

export function createRefNode(options: HostOptions) {
  return Node.create<HostOptions>({
    name: referenceName,
    inline: true,
    group: 'inline',
    atom: true,
    selectable: true,
    addOptions: () => options,
    addAttributes: () => ({ target: { default: '', rendered: false }, label: { default: '[??]', rendered: false } }),
    parseHTML() {
      return [{
        tag: 'span[data-fx-target]',
        getAttrs(value) {
          if (!isElement(value)) return false;
          return decodeRefHtml(value.localName, reader(value), value.textContent ?? '') ?? false;
        },
      }];
    },
    renderHTML({ node }) {
      const { target, label } = readReference(node);
      const text = currentHost(this.editor)?.referenceText(target, label) ?? label;
      const html = encodeRefHtml(target, text);
      return [html.tag, html.attributes, html.text];
    },
    renderText({ node }) {
      const { target, label } = readReference(node);
      return currentHost(this.editor)?.referenceText(target, label) ?? label;
    },
    addNodeView() {
      return (props) => referenceView(props, this.options);
    },
  });
}
