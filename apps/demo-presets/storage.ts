type DemoMethod = 'GET' | 'PUT';

/** An in-page HTTP transport for the static demos. It keeps data until the page reloads. */
export function createDemoPresetApi(delay = 400): {
  request: typeof fetch;
  failNext(method: DemoMethod): void;
} {
  let snapshot: string | undefined;
  const failures = new Set<DemoMethod>();

  const request: typeof fetch = async (input, init) => {
    const source = input instanceof Request ? input : undefined;
    const method = init?.method ?? source?.method ?? 'GET';
    const signal = init?.signal ?? source?.signal;
    await wait(delay, signal);
    if (method !== 'GET' && method !== 'PUT') return new Response(null, { status: 405 });
    if (failures.delete(method)) return new Response(null, { status: 503 });
    if (method === 'GET') {
      return snapshot === undefined
        ? new Response(null, { status: 404 })
        : new Response(snapshot, { headers: { 'Content-Type': 'application/json' } });
    }
    const body = init?.body ?? (source && await source.text());
    if (typeof body !== 'string') return new Response(null, { status: 400 });
    snapshot = body;
    return new Response(null, { status: 204 });
  };

  return { request, failNext: method => { failures.add(method); } };
}

function wait(delay: number, signal?: AbortSignal | null): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(signal.reason);
      return;
    }
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', abort);
      resolve();
    }, delay);
    function abort(): void {
      clearTimeout(timer);
      reject(signal?.reason);
    }
    signal?.addEventListener('abort', abort, { once: true });
  });
}
