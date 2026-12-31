# FormulaX performance and package size

These measurements describe a local build of the six FormulaX packages. The scripts print JSON with raw samples and byte counts.

## Reproduce

Start from a clean checkout with no previous build artifacts.

```sh
corepack pnpm install --frozen-lockfile
corepack pnpm build:pages
corepack pnpm exec playwright install chromium
node scripts/benchmark-node.mjs --samples 120 --warmup 30
node scripts/benchmark-browser.mjs --samples 25 --warmup 5
node scripts/measure-bundle-size.mjs
```

`build:pages` also builds the packages. For Node and size measurements alone, run `corepack pnpm build:packages` instead. The browser benchmark serves the generated Pages and core artifacts over loopback. If you build Pages with a custom `PAGES_REPO`, pass the same value as `--repo` to the benchmark.

Measured on 2026-12-31 with Windows 11 Home China (10.0.26300, x64), 11th Gen Intel(R) Core(TM) i7-11800H @ 2.30GHz (16 logical CPUs), 31.8 GiB RAM, and Node.js 22.24.0.
Browser timings use Playwright 1.59.1, headless Chromium 147.0.7727.15, and a 1280 × 900 viewport. Run the benchmarks one at a time to limit contention. Results vary by CPU, browser, fonts, and background load.

## Node.js without a DOM

Each row has 120 samples after 30 discarded warm-up runs. Times are milliseconds per operation. P50 and P95 use the nearest-rank method.

- Simple is `E=mc^2`. Medium is the quadratic formula. Complex combines a definite integral and a 2×2 matrix in aligned LaTeX. The corresponding OMML import uses supported integral, fraction, delimiter, and matrix elements. The long expression contains 32 indexed terms and wraps at 240 CSS px for layout and SVG.
- SVG starts with a parsed formula and includes layout and serialization with deterministic metrics. MathML export starts with LaTeX. Import uses prebuilt presentation markup with annotation shortcuts disabled. OMML inputs are separate, hand-authored XML fixtures.
- Numbering creates a fresh coordinator, synchronizes 50 distinct numbered formulas, reads the snapshot and destroys the coordinator in each sample.

| Sample | Operation | P50 (ms) | P95 (ms) | Mean (ms) |
| --- | --- | ---: | ---: | ---: |
| simple | parse + layout | 0.083 | 0.211 | 0.099 |
| simple | renderSvg | 0.123 | 0.280 | 0.147 |
| simple | toMathML | 0.059 | 0.142 | 0.086 |
| simple | fromMathML | 0.145 | 0.209 | 0.148 |
| simple | fromOmml | 0.128 | 0.246 | 0.146 |
| medium | parse + layout | 0.191 | 0.361 | 0.223 |
| medium | renderSvg | 0.188 | 0.447 | 0.254 |
| medium | toMathML | 0.185 | 0.303 | 0.214 |
| medium | fromMathML | 0.229 | 0.417 | 0.235 |
| medium | fromOmml | 0.142 | 0.232 | 0.147 |
| complex | parse + layout | 0.278 | 0.400 | 0.276 |
| complex | renderSvg | 0.227 | 0.697 | 0.309 |
| complex | toMathML | 0.283 | 0.480 | 0.296 |
| complex | fromMathML | 0.361 | 0.752 | 0.402 |
| complex | fromOmml | 0.116 | 0.240 | 0.139 |
| long | parse + layout | 0.350 | 1.003 | 0.501 |
| long | renderSvg | 1.551 | 2.242 | 1.587 |
| long | toMathML | 0.492 | 0.790 | 0.461 |
| long | fromMathML | 0.289 | 0.860 | 0.418 |
| long | fromOmml | 0.572 | 0.830 | 0.521 |
| 50 distinct formulas | setFormulas | 1.662 | 3.059 | 1.888 |

## Chromium

Each case uses 25 rounds after 5 discarded warm-up rounds. Typing captures 12 observations per round and narrowing captures 7.

- Cold mount uses a fresh browser context and includes importing the editor module, mounting, loading the formula and focusing the editor. Warm mount reuses the loaded module. Both stop after two animation-frame callbacks. Browser startup and blank navigation are outside the interval.
- Read-only timings record synchronous insertion into connected DOM, without a paint wait. Typing uses trusted keyboard events. Narrowing uses trusted pointer movement, waits for resize-driven rendering, and checks that the final formula is taller.
- Host runs use the actual Pages demos. They start with the host already running, import 50 formula widgets, confirm all 50 SVGs exist and wait for the next frame boundary.

| Sample | Observations | P50 (ms) | P95 (ms) | Mean (ms) |
| --- | ---: | ---: | ---: | ---: |
| Cold editor mount | 25 | 51.70 | 57.90 | 52.33 |
| Warm editor mount | 25 | 31.60 | 32.60 | 31.56 |
| Mount one read-only formula | 25 | 1.30 | 2.00 | 1.44 |
| Mount 50 read-only formulas | 25 | 60.10 | 76.80 | 60.58 |
| Continuous typing, per key | 300 | 31.20 | 32.60 | 31.23 |
| Drag narrower with wrapping, per step | 175 | 16.90 | 18.10 | 16.83 |
| CKEditor 5, import and render 50 formulas | 25 | 64.70 | 94.70 | 68.72 |
| Tiptap, import and render 50 formulas | 25 | 36.30 | 46.80 | 37.12 |
| TinyMCE, import and render 50 formulas | 25 | 32.50 | 40.70 | 34.04 |

## Built package sizes

Sizes are in KiB (1 KiB = 1,024 bytes). Raw means the bytes emitted by the build. Esbuild 0.27.7 minifies each JavaScript and CSS file separately. Gzip level 9 and Brotli quality 9 compress those minified files and the unchanged non-code files separately. Each column sums file sizes. Package metadata, installed peer dependencies, or an npm archive use a different measurement.
The runtime rows include the shipped ESM and CommonJS files and any prebuilt browser global. The full `dist/` rows also count source maps and declarations. Consumer tree shaking and cross-package imports are outside the entry measurements.

### With and without fonts

| Runtime artifacts | Files | Raw (KiB) | Minified (KiB) | Gzip (KiB) | Brotli (KiB) |
| --- | ---: | ---: | ---: | ---: | ---: |
| Without `@formulaxjs/fonts` | 47 | 7,083.37 | 3,650.91 | 1,103.89 | 1,015.47 |
| With `@formulaxjs/fonts` and all 20 WOFF2 files | 71 | 7,767.25 | 4,223.46 | 1,413.75 | 1,320.38 |

These totals count both module formats. The without-fonts row is a size comparison; applications still need to install the dependencies listed by the packages they use, including fonts for AI tools.

### Package totals

| Package | Scope | Raw (KiB) | Minified (KiB) | Gzip (KiB) | Brotli (KiB) |
| --- | --- | ---: | ---: | ---: | ---: |
| `@formulaxjs/core` | Runtime JS/CSS | 4,617.75 | 2,682.60 | 811.12 | 747.44 |
| `@formulaxjs/core` | Full `dist/` | 14,201.89 | 12,266.74 | 3,074.48 | 2,775.53 |
| `@formulaxjs/fonts` | Runtime JS/CSS | 430.18 | 318.85 | 55.68 | 51.18 |
| `@formulaxjs/fonts` | Full `dist/` | 1,285.47 | 1,174.14 | 136.89 | 126.68 |
| `@formulaxjs/ckeditor5` | Runtime JS/CSS | 2,308.19 | 876.86 | 258.44 | 235.08 |
| `@formulaxjs/ckeditor5` | Full `dist/` | 13,881.69 | 12,450.35 | 2,732.40 | 1,904.86 |
| `@formulaxjs/tiptap` | Runtime JS/CSS | 56.54 | 33.59 | 11.48 | 11.07 |
| `@formulaxjs/tiptap` | Full `dist/` | 164.25 | 141.30 | 38.24 | 36.81 |
| `@formulaxjs/tinymce` | Runtime JS/CSS | 54.39 | 31.22 | 11.36 | 10.88 |
| `@formulaxjs/tinymce` | Full `dist/` | 152.67 | 129.50 | 37.80 | 36.22 |
| `@formulaxjs/ai-tools` | Runtime JS/CSS | 46.50 | 26.63 | 11.48 | 11.00 |
| `@formulaxjs/ai-tools` | Full `dist/` | 150.39 | 130.53 | 41.56 | 39.87 |

### Core entry points

Each entry has an ESM and a CommonJS row. The entry column is the exported file alone. The same-package column includes that file and the local chunks reached by relative imports, counted once per entry. Sizes in each cell follow raw / minified / gzip / Brotli.

| Entry | Format | Entry file (KiB) | Entry plus local chunks (KiB) |
| --- | --- | ---: | ---: |
| `.` | ESM | 0.97 / 0.99 / 0.43 / 0.39 | 261.11 / 135.85 / 42.28 / 40.37 |
| `.` | CJS | 252.18 / 151.26 / 41.09 / 37.62 | 252.18 / 151.26 / 41.09 / 37.62 |
| `./layout` | ESM | 0.67 / 0.34 / 0.26 / 0.23 | 239.90 / 115.45 / 39.92 / 38.14 |
| `./layout` | CJS | 219.96 / 121.86 / 37.31 / 34.80 | 219.96 / 121.86 / 37.31 / 34.80 |
| `./browser` | ESM | 0.50 / 0.45 / 0.22 / 0.19 | 563.95 / 287.68 / 97.96 / 93.70 |
| `./browser` | CJS | 555.45 / 318.85 / 95.90 / 87.52 | 555.45 / 318.85 / 95.90 / 87.52 |
| `./readonly` | ESM | 0.40 / 0.35 / 0.19 / 0.15 | 431.81 / 219.45 / 73.94 / 70.61 |
| `./readonly` | CJS | 415.34 / 239.30 / 70.99 / 65.33 | 415.34 / 239.30 / 70.99 / 65.33 |
| `./host` | ESM | 36.21 / 20.44 / 7.80 / 7.36 | 801.70 / 435.55 / 146.19 / 137.85 |
| `./host` | CJS | 792.69 / 472.09 / 143.33 / 129.46 | 792.69 / 472.09 / 143.33 / 129.46 |
| `./numbering` | ESM | 12.95 / 6.05 / 2.68 / 2.54 | 225.08 / 117.76 / 37.17 / 35.36 |
| `./numbering` | CJS | 215.21 / 129.84 / 35.50 / 32.95 | 215.21 / 129.84 / 35.50 / 32.95 |
| `./numbering/core` | ESM | 0.31 / 0.27 / 0.16 / 0.13 | 212.44 / 111.99 / 34.64 / 32.95 |
| `./numbering/core` | CJS | 202.49 / 123.71 / 33.05 / 30.66 | 202.49 / 123.71 / 33.05 / 30.66 |
| `./svg` | ESM | 18.35 / 9.85 / 4.18 / 4.02 | 263.13 / 127.88 / 45.36 / 43.34 |
| `./svg` | CJS | 243.01 / 134.82 / 42.04 / 39.29 | 243.01 / 134.82 / 42.04 / 39.29 |
| `./mathml` | ESM | 0.35 / 0.31 / 0.18 / 0.16 | 291.52 / 155.08 / 50.15 / 47.80 |
| `./mathml` | CJS | 277.61 / 170.55 / 47.75 / 44.09 | 277.61 / 170.55 / 47.75 / 44.09 |
| `./toolbar` | ESM | 0.64 / 0.60 / 0.25 / 0.22 | 622.40 / 342.00 / 112.23 / 105.36 |
| `./toolbar` | CJS | 605.98 / 365.06 / 109.12 / 99.55 | 605.98 / 365.06 / 109.12 / 99.55 |

### Optional font assets

Precomputed metrics are included in the font package JavaScript. WOFF2 files are already compressed, so their raw sizes are the normal payload. Single-file sizes range from 3.54 KiB to 27.42 KiB.

| Artifact | Raw (KiB) | Minified (KiB) | Gzip (KiB) | Brotli (KiB) |
| --- | ---: | ---: | ---: | ---: |
| Font JavaScript and metrics | 430.18 | 318.85 | 55.68 | 51.18 |
| All 20 WOFF2 files | 253.70 | 253.70 | 254.18 | 253.74 |
| `KaTeX_AMS-Regular.woff2` | 27.42 | 27.42 | 27.45 | 27.40 |
| `KaTeX_Caligraphic-Bold.woff2` | 6.75 | 6.75 | 6.77 | 6.75 |
| `KaTeX_Caligraphic-Regular.woff2` | 6.75 | 6.75 | 6.77 | 6.75 |
| `KaTeX_Fraktur-Bold.woff2` | 11.08 | 11.08 | 11.10 | 11.09 |
| `KaTeX_Fraktur-Regular.woff2` | 11.05 | 11.05 | 11.07 | 11.05 |
| `KaTeX_Main-Bold.woff2` | 24.73 | 24.73 | 24.76 | 24.73 |
| `KaTeX_Main-BoldItalic.woff2` | 16.39 | 16.39 | 16.41 | 16.39 |
| `KaTeX_Main-Italic.woff2` | 16.59 | 16.59 | 16.62 | 16.59 |
| `KaTeX_Main-Regular.woff2` | 25.66 | 25.66 | 25.68 | 25.66 |
| `KaTeX_Math-BoldItalic.woff2` | 16.02 | 16.02 | 16.04 | 16.01 |
| `KaTeX_Math-Italic.woff2` | 16.05 | 16.05 | 16.08 | 16.06 |
| `KaTeX_SansSerif-Bold.woff2` | 11.93 | 11.93 | 11.95 | 11.93 |
| `KaTeX_SansSerif-Italic.woff2` | 11.75 | 11.75 | 11.77 | 11.75 |
| `KaTeX_SansSerif-Regular.woff2` | 10.10 | 10.10 | 10.12 | 10.11 |
| `KaTeX_Script-Regular.woff2` | 9.42 | 9.42 | 9.44 | 9.42 |
| `KaTeX_Size1-Regular.woff2` | 5.34 | 5.34 | 5.36 | 5.34 |
| `KaTeX_Size2-Regular.woff2` | 5.09 | 5.09 | 5.11 | 5.09 |
| `KaTeX_Size3-Regular.woff2` | 3.54 | 3.54 | 3.56 | 3.54 |
| `KaTeX_Size4-Regular.woff2` | 4.81 | 4.81 | 4.83 | 4.82 |
| `KaTeX_Typewriter-Regular.woff2` | 13.25 | 13.25 | 13.27 | 13.25 |
