import { createBrowserMetrics } from '@formulaxjs/formula-editor/browser';
import { mountReadonlyFormula, renderFormula } from '@formulaxjs/formula-editor/readonly';
import type { FormulaHostMetrics, RequiredFormulaNextConfig } from './types';

interface FormulaWidgetRender {
  repaint: () => void;
  dispose: () => void;
}

const fallbackMetrics: FormulaHostMetrics = {
  measureText: (text, { fontSize }) => ({ width: text.length * fontSize * 0.5, height: fontSize }),
};

/** Owns font leases and one connected measurement probe for an editor's raw widgets. */
export class FormulaWidgetRenders {
  private readonly active = new Map<HTMLElement, FormulaWidgetRender>();
  private measurement?: { host: HTMLElement; metrics: ReturnType<typeof createBrowserMetrics> };

  mount(host: HTMLElement, latex: string, options: RequiredFormulaNextConfig, edit: () => void): void {
    this.active.get(host)?.dispose();
    let release: (() => void) | undefined;
    const repaint = (): void => {
      release?.();
      release = this.renderWidget(host, latex, options);
    };
    const click = (event: Event): void => {
      event.preventDefault();
      edit();
    };
    const dispose = (): void => {
      release?.();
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
    if (!this.active.size) return;
    const roots = Array.from(domRoots);
    for (const [host, render] of this.active) {
      // A host editor's root may itself be detached while still owned by CKEditor.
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

  private acquireMeasurement(document: Document): FormulaHostMetrics {
    if (!this.measurement && document.body) {
      // Raw widgets can be measured before CKEditor attaches them to their editing root.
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

  private renderWidget(
    host: HTMLElement, latex: string, options: RequiredFormulaNextConfig,
  ): (() => void) | undefined {
    host.replaceChildren();
    const trimmed = latex.trim();
    if (!trimmed) {
      host.textContent = '\\square';
      return;
    }
    const document = host.ownerDocument;
    const fontSize = options.widgetFontSize;
    if (options.editor.font) {
      const mount = mountReadonlyFormula(trimmed, {
        container: host,
        metrics: options.editor.metrics ?? this.acquireMeasurement(document),
        fontSize,
        displayMode: false,
        font: options.editor.font,
      });
      if (mount.ok) return mount.destroy;
      host.textContent = trimmed;
      return;
    }

    const probe = !options.editor.metrics && document.body ? createBrowserMetrics(document.body) : undefined;
    try {
      const result = renderFormula(trimmed, {
        document, fontSize, metrics: options.editor.metrics ?? probe ?? fallbackMetrics,
      });
      if (result.ok) host.append(result.element);
      else host.textContent = trimmed;
    } finally {
      probe?.destroy();
    }
  }
}
