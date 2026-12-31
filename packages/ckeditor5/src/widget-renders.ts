
import { createBrowserMetrics } from '@formulaxjs/formula-editor/browser';
import { mountReadonlyFormula, renderFormula, type ReadonlyUpdateOptions } from '@formulaxjs/formula-editor/readonly';
import type { FormulaDisplay } from '@formulaxjs/formula-editor/numbering/core';
import type { FormulaMetrics } from '@formulaxjs/formula-editor/layout';
import type { ModelElement } from 'ckeditor5';
import type { DocumentNumbering } from './numbering';
import type { ResolvedFormulaXCKEditor5Options } from './types';

interface FormulaWidgetRender {
  repaint: () => void;
  dispose: () => void;
}

const fallbackMetrics: FormulaMetrics = {
  measureText: (text, { fontSize }) => ({ width: text.length * fontSize * 0.5, height: fontSize }),
};

export class FormulaWidgetRenders {
  private readonly active = new Map<HTMLElement, FormulaWidgetRender>();
  private measurement?: { host: HTMLElement; metrics: ReturnType<typeof createBrowserMetrics> };

  mount(
    host: HTMLElement, latex: string, options: ResolvedFormulaXCKEditor5Options, edit: () => void, display: FormulaDisplay,
    numbering: DocumentNumbering, node: ModelElement,
  ): void {
    this.active.get(host)?.dispose();
    const document = host.ownerDocument;
    const fontSize = options.widgetFontSize;
    const trimmed = latex.trim();
    let mounted: Extract<ReturnType<typeof mountReadonlyFormula>, { ok: true }> | undefined;

    function view(): ReadonlyUpdateOptions {
      const leader = options.numbering ? options.numbering.leader : undefined;
      const wrap = options.wrap[display];
      return {
        display, leader, wrap, numberPlacement: 'external',
        observeWidth: display === 'block' || typeof wrap === 'object',
        numberingLabels: numbering.coordinator.getEntry(numbering.idFor(node))?.labels ?? [],
      };
    }

    const repaint = (): void => {
      mounted?.destroy();
      mounted = undefined;
      host.replaceChildren();
      if (!trimmed) {
        host.textContent = '\\square';
        return;
      }
      const settings = view();
      if (options.editor.font || display === 'block' || typeof options.wrap.inline === 'object'
        || settings.numberingLabels?.length) {
        const metrics = options.editor.metrics ?? (options.editor.font ? this.acquireMeasurement(document) : undefined);
        const result = mountReadonlyFormula(trimmed, {
          ...settings, container: host, metrics, fontSize, displayMode: display === 'block', font: options.editor.font,
        });
        if (result.ok) {
          mounted = result;
          return;
        }
      } else {
        const probe = !options.editor.metrics && document.body ? createBrowserMetrics(document.body) : undefined;
        try {
          const metrics = options.editor.metrics ?? probe ?? fallbackMetrics;
          const result = renderFormula(trimmed, { document, fontSize, metrics, numbered: false });
          if (result.ok) {
            host.append(result.element);
            return;
          }
        } finally {
          probe?.destroy();
        }
      }
      host.textContent = trimmed;
    };

    const unsubscribe = numbering.coordinator.subscribe(({ changedIds, previous, current }) => {
      const id = numbering.idFor(node);
      if (!changedIds.includes(id)) return;
      const before = previous.entries.find((item) => item.id === id)?.labels;
      const after = current.entries.find((item) => item.id === id)?.labels;
      if (before === after) return;
      if (mounted) mounted.update(trimmed, view());
      else if (after?.length) repaint();
    });
    const click = (event: MouseEvent): void => {
      if (event.defaultPrevented) return;
      event.preventDefault();
      edit();
    };
    const dispose = (): void => {
      unsubscribe();
      mounted?.destroy();
      host.removeEventListener('click', click);
    };
    repaint();
    host.addEventListener('click', click);
    this.active.set(host, { repaint, dispose });
  }

  refresh(useFont: boolean): void {
    for (const render of this.active.values()) render.repaint();
    if (!useFont) this.releaseMeasurement();
  }

  removeDetached(domRoots: Iterable<HTMLElement>): void {
    const roots = Array.from(domRoots);
    for (const [host, render] of this.active) {
      if (roots.some(root => root.contains(host))) continue;
      render.dispose();
      this.active.delete(host);
    }
    if (!this.active.size) this.releaseMeasurement();
  }

  destroy(): void {
    for (const render of this.active.values()) render.dispose();
    this.active.clear();
    this.releaseMeasurement();
  }

  private acquireMeasurement(document: Document): FormulaMetrics {
    if (!this.measurement && document.body) {
      const host = document.createElement('span');
      host.dataset.fxWidgetMetrics = '';
      host.setAttribute('aria-hidden', 'true');
      host.style.position = 'fixed';
      document.body.append(host);
      this.measurement = { host, metrics: createBrowserMetrics(host) };
    }
    return this.measurement?.metrics ?? fallbackMetrics;
  }

  private releaseMeasurement(): void {
    this.measurement?.metrics.destroy();
    this.measurement?.host.remove();
    this.measurement = undefined;
  }
}
