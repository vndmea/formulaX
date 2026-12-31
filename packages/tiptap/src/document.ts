import { closeHistory } from '@tiptap/pm/history';
import { Fragment, Slice, type Node as PMNode } from '@tiptap/pm/model';
import { EditorState, NodeSelection, type Selection, type Transaction } from '@tiptap/pm/state';
import type { EditorView } from '@tiptap/pm/view';
import {
  normalizeIds, planPaste, isValidId, type HostRecord, type GenerateId, type IdOptions,
} from '@formulaxjs/formula-editor/host';
import type { FormulaDisplay } from '@formulaxjs/formula-editor/numbering/core';

export const formulaNames = { inline: 'formulaXInline', block: 'formulaXBlock' } as const;
export const referenceName = 'formulaXReference';

export function readRecord(node: PMNode): HostRecord | undefined {
  const name = node.type.name;
  if (name !== formulaNames.inline && name !== formulaNames.block) return undefined;
  const { id, latex, numbered, meta } = node.attrs;
  return {
    display: name === formulaNames.block ? 'block' : 'inline',
    latex: typeof latex === 'string' ? latex : '',
    ...(isValidId(id) ? { id } : {}),
    ...(typeof numbered === 'boolean' ? { numbered } : {}),
    ...(meta ? { meta } : {}),
  };
}

export function readReference(node: PMNode): { target: string; label: string } {
  return {
    target: typeof node.attrs.target === 'string' ? node.attrs.target : '',
    label: typeof node.attrs.label === 'string' && node.attrs.label !== '' ? node.attrs.label : '[??]',
  };
}

export interface LocatedFormula {
  readonly node: PMNode;
  readonly pos: number;
  readonly record: HostRecord & { readonly id: string };
}

function inspectFragment(fragment: Fragment) {
  const formulas: { node: PMNode; pos: number; record: HostRecord }[] = [];
  const references: PMNode[] = [];
  fragment.descendants((node, pos) => {
    const record = readRecord(node);
    if (record) formulas.push({ node, pos, record });
    if (node.type.name === referenceName) references.push(node);
  });
  return { formulas, references };
}

export function previewId(existing: ReadonlySet<string>): string {
  let suffix = 0;
  while (existing.has('fx-preview-' + suffix)) suffix += 1;
  return 'fx-preview-' + suffix;
}

export function inspectDocument(doc: PMNode) {
  const { formulas, references } = inspectFragment(doc.content);
  const targets = references.map((node) => node.attrs.target);
  const ids = normalizeIds(formulas.map(({ record }) => record), targets, {
    generateId: ({ existingIds }) => previewId(existingIds),
  });
  const located: LocatedFormula[] = formulas.map(({ node, pos, record }, index) => ({
    node, pos, record: { ...record, id: ids[index]! },
  }));
  const reserved = new Set([...ids, ...targets.filter(isValidId)]);
  return { formulas: located, reserved };
}

export function normalizeDocument(tr: Transaction, options: IdOptions = {}): Transaction | undefined {
  const { formulas, references } = inspectFragment(tr.doc.content);
  const ids = normalizeIds(formulas.map(({ record }) => record), references.map((node) => node.attrs.target), options);
  formulas.forEach(({ node, pos }, index) => {
    const id = ids[index]!;
    if (node.attrs.id !== id) tr.setNodeAttribute(pos, 'id', id);
  });
  return tr.docChanged ? tr : undefined;
}

export function documentIds(doc: PMNode): Set<string> {
  const { formulas, references } = inspectFragment(doc.content);
  return new Set([...formulas.map(({ record }) => record.id), ...references.map((node) => node.attrs.target)].filter(isValidId));
}

export function selectedRecord(selection: Selection): PMNode | undefined {
  return selection instanceof NodeSelection && readRecord(selection.node) ? selection.node : undefined;
}

export function preferredDisplay(display: FormulaDisplay | undefined, fallback?: FormulaDisplay): FormulaDisplay {
  return display === 'inline' || display === 'block' ? display : fallback ?? 'inline';
}

export function canInsertAtom(doc: PMNode, selection: Selection, node: PMNode): boolean {
  if (node.isInline && (selection.$from.parent.type.spec.code || selection.$to.parent.type.spec.code)) return false;
  try {
    return insertAtom(EditorState.create({ doc, selection }).tr, node) !== undefined;
  } catch (error) {
    if (error instanceof RangeError) return false;
    throw error;
  }
}

export function insertAtom(tr: Transaction, node: PMNode): Transaction | undefined {
  const atom = node.isInline ? node.mark(tr.storedMarks ?? tr.selection.$from.marks()) : node;
  tr.replaceSelectionWith(atom, false);
  let inserted = false;
  tr.doc.descendants((candidate) => {
    if (candidate === atom) inserted = true;
    return !inserted;
  });
  return inserted ? tr : undefined;
}

function replaceFragment(fragment: Fragment, replacements: ReadonlyMap<PMNode, PMNode>): Fragment {
  const children: PMNode[] = [];
  fragment.forEach((child) => {
    const replacement = replacements.get(child);
    if (replacement) children.push(replacement);
    else if (child.childCount) children.push(child.copy(replaceFragment(child.content, replacements)));
    else children.push(child);
  });
  return Fragment.fromArray(children);
}

export function pasteFormulas(view: EditorView, slice: Slice, issuedIds: Set<string>, generateId?: GenerateId): boolean {
  const { formulas, references } = inspectFragment(slice.content);
  if (!formulas.length && !references.length) return false;
  if (!view.editable) return true;

  const state = view.state;
  const reserved = documentIds(state.doc);
  for (const id of issuedIds) reserved.add(id);
  const plan = planPaste(
    formulas.map(({ record }) => record),
    references.map((node) => node.attrs.target),
    { reservedIds: reserved, generateId },
  );
  if (!view.editable || view.state !== state) return true;
  const replacements = new Map<PMNode, PMNode>();
  formulas.forEach(({ node }, index) => {
    replacements.set(node, node.type.create({ ...node.attrs, id: plan.formulaIds[index]! }, null, node.marks));
  });
  references.forEach((node, index) => {
    const target = plan.referenceTargets[index] ?? readReference(node).target;
    replacements.set(node, node.type.create({ ...node.attrs, target }, null, node.marks));
  });
  const paste = new Slice(replaceFragment(slice.content, replacements), slice.openStart, slice.openEnd);
  try {
    const tr = view.state.tr.replaceSelection(paste);
    const missing = new Set(replacements.values());
    tr.doc.descendants((node) => {
      missing.delete(node);
      return missing.size !== 0;
    });
    // A schema that cannot fit every formula/reference must not commit half the pair.
    if (!tr.docChanged || missing.size) return true;
    view.dispatch(closeHistory(tr).setMeta('paste', true).setMeta('uiEvent', 'paste').scrollIntoView());
    const accepted = documentIds(view.state.doc);
    for (const id of plan.formulaIds) {
      if (accepted.has(id)) issuedIds.add(id);
    }
    return true;
  } catch (error) {
    if (error instanceof RangeError) return true;
    throw error;
  }
}
