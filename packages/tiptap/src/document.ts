import { closeHistory } from '@tiptap/pm/history';
import { Fragment, Slice, type Node as PMNode } from '@tiptap/pm/model';
import { EditorState, NodeSelection, type Selection, type Transaction } from '@tiptap/pm/state';
import type { EditorView } from '@tiptap/pm/view';
import {
  normalizeFormulaIds, planFormulaPaste, validFormulaId, type FormulaHostRecord,
} from '@formulaxjs/formula-editor/host';
import type { FormulaDisplay } from '@formulaxjs/formula-editor/numbering/core';

export const formulaNames = { inline: 'formulaXInline', block: 'formulaXBlock' } as const;
export const referenceName = 'formulaXReference';

export function readFormula(node: PMNode): FormulaHostRecord | undefined {
  const name = node.type.name;
  if (name !== formulaNames.inline && name !== formulaNames.block) return undefined;
  const { id, latex, numbered } = node.attrs;
  return {
    display: name === formulaNames.block ? 'block' : 'inline',
    latex: typeof latex === 'string' ? latex : '',
    ...(validFormulaId(id) ? { id } : {}),
    ...(typeof numbered === 'boolean' ? { numbered } : {}),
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
  readonly record: FormulaHostRecord & { readonly id: string };
}

function inspectFragment(fragment: Fragment) {
  const formulas: { node: PMNode; pos: number; record: FormulaHostRecord }[] = [];
  const references: PMNode[] = [];
  fragment.descendants((node, pos) => {
    const record = readFormula(node);
    if (record) formulas.push({ node, pos, record });
    if (node.type.name === referenceName) references.push(node);
  });
  return { formulas, references };
}

export function inspectDocument(doc: PMNode) {
  const { formulas, references } = inspectFragment(doc.content);
  const targets = references.map((node) => node.attrs.target);
  const ids = normalizeFormulaIds(formulas.map(({ record }) => record.id), targets);
  const located: LocatedFormula[] = formulas.map(({ node, pos, record }, index) => ({
    node, pos, record: { ...record, id: ids[index]! },
  }));
  const reserved = new Set([...ids, ...targets.filter(validFormulaId)]);
  return { formulas: located, reserved };
}

export function normalizeDocument(tr: Transaction): Transaction | undefined {
  for (const { node, pos, record } of inspectDocument(tr.doc).formulas) {
    if (node.attrs.id !== record.id) tr.setNodeAttribute(pos, 'id', record.id);
  }
  return tr.docChanged ? tr : undefined;
}

export function selectedFormula(selection: Selection): PMNode | undefined {
  return selection instanceof NodeSelection && readFormula(selection.node) ? selection.node : undefined;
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

export function pasteFormulas(view: EditorView, slice: Slice, issuedIds: Set<string>): boolean {
  const { formulas, references } = inspectFragment(slice.content);
  if (!formulas.length && !references.length) return false;
  if (!view.editable) return true;

  const reserved = inspectDocument(view.state.doc).reserved;
  for (const id of issuedIds) reserved.add(id);
  const plan = planFormulaPaste(
    formulas.map(({ record }) => record.id),
    references.map((node) => node.attrs.target),
    reserved,
  );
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
    const accepted = inspectDocument(view.state.doc).reserved;
    for (const id of plan.formulaIds) {
      if (accepted.has(id)) issuedIds.add(id);
    }
    return true;
  } catch (error) {
    if (error instanceof RangeError) return true;
    throw error;
  }
}
