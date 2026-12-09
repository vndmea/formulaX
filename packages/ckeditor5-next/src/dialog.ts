/**
 * Thin native <dialog> helpers.
 *
 * jsdom provides the HTMLDialogElement interface but no showModal/close
 * methods (verified against the workspace jsdom version). Product code still
 * creates a real <dialog> and calls showModal(); these helpers simply make
 * the calls no-ops in environments without native support, so the modal state
 * machine stays unit-testable. Native focus trapping, backdrop semantics and
 * Esc-driven cancel events are exercised by Chromium E2E.
 */

/** Opens the dialog modally when the environment supports it. */
export function showModalIfSupported(dialog: HTMLDialogElement): void {
  if (typeof dialog.showModal === 'function') {
    dialog.showModal();
  }
}

/** Closes the dialog with a return value when the environment supports it. */
export function closeDialogIfSupported(dialog: HTMLDialogElement, returnValue?: string): void {
  if (typeof dialog.close === 'function') {
    dialog.close(returnValue);
  }
}

/** Double requestAnimationFrame callback (layout + paint settle). */
export function waitForDoubleAnimationFrame(window: Window | null | undefined): Promise<void> {
  return new Promise<void>((resolve) => {
    const raf = window?.requestAnimationFrame?.bind(window);
    if (!raf) {
      resolve();
      return;
    }
    raf(() => {
      raf(() => {
        resolve();
      });
    });
  });
}

/** Marks a performance timeline point when the environment supports it. */
export function markHostPerf(name: string): void {
  const performance = globalThis.performance;
  if (performance && typeof performance.mark === 'function') {
    try {
      performance.mark(name);
    } catch {
      // Mark names can collide with previously existing marks; ignore.
    }
  }
}
