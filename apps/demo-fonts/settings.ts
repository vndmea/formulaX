/** Share the two demos' local and CDN configuration while keeping the runtime opt-in in each app. */
export function bindDemoFonts<Faces, Provider, Loader>(
  selector: HTMLSelectElement,
  notice: HTMLAnchorElement,
  baseUrl: string,
  createPack: (options: { resolveUrl: (fileName: string) => string }) => { faces: Faces; provider: Provider },
  createCustomPack: (options: { resolveUrl: (fileName: string) => string }) => { faces: Faces; provider: Provider },
  createLoader: (faces: Faces) => Loader,
) {
  const localBase = new URL(baseUrl, document.baseURI);
  const params = new URLSearchParams(location.search);
  const requestedBase = params.get('fontBase');
  let assets = localBase;
  if (requestedBase) {
    try {
      const url = new URL(requestedBase, localBase);
      if (url.protocol === 'https:' || url.protocol === 'http:') {
        url.pathname = url.pathname.replace(/\/?$/, '/');
        assets = url;
      }
    } catch {
      // An invalid override leaves the demo on the original packaged files.
    }
  }
  notice.href = new URL('OFL.txt', localBase).href;
  const display = params.get('fontDisplay') === 'swap' ? 'swap' as const : 'reserve' as const;
  const externalOptions = { resolveUrl: (fileName: string) => new URL(fileName, assets).href };
  const localOptions = { resolveUrl: (fileName: string) => new URL(fileName, localBase).href };
  const standard = createPack(externalOptions);
  const custom = createCustomPack(localOptions);
  const configured = {
    katex: { provider: standard.provider, loader: createLoader(standard.faces), display },
    custom: { provider: custom.provider, loader: createLoader(custom.faces), display },
  };
  if (params.get('font') === 'system') selector.value = 'system';
  if (params.get('font') === 'custom') selector.value = 'custom';
  return () => {
    if (selector.value === 'system') return undefined;
    return selector.value === 'custom' ? configured.custom : configured.katex;
  };
}
