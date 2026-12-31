import Quill, { Delta, type Range } from 'quill';
import Embed from 'quill/blots/embed.js';
import { BlockEmbed } from 'quill/blots/block.js';
import 'quill/dist/quill.snow.css';
import type { HostEnvelope } from '@formulaxjs/formula-editor/host';
import { codec, readFormula, type Adapter, type Formula, type Session } from './shared';

function writeValue(node: Node, value: HostEnvelope) {
  if (!(node instanceof HTMLElement)) throw new TypeError('Expected a formula element');
  node.dataset.value = JSON.stringify(codec.serialize(readFormula(value)));
  return node;
}

function readValue(node: HTMLElement) {
  return codec.serialize(readFormula(JSON.parse(node.dataset.value ?? 'null') as unknown));
}

class InlineFormula extends Embed {
  static blotName = 'formulaxInline';
  static tagName = 'SPAN';
  static className = 'example-formulax-inline';
  static create(value: HostEnvelope) { return writeValue(super.create(value), value); }
  static value = readValue;
}

class BlockFormula extends BlockEmbed {
  static blotName = 'formulaxBlock';
  static tagName = 'DIV';
  static className = 'example-formulax-block';
  static create(value: HostEnvelope) { return writeValue(super.create(value), value); }
  static value = readValue;
}

Quill.register(InlineFormula);
Quill.register(BlockFormula);

function readEmbed(value: unknown) {
  if (!value || typeof value !== 'object') return undefined;
  if (InlineFormula.blotName in value) return readFormula(Reflect.get(value, InlineFormula.blotName));
  if (BlockFormula.blotName in value) return readFormula(Reflect.get(value, BlockFormula.blotName));
  return undefined;
}

export function startQuill(el: HTMLElement, session: Session): Adapter {
  el.textContent = 'A paragraph for inline formulas.';
  const editor = new Quill(el, { theme: 'snow', modules: { toolbar: false, history: { userOnly: true } } });
  const mounted = new Map<HTMLElement, () => void>();
  let selection: Range | null = null;
  let disposed = false;

  const blotName = (record: Formula) => record.display === 'inline' ? InlineFormula.blotName : BlockFormula.blotName;
  function liveIndex(node: HTMLElement) {
    const blot = Quill.find(node);
    if (!(blot instanceof InlineFormula || blot instanceof BlockFormula) || !editor.root.contains(node)) return null;
    return editor.getIndex(blot);
  }
  async function edit(node: HTMLElement, button: HTMLButtonElement) {
    const record = readFormula(readValue(node));
    const change = await session.edit(record.display, button, record);
    if (!change || disposed) return;
    const index = liveIndex(node);
    if (index === null || readValue(node).formula.id !== record.id) return;
    const value = codec.serialize({ ...record, ...change });
    editor.history.cutoff();
    editor.updateContents(new Delta().retain(index).delete(1).insert({ [blotName(record)]: value }), 'user');
    editor.history.cutoff();
  }
  function synchronize() {
    if (disposed) return;
    const nodes = Array.from(editor.root.querySelectorAll<HTMLElement>('.example-formulax-inline, .example-formulax-block'));
    for (const [node, destroy] of mounted) {
      if (!editor.root.contains(node)) { destroy(); mounted.delete(node); }
    }
    for (const node of nodes) {
      if (mounted.has(node)) continue;
      const record = readFormula(readValue(node));
      const widget = el.ownerDocument.createElement('span');
      widget.className = 'formula-widget';
      widget.dataset.display = record.display;
      widget.contentEditable = 'false';
      const preview = el.ownerDocument.createElement('span');
      const editButton = el.ownerDocument.createElement('button');
      const deleteButton = el.ownerDocument.createElement('button');
      editButton.type = deleteButton.type = 'button';
      editButton.textContent = 'Edit formula';
      deleteButton.textContent = 'Delete formula';
      editButton.addEventListener('mousedown', event => event.preventDefault());
      deleteButton.addEventListener('mousedown', event => event.preventDefault());
      editButton.addEventListener('click', () => { void edit(node, editButton); });
      deleteButton.addEventListener('click', () => {
        const index = liveIndex(node);
        if (index !== null) editor.deleteText(index, 1, 'user');
      });
      widget.append(preview, editButton, deleteButton);
      const inlineContent = node.querySelector(':scope > span[contenteditable=false]');
      (inlineContent ?? node).append(widget);
      const cleanup = session.mount(record, preview);
      mounted.set(node, () => { cleanup(); widget.remove(); });
    }
    session.refresh();
  }

  const onSelection = (range: Range | null) => { if (range) selection = range; };
  editor.on('selection-change', onSelection);
  editor.on('text-change', synchronize);
  synchronize();

  return {
    async insert(display, trigger) {
      const at = editor.getSelection() ?? selection;
      const before = JSON.stringify(editor.getContents());
      const change = await session.edit(display, trigger);
      if (!change || disposed) return;
      const formulas = editor.getContents().ops.flatMap(({ insert }) => {
        const formula = readEmbed(insert);
        return formula ? [formula] : [];
      });
      const record = session.create(display, change, formulas);
      const index = at && before === JSON.stringify(editor.getContents())
        ? Math.min(at.index, editor.getLength() - 1) : editor.getLength() - 1;
      editor.insertEmbed(index, blotName(record), codec.serialize(record), 'user');
    },
    save: () => JSON.stringify(editor.getContents()),
    restore(json) {
      const state = JSON.parse(json) as unknown;
      if (typeof state !== 'object' || state === null || !('ops' in state) || !Array.isArray(state.ops)) {
        throw new TypeError('Expected a Quill Delta');
      }
      const delta = new Delta();
      for (const op of state.ops as unknown[]) {
        if (!op || typeof op !== 'object' || !('insert' in op)) throw new TypeError('Expected an insert operation');
        if (typeof op.insert === 'string') delta.insert(op.insert);
        else {
          const formula = readEmbed(op.insert);
          if (!formula) throw new TypeError('Expected a formula embed');
          delta.insert({ [blotName(formula)]: codec.serialize(formula) });
        }
      }
      editor.setContents(delta, 'api');
      editor.history.clear();
    },
    destroy() {
      disposed = true;
      editor.off('selection-change', onSelection);
      editor.off('text-change', synchronize);
      editor.disable();
      for (const destroy of mounted.values()) destroy();
      mounted.clear();
      el.replaceChildren();
    },
  };
}
