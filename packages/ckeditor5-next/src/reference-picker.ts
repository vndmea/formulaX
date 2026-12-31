
import { mountReadonlyFormula } from '@formulaxjs/formula-editor/readonly';
import { closeDialogIfSupported, showModalIfSupported } from './dialog';
import { openOwnedDialog } from './modal';
import type { DocumentNumbering } from './numbering';
import { ensureHostModalStyles } from './styles';
import type { RequiredFormulaNextConfig } from './types';

export function referenceLabel(options: RequiredFormulaNextConfig): string {
  return options.modal.locale === 'en' ? 'Insert formula reference' : '插入公式引用';
}

export function selectFormulaReference(
  owner: object, document: Document, numbering: DocumentNumbering, options: RequiredFormulaNextConfig,
  allowed: () => boolean,
): Promise<string | null> {
  return openOwnedDialog(owner, () => {
    ensureHostModalStyles(document);
    const previous = document.activeElement as HTMLElement | null;
    const dialog = document.createElement('dialog');
    dialog.className = 'fx-host-modal fx-host-reference';
    dialog.dataset.fxHostRole = 'reference-picker';
    const label = referenceLabel(options);
    dialog.setAttribute('aria-label', label);
    const heading = document.createElement('h2');
    heading.className = 'fx-host-modal__header fx-host-modal__title';
    heading.textContent = label;
    const body = document.createElement('div');
    body.className = 'fx-host-modal__body fx-host-reference__list';
    const footer = document.createElement('footer');
    footer.className = 'fx-host-modal__footer';
    const cancel = document.createElement('button');
    cancel.type = 'button';
    cancel.className = 'fx-host-modal__button';
    const english = options.modal.locale === 'en';
    cancel.textContent = english ? 'Cancel' : '取消';
    footer.append(cancel);
    dialog.append(heading, body, footer);
    const cleanups: (() => void)[] = [];
    let resolve!: (value: string | null) => void;
    let closed = false;
    const promise = new Promise<string | null>((complete) => { resolve = complete; });
    const unsubscribe = numbering.coordinator.subscribe(render);

    function render(): void {
      const focused = (document.activeElement as HTMLElement | null)?.dataset.fxTarget;
      for (const release of cleanups.splice(0)) release();
      body.replaceChildren();
      const entries = numbering.coordinator.getSnapshot().entries.filter((entry) => entry.primary);
      for (const entry of entries) {
        const formula = numbering.target(entry.id);
        if (!formula) continue;
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'fx-host-modal__button fx-host-reference__choice';
        button.disabled = !allowed();
        button.dataset.fxTarget = entry.id;
        const title = document.createElement('strong');
        title.textContent = entry.primary!.text;
        const preview = document.createElement('span');
        preview.className = 'fx-host-reference__preview';
        button.append(title, preview);
        body.append(button);
        const latex = String(formula.getAttribute('latex') ?? '');
        const mounted = mountReadonlyFormula(latex, {
          container: preview, font: options.editor.font, metrics: options.editor.metrics,
          display: 'block', numbered: false, fontSize: options.widgetFontSize,
        });
        if (mounted.ok) cleanups.push(mounted.destroy);
        else preview.textContent = latex;
        button.addEventListener('click', () => {
          if (allowed() && numbering.target(entry.id)) done(entry.id);
        });
        if (entry.id === focused) button.focus();
      }
      if (!body.childElementCount) {
        const empty = document.createElement('p');
        empty.textContent = english ? 'No numbered formulas in this document.' : '本文档暂无可引用的编号公式。';
        body.append(empty);
      }
      if (focused && !dialog.contains(document.activeElement)) cancel.focus();
    }

    function done(value: string | null): void {
      if (closed) return;
      closed = true;
      unsubscribe();
      for (const release of cleanups.splice(0)) release();
      closeDialogIfSupported(dialog);
      dialog.remove();
      if (previous?.isConnected) previous.focus({ preventScroll: true });
      resolve(value);
    }

    cancel.addEventListener('click', () => done(null));
    dialog.addEventListener('cancel', (event) => { event.preventDefault(); done(null); });
    render();
    document.body.append(dialog);
    try {
      showModalIfSupported(dialog);
      (body.querySelector('button:not(:disabled)') as HTMLElement | null ?? cancel).focus();
    } catch (error) {
      done(null);
      throw error;
    }
    return { promise, close: () => done(null) };
  });
}
