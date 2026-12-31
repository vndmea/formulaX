import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { createKaTeXFontPack } from '@formulaxjs/formula-fonts';

interface ManifestFace {
  readonly fileName: string;
  readonly bytes: number;
  readonly sha256: string;
}

function loadFonts() {
  const find = createRequire(import.meta.url);
  const manifest = find('@formulaxjs/formula-fonts/fonts/manifest.json') as {
    readonly faces: readonly ManifestFace[];
  };
  const files = new Map(manifest.faces.map(face => [face.fileName, face]));
  const pack = createKaTeXFontPack({ resolveUrl: (fileName) => fileName });
  const encoded = new Map<string, string>();
  return {
    fontProvider: pack.provider,
    resolveFont(faceId: string) {
      const face = pack.faces[faceId];
      const asset = face && files.get(face.url);
      if (!asset || !/^KaTeX_[A-Za-z0-9-]+\.woff2$/u.test(asset.fileName)) {
        throw new Error('Missing KaTeX asset.');
      }
      let base64 = encoded.get(asset.fileName);
      if (base64 === undefined) {
        const path = find.resolve('@formulaxjs/formula-fonts/fonts/' + asset.fileName);
        const data = readFileSync(path);
        if (data.length !== asset.bytes || createHash('sha256').update(data).digest('hex') !== asset.sha256) {
          throw new Error('Unexpected KaTeX asset bytes.');
        }
        base64 = data.toString('base64');
        encoded.set(asset.fileName, base64);
      }
      return { family: face.family, style: face.style, weight: face.weight, base64 };
    },
  };
}

let fonts: ReturnType<typeof loadFonts> | undefined;

export function staticFonts(): ReturnType<typeof loadFonts> {
  return fonts ??= loadFonts();
}
