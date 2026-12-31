import { describe, expect, test, vi } from 'vitest';
import { createFontLoader } from '../src/browser';

const asset = { family: 'FormulaX-Main', url: '/fonts/KaTeX_Main-Regular.woff2', style: 'normal', weight: 400 } as const;

function realm() {
  const started: SimulatedFace[] = [];
  const fonts = new Set<SimulatedFace>();
  class SimulatedFace {
    readonly style: string;
    readonly weight: string;
    readonly ready: Promise<SimulatedFace>;
    complete!: () => void;
    fail!: () => void;
    constructor(readonly family: string, readonly source: string, descriptors: FontFaceDescriptors) {
      this.style = descriptors.style ?? 'normal';
      this.weight = descriptors.weight ?? 'normal';
      this.ready = new Promise((resolve, reject) => {
        this.complete = () => resolve(this);
        this.fail = () => reject(new Error('Font failed'));
      });
    }
    load() {
      started.push(this);
      return this.ready;
    }
  }
  const document = {
    fonts,
    defaultView: { FontFace: SimulatedFace },
    baseURI: 'https://formula.example/host/',
  } as unknown as Document;
  return { document, fonts, started, SimulatedFace };
}

describe('FormulaX browser font leases', () => {
  test('deduplicates normalized requests across loaders and keeps active allocations', async () => {
    const { document, fonts, started } = realm();
    const first = createFontLoader({ main: asset }).acquire(document, ['main', 'main', 'unknown']);
    const second = createFontLoader({ main: { ...asset, url: 'https://formula.example/fonts/KaTeX_Main-Regular.woff2' } })
      .acquire(document, ['main']);
    await Promise.resolve();
    expect(started).toHaveLength(1);
    expect(started[0].source).toBe('url("https://formula.example/fonts/KaTeX_Main-Regular.woff2")');
    first.release();
    first.release();
    started[0].complete();
    expect([...await first.ready]).toEqual([['main', 'ready'], ['unknown', 'failed']]);
    expect([...await second.ready]).toEqual([['main', 'ready']]);
    expect(fonts).toEqual(new Set(started));
    second.release();
    expect(fonts.size).toBe(0);
  });

  test('does not install an abandoned result, even when it resolves later', async () => {
    const { document, fonts, started } = realm();
    const loader = createFontLoader({ main: asset });
    const lease = loader.acquire(document, ['main']);
    await Promise.resolve();
    lease.release();
    started[0].complete();
    expect((await lease.ready).get('main')).toBe('failed');
    expect(fonts.size).toBe(0);
    const retry = loader.acquire(document, ['main']);
    await Promise.resolve();
    expect(started).toHaveLength(2);
    started[1].complete();
    expect((await retry.ready).get('main')).toBe('ready');
    retry.release();
  });

  test('replaces an abandoned request with a new URL without installing the stale result', async () => {
    const { document, fonts, started } = realm();
    const first = createFontLoader({ main: asset }).acquire(document, ['main']);
    await Promise.resolve();
    first.release();
    const replacement = { ...asset, url: '/updated.woff2' };
    const second = createFontLoader({ main: replacement }).acquire(document, ['main']);
    await Promise.resolve();
    expect(started).toHaveLength(2);
    started[1].complete();
    started[0].complete();
    expect((await second.ready).get('main')).toBe('ready');
    expect((await first.ready).get('main')).toBe('failed');
    expect(fonts).toEqual(new Set([started[1]]));
    second.release();
    expect(fonts.size).toBe(0);
  });
  test('retries a failed load while older consumers still hold the failed lease', async () => {
    const { document, fonts, started } = realm();
    const loader = createFontLoader({ main: asset });
    const first = loader.acquire(document, ['main']);
    await Promise.resolve();
    started[0].fail();
    expect((await first.ready).get('main')).toBe('failed');
    const retry = loader.acquire(document, ['main']);
    await Promise.resolve();
    started[1].complete();
    expect((await retry.ready).get('main')).toBe('ready');
    first.release();
    expect(fonts.size).toBe(1);
    retry.release();
    expect(fonts.size).toBe(0);
  });

  test('isolates Documents, protects host faces and rejects descriptor conflicts', async () => {
    const first = realm();
    const second = realm();
    const loader = createFontLoader({
      main: asset,
      conflict: { ...asset, url: '/replacement.woff2' },
      invalid: { ...asset, url: 'javascript:invalid()' },
    });
    const lease = loader.acquire(first.document, ['main', 'conflict', 'invalid']);
    const other = loader.acquire(second.document, ['conflict']);
    await Promise.resolve();
    expect(first.started).toHaveLength(1);
    expect(second.started).toHaveLength(1);
    first.started[0].complete();
    second.started[0].complete();
    expect([...await lease.ready]).toEqual([['main', 'ready'], ['conflict', 'failed'], ['invalid', 'failed']]);
    expect((await other.ready).get('conflict')).toBe('ready');
    lease.release();
    other.release();

    const host = new first.SimulatedFace('formulax-main', '', {});
    first.fonts.add(host);
    const hostConflict = loader.acquire(first.document, ['main']);
    expect((await hostConflict.ready).get('main')).toBe('failed');
    hostConflict.release();
    expect(first.fonts).toEqual(new Set([host]));
  });

  test('passes a CSS-quoted family to FontFace without a second layer of quotes', async () => {
    const { document, started } = realm();
    const loader = createFontLoader({ main: { ...asset, family: '"Custom Family"' } });
    const lease = loader.acquire(document, ['main']);
    await Promise.resolve();
    expect(started[0].family).toBe('Custom Family');
    started[0].complete();
    expect((await lease.ready).get('main')).toBe('ready');
    lease.release();
  });
  test('loads through the Document realm and turns synchronous constructor failure into fallback', async () => {
    const { document } = realm();
    const constructor = vi.spyOn(document.defaultView!, 'FontFace').mockImplementation(() => {
      throw new Error('No font parser');
    });
    const lease = createFontLoader({ main: asset }).acquire(document, ['main']);
    expect((await lease.ready).get('main')).toBe('failed');
    expect(constructor).toHaveBeenCalledOnce();
    lease.release();
  });
});
