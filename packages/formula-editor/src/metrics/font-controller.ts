import type { FontProvider } from '../layout/font-types';
import type { FormulaMetrics } from '../layout/types';
import { withFontProvider } from '../layout/typography';

export interface FontLease {
  readonly ready: Promise<ReadonlyMap<string, 'ready' | 'failed'>>;
  release(): void;
}

export interface FontLoader {
  acquire(document: Document, faceIds: readonly string[]): FontLease;
}

export interface BrowserFontOptions {
  readonly provider: FontProvider;
  readonly loader?: FontLoader;
  readonly display?: 'reserve' | 'swap';
  readonly timeoutMs?: number;
}

type FaceStatus = 'ready' | 'failed';
interface FaceLoad {
  lease?: FontLease;
  result?: FaceStatus;
}

export function createFontController(
  document: Document, options: BrowserFontOptions, refresh: (relayout: boolean) => void,
  composing: () => boolean = () => false,
) {
  const reserve = options.display !== 'swap';
  const timeoutMs = options.timeoutMs ?? 3000;
  if (!Number.isFinite(timeoutMs) || timeoutMs <= 0) {
    throw new TypeError('Formula font timeoutMs must be a finite positive number.');
  }
  const win = document.defaultView;
  const loads = new Map<string, FaceLoad>();
  const published = new Map<string, FaceStatus>();
  let active = true;
  let shown = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let cancelFrame: (() => void) | undefined;
  let pendingRefresh: boolean | undefined;

  function useFace(id: string): boolean {
    if (!options.loader) return false;
    const state = published.get(id);
    return reserve ? state !== 'failed' : state === 'ready';
  }

  function scheduleRefresh() {
    if (!active || composing() || pendingRefresh === undefined || cancelFrame) return;
    const repaint = () => {
      cancelFrame = undefined;
      if (!active || composing() || pendingRefresh === undefined) return;
      const relayout = pendingRefresh;
      pendingRefresh = undefined;
      refresh(relayout);
    };
    if (win?.requestAnimationFrame) {
      const frame = win.requestAnimationFrame(repaint);
      cancelFrame = () => win.cancelAnimationFrame(frame);
    } else {
      const frame = setTimeout(repaint, 0);
      cancelFrame = () => clearTimeout(frame);
    }
  }

  function finish(deadline: boolean) {
    if (!active || (!deadline && [...loads.values()].some((load) => !load.result))) return;
    if (timer !== undefined) clearTimeout(timer);
    timer = undefined;
    let refreshReady = false;
    let refreshFailed = false;
    for (const [id, load] of loads) {
      if (published.has(id)) continue;
      const status = load.result ?? 'failed';
      load.result = status;
      published.set(id, status);
      if (status === 'failed') {
        load.lease?.release();
        load.lease = undefined;
        refreshFailed = true;
      } else {
        refreshReady = true;
      }
    }
    if (reserve ? refreshReady || refreshFailed : refreshReady) {
      pendingRefresh = pendingRefresh === true || (reserve ? refreshFailed : refreshReady);
      scheduleRefresh();
    }
  }

  function start(id: string) {
    const load: FaceLoad = {};
    loads.set(id, load);
    try {
      load.lease = options.loader?.acquire(document, [id]);
    } catch {
      // A custom loader can fail synchronously.
    }
    if (!load.lease) {
      load.result = 'failed';
      return;
    }
    function settle(status: FaceStatus) {
      if (loads.get(id) !== load || load.result) return;
      load.result = status;
      finish(false);
    }
    void load.lease.ready.then(
      (result) => settle(result.get(id) === 'ready' ? 'ready' : 'failed'),
      () => settle('failed'),
    );
  }

  function update(faceIds: readonly string[]) {
    if (!options.loader) return;
    const next = new Set(faceIds);
    if (next.size === loads.size && [...next].every((id) => loads.has(id))) return;
    if (timer !== undefined) clearTimeout(timer);
    timer = undefined;
    for (const id of next) {
      if (!loads.has(id)) start(id);
    }
    for (const [id, load] of loads) {
      if (next.has(id)) continue;
      loads.delete(id);
      published.delete(id);
      load.lease?.release();
    }
    timer = setTimeout(() => finish(true), timeoutMs);
    // Avoid a refresh in the middle of drawing if all acquisitions failed synchronously.
    queueMicrotask(() => finish(false));
  }

  function reveal(svg: SVGSVGElement) {
    if (!reserve) return;
    const content = svg.querySelector('[data-fx-formula-paint]');
    if (!shown) {
      const settled = [...loads.keys()].every((id) => published.has(id));
      if (!settled) content?.setAttribute('opacity', '0');
      else {
        content?.removeAttribute('opacity');
        shown = Boolean(content?.querySelector('text, path'));
      }
    }
    svg.querySelectorAll('[data-fx-font-face]').forEach((text) => {
      const id = text.getAttribute('data-fx-font-face');
      if (id && published.get(id) !== 'ready') text.setAttribute('visibility', 'hidden');
      else text.removeAttribute('visibility');
    });
  }

  return {
    metrics(base: FormulaMetrics, displayMode: boolean): FormulaMetrics {
      return withFontProvider(base, options.provider, displayMode, useFace);
    },
    commit(svg: SVGSVGElement, faceIds: readonly string[]) {
      update(faceIds);
      reveal(svg);
    },
    reveal,
    resume: scheduleRefresh,
    destroy() {
      if (!active) return;
      active = false;
      if (timer !== undefined) clearTimeout(timer);
      cancelFrame?.();
      for (const load of loads.values()) load.lease?.release();
      loads.clear();
    },
  };
}

export type FontController = ReturnType<typeof createFontController>;
