# FormulaX math fonts

Build from the workspace with `corepack pnpm build:packages`. For a separate project, run `corepack pnpm pack` in the built formula-editor and formula-fonts packages, then install both archives from the same checkout.

This optional package supplies a table-driven provider, original KaTeX v0.19.1 WOFF2 files, and a browser loader. Importing the root performs no I/O. The browser loader fetches faces requested by layout and shares identical face loads within a document until the last lease is released.

```ts
import { createKaTeXFontPack } from '@formulaxjs/formula-fonts';
import { createFontLoader } from '@formulaxjs/formula-fonts/browser';

const pack = createKaTeXFontPack({
  resolveUrl: fileName => new URL(fileName, 'https://static.example.com/math-fonts/').href,
});
const loader = createFontLoader(pack.faces);
```

Pass the pack and loader to the FormulaX browser or readonly font options. For deterministic layout in Node, pass the pack provider to `@formulaxjs/formula-editor/layout` and omit the loader. Font URLs can point to your own server. Keep the served files byte-for-byte consistent with the metrics. The same-document loader checks conflicts between live requests for the same CSS face descriptor. Asset hashes are verified by the build tooling.

## Custom fonts

Prepare a JSON source manifest with schema `1`, a version, and face definitions. Each face specifies `id`, a relative `path`, CSS `family`, `style`, numeric `weight`, `license`, and `roles`. To compile a subset, give `codePoints` as decimal Unicode scalars. Optional `routes` list a `role` and ordered `faces`, with optional `mathFamily`, `textFamily`, `displayMode`, `sizeLevel`, and literal `aliases`. An alias must map to a sequence covered by one declared face. Explicit aliases are required for private-use glyphs. [KaTeX example](fonts/katex-source.json)

```sh
python -m pip install fonttools==4.63.0 Brotli==1.2.1
python tools/compile-metrics.py --manifest your-fonts.json --out compiled-metrics.json
python tools/compile-metrics.py --manifest your-fonts.json --out compiled-metrics.json --check
```

Pass the resulting JSON to `createFontPack(manifest, { resolveUrl, namespace })`. Provide a unique namespace when installing packs with different bytes under the same family in one document. The compiler reads static TrueType or OpenType outlines, including WOFF2. It uses per-scalar advances and outline bounds. Unsupported glyphs and unsupported multi-scalar shaping sequences use FormulaX's ordinary font fallback.

KaTeX font copyright, Reserved Font Names, and distribution terms are in [notices](fonts/NOTICE.txt) and [OFL 1.1](fonts/OFL.txt). The package's own code is distributed under [MIT](LICENSE).
