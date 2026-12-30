import type { FontLease, FontLoader } from '@formulaxjs/formula-editor/browser';
import type { FontAsset, FormulaFontPack } from '@formulaxjs/formula-editor/layout';

type FontStatus = 'ready' | 'failed';

interface LoadedFace {
  readonly url: string;
  refs: number;
  face?: FontFace;
  ready: Promise<FontStatus>;
}

const registries = new WeakMap<Document, Map<string, LoadedFace>>();

function unquoteFamily(family: string): string {
  const name = family.trim();
  if (name.startsWith('"') && name.endsWith('"')) {
    try {
      const decoded: unknown = JSON.parse(name);
      if (typeof decoded === 'string') return decoded;
    } catch {
      // Caller-supplied CSS can quote a family with an apostrophe or backslash.
    }
  }
  return name.replace(/^(['"])(.*)\1$/u, '$2');
}

function descriptorFor(family: string, style: string, weight: string): string {
  const normalizedWeight = weight === 'normal' ? '400' : weight === 'bold' ? '700' : weight;
  return JSON.stringify([unquoteFamily(family).toLowerCase(), style, normalizedWeight]);
}

function unsupportedAsset(asset: FontAsset): boolean {
  return typeof asset.family !== 'string' || !unquoteFamily(asset.family) ||
    !['normal', 'italic'].includes(asset.style) ||
    !Number.isInteger(asset.weight) || asset.weight < 1 || asset.weight > 1000 ||
    typeof asset.url !== 'string' || !asset.url.trim();
}

function assetUrl(document: Document, source: string): string | undefined {
  try {
    const url = new URL(source, document.baseURI);
    if (!['https:', 'http:', 'file:', 'blob:', 'data:'].includes(url.protocol) ||
        url.username || url.password ||
        (url.protocol === 'data:' && !/^data:(?:font\/(?:woff2?|ttf|otf)|application\/(?:font-woff|octet-stream))[;,]/iu.test(url.href))) {
      return undefined;
    }
    url.hash = '';
    return url.href;
  } catch {
    return undefined;
  }
}

function hasHostFace(fonts: FontFaceSet, descriptor: string): boolean {
  let conflict = false;
  fonts.forEach(face => {
    if (descriptorFor(face.family, face.style, face.weight) === descriptor) conflict = true;
  });
  return conflict;
}

function prepare(
  document: Document,
  registry: Map<string, LoadedFace>,
  asset: FontAsset,
  url: string,
  descriptor: string,
): LoadedFace {
  const entry: LoadedFace = { url, refs: 0, ready: Promise.resolve('failed') };
  registry.set(descriptor, entry);
  entry.ready = Promise.resolve().then(async () => {
    try {
      const WindowFontFace = document.defaultView?.FontFace;
      if (!WindowFontFace || !document.fonts) return 'failed';
      const face = await new WindowFontFace(unquoteFamily(asset.family), 'url(' + JSON.stringify(url) + ')', {
        style: asset.style,
        weight: String(asset.weight),
      }).load();
      if (entry.refs <= 0 || registry.get(descriptor) !== entry) return 'failed';
      if (hasHostFace(document.fonts, descriptor)) return 'failed';
      document.fonts.add(face);
      entry.face = face;
      return 'ready';
    } catch {
      return 'failed';
    } finally {
      if (!entry.face && registry.get(descriptor) === entry) registry.delete(descriptor);
    }
  });
  return entry;
}

export function createFontLoader(faces: FormulaFontPack['faces']): FontLoader {
  return {
    acquire(document: Document, faceIds: readonly string[]): FontLease {
      const registry = registries.get(document) ?? new Map<string, LoadedFace>();
      registries.set(document, registry);
      const retained: { descriptor: string; entry: LoadedFace }[] = [];
      const pending = [...new Set(faceIds)].map(async (id): Promise<[string, FontStatus]> => {
        const asset = Object.hasOwn(faces, id) ? faces[id] : undefined;
        if (!asset || unsupportedAsset(asset) || !document.fonts) return [id, 'failed'];
        const url = assetUrl(document, asset.url);
        if (!url) return [id, 'failed'];
        const descriptor = descriptorFor(asset.family, asset.style, String(asset.weight));
        let entry = registry.get(descriptor);
        if (entry && entry.url !== url) {
          if (entry.refs > 0) return [id, 'failed'];
          entry = undefined;
        }
        if (!entry) {
          if (hasHostFace(document.fonts, descriptor)) return [id, 'failed'];
          entry = prepare(document, registry, asset, url, descriptor);
        }
        entry.refs++;
        retained.push({ descriptor, entry });
        return [id, await entry.ready];
      });
      let released = false;
      return {
        ready: Promise.all(pending).then(results => new Map(results)),
        release() {
          if (released) return;
          released = true;
          for (const { descriptor, entry } of retained) {
            entry.refs--;
            if (entry.refs !== 0 || !entry.face) continue;
            document.fonts.delete(entry.face);
            if (registry.get(descriptor) === entry) registry.delete(descriptor);
          }
        },
      };
    },
  };
}
