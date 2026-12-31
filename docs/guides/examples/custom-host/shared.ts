import { createHostCodec, createHostDialogs, createId, type GenerateId, type HostRecord } from '@formulaxjs/formula-editor/host';
import { createNumberingCoordinator, mountRef, type RefBinding } from '@formulaxjs/formula-editor/numbering';
import type { FormulaDisplay } from '@formulaxjs/formula-editor/numbering/core';
import { mountReadonly } from '@formulaxjs/formula-editor/readonly';

export type Formula = HostRecord & { readonly id: string; readonly numbered: boolean };

export const codec = createHostCodec({
  metadata: { source: ['lesson', 'worksheet'] },
  formats: ['lesson'],
  serialize: ({ meta }) => ({ format: 'lesson', meta }),
});

export function readFormula(value: unknown): Formula {
  const record = codec.deserialize(value);
  if (!record || !record.id) throw new TypeError('Expected a formula with an ID');
  return { ...record, id: record.id, numbered: record.numbered ?? record.display === 'block' };
}

const generateId: GenerateId = ({ existingIds }) => {
  let number = 1;
  while (existingIds.has('lesson_' + number)) number += 1;
  return 'lesson_' + number;
};

export function createSession(root: HTMLElement) {
  const dialogs = createHostDialogs();
  const coordinator = createNumberingCoordinator();
  const anchors = new Map<HTMLElement, Formula>();
  let reference: RefBinding | undefined;
  let disposed = false;
  let scheduled = false;

  function orderedAnchors() {
    return Array.from(root.querySelectorAll<HTMLElement>('[data-formula-anchor]'))
      .flatMap(element => {
        const record = anchors.get(element);
        return record ? [{ ...record, element }] : [];
      });
  }

  function refresh() {
    if (scheduled || disposed) return;
    scheduled = true;
    queueMicrotask(() => {
      scheduled = false;
      if (!disposed) coordinator.setFormulas(orderedAnchors());
    });
  }

  async function edit(display: FormulaDisplay, trigger: HTMLElement, previous?: Formula) {
    return dialogs.editNumbered({
      document: root.ownerDocument,
      display,
      trigger,
      initialLatex: previous?.latex ?? 'x+1',
      initialNumbered: previous?.numbered ?? display === 'block',
      modal: { locale: 'en' },
    });
  }

  return {
    edit,
    refresh,
    create(display: FormulaDisplay, change: { latex: string; numbered: boolean }, formulas: readonly Formula[]) {
      const id = createId({ display, existingIds: new Set(formulas.map(formula => formula.id)) }, generateId);
      return { ...change, id, display, meta: { source: 'lesson' } } satisfies Formula;
    },
    mount(record: Formula, element: HTMLElement) {
      element.dataset.formulaAnchor = record.id;
      anchors.set(element, record);
      let view: ReturnType<typeof mountReadonly> | undefined;
      function draw() {
        if (view?.ok) view.destroy();
        const labels = coordinator.getEntry(record.id)?.labels ?? [];
        view = mountReadonly(record.latex, {
          container: element, display: record.display,
          numbered: record.numbered, numberingLabels: labels,
          wrap: record.display === 'block' ? {} : false,
        });
        if (!view.ok) element.textContent = record.latex;
      }
      draw();
      const unsubscribe = coordinator.subscribe(({ changedIds }) => {
        if (changedIds.includes(record.id)) draw();
      });
      refresh();
      return () => {
        unsubscribe();
        if (view?.ok) view.destroy();
        anchors.delete(element);
        delete element.dataset.formulaAnchor;
        refresh();
      };
    },
    referenceFirstBlock(element: HTMLSpanElement) {
      reference?.destroy();
      const first = orderedAnchors().find(formula => formula.display === 'block' && formula.numbered);
      if (!first) {
        element.textContent = 'Insert a numbered block formula';
        return;
      }
      reference = mountRef(element, first.id, coordinator);
    },
    destroy() {
      if (disposed) return;
      disposed = true;
      reference?.destroy();
      coordinator.destroy();
      dialogs.destroy();
    },
  };
}

export type Session = ReturnType<typeof createSession>;
export type Adapter = {
  insert(display: FormulaDisplay, trigger: HTMLElement): Promise<void>;
  save(): string;
  restore(json: string): void;
  destroy(): void;
};
