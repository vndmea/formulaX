import { Node as ExtensionNode, getSchema } from '@tiptap/core';
import { EditorState, TextSelection } from '@tiptap/pm/state';
import { describe, expect, it } from 'vitest';
import { canInsertAtom, formulaNames, normalizeDocument, referenceName } from '../src/document';
import { FormulaXTiptap } from '../src';

const doc = ExtensionNode.create({ name: 'doc', topNode: true, content: 'block+' });
const text = ExtensionNode.create({ name: 'text', group: 'inline' });
const paragraph = ExtensionNode.create({ name: 'paragraph', group: 'block', content: 'inline*' });
const code = ExtensionNode.create({ name: 'codeBlock', group: 'block', content: 'text*', code: true });
const schema = getSchema([doc, text, paragraph, code, FormulaXTiptap]);

describe('T12 Tiptap model', () => {
  it('keeps formula and reference atoms in the configured document positions', () => {
    for (const kind of [formulaNames.inline, referenceName]) {
      expect(schema.nodes[kind].create().isInline).toBe(true);
      expect(schema.nodes[kind].create().isAtom).toBe(true);
      expect(schema.nodes.paragraph.contentMatch.matchType(schema.nodes[kind])).not.toBeNull();
      expect(schema.nodes.codeBlock.contentMatch.matchType(schema.nodes[kind])).toBeNull();
    }
    const block = schema.nodes[formulaNames.block];
    expect(block.create().isBlock).toBe(true);
    expect(block.create().isAtom).toBe(true);
    expect(schema.nodes.doc.contentMatch.matchType(block)).not.toBeNull();
    expect(schema.nodes.paragraph.contentMatch.matchType(block)).toBeNull();
  });

  it('resolves duplicate and missing IDs without reassigning a dangling target', () => {
    const block = schema.nodes[formulaNames.block];
    const reference = schema.nodes[referenceName].create({ target: 'fx-0' });
    const document = schema.nodes.doc.createChecked(null, [
      schema.nodes.paragraph.createChecked(null, reference),
      block.create({ id: 'duplicate', latex: 'A' }),
      block.create({ id: 'duplicate', latex: 'B' }),
      block.create({ latex: 'C' }),
    ]);
    const tr = normalizeDocument(EditorState.create({ doc: document }).tr)!;
    const ids = [1, 2, 3].map((index) => tr.doc.child(index).attrs.id);
    expect(ids[0]).toBe('duplicate');
    expect(new Set(ids).size).toBe(3);
    expect(ids).not.toContain('fx-0');
    expect(tr.doc.child(0).firstChild?.attrs.target).toBe('fx-0');
    expect(normalizeDocument(EditorState.create({ doc: tr.doc }).tr)).toBeUndefined();
  });

  it('checks insertion without changing code blocks or the selection', () => {
    const document = schema.nodes.doc.createChecked(null,
      schema.nodes.codeBlock.createChecked(null, schema.text('literal')));
    const selection = TextSelection.create(document, 2);
    expect(canInsertAtom(document, selection, schema.nodes[formulaNames.inline].create())).toBe(false);
    expect(canInsertAtom(document, selection, schema.nodes[referenceName].create())).toBe(false);
    expect(document.firstChild?.textContent).toBe('literal');
    expect(selection.from).toBe(2);
  });
});
