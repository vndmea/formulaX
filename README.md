# FormulaX

[简体中文](README.zh-CN.md)

FormulaX edits LaTeX formulas in the browser. It supports standalone editing and integrations for CKEditor 5, Tiptap, and TinyMCE. The same document can keep inline formulas, numbered blocks, and links to formulas while storing LaTeX as the source.

## Run from source

Use an up-to-date Node.js release that meets `>=22.24.0 <23 || >=24.24.0 <25 || >=26.15.0`. Install dependencies with the workspace's pinned pnpm version. On Node versions that do not bundle Corepack, install Corepack separately for the repository commands. [Security policy](SECURITY.md)

```sh
corepack pnpm install --frozen-lockfile
corepack pnpm build:packages
corepack pnpm dev
```

Open the URL printed by Vite to try [Playground](apps/playground). The [CKEditor 5](apps/host-ckeditor5-demo), [Tiptap](apps/host-tiptap-demo), and [TinyMCE](apps/host-tinymce-demo) examples are also available in the local Pages build. Run `corepack pnpm build:pages` to generate the Hub and four demos in `.pages-dist`. Serve that directory under the build's repository prefix, `/formulaX/` by default. These instructions use this checkout's packages. To consume an individual build from another project, use the selected package README.

## Choose a package

| Package | Use |
| --- | --- |
| [`@formulaxjs/core`](packages/core/README.md) | Core LaTeX parsing, layout, standalone editing, read-only rendering, and host utilities. |
| [`@formulaxjs/fonts`](packages/fonts/README.md) | Optional precomputed KaTeX font metrics, WOFF2 files, and a browser loader. |
| [`@formulaxjs/ckeditor5`](packages/ckeditor5/README.md) | CKEditor 5 formulas and references. |
| [`@formulaxjs/tiptap`](packages/tiptap/README.md) | Tiptap formulas and references. |
| [`@formulaxjs/tinymce`](packages/tinymce/README.md) | TinyMCE formulas and references in iframe or inline editors. |
| [`@formulaxjs/ai-tools`](packages/ai-tools/README.md) | Node.js CLI, stdio MCP server, and TypeScript calls for validation, SVG previews, and numbering analysis. |

The [`@formulaxjs/core` entry point table](packages/core/README.md#entry-points) separates browser operations from the DOM-free parser, layout, numbering core, static SVG output, and [MathML import and export](packages/core/README.md#mathml-and-office-clipboard).

## Integrate FormulaX

- Use the [custom host guide](docs/guides/custom-host-integration.md) for Slate, Lexical, Quill, or another editor.
- Follow the [Agent Skill](skills/formulax/SKILL.md) for automated integration and tool calls.
- Persist LaTeX as the formula content. Host records can carry formula IDs, display mode, numbering flags, and reference targets. The SVG is generated on demand. [Storage decision](docs/adr/0002-latex-only-formula-storage.md)

## Performance & Bundle Size

| Measurement | Result |
| --- | ---: |
| Editor mount, cold / warm (P50) | 51.70 / 31.60 ms |
| Mount 50 read-only formulas (P50) | 60.10 ms |
| Package runtime, Brotli, without fonts | 1,015.47 KiB |
| Package runtime, Brotli, with fonts | 1,320.38 KiB |

Measured on Windows with headless Chromium. Package results count both ESM and CommonJS. [Benchmark report](docs/benchmarks.md)

FormulaX source uses the [MIT license](LICENSE). The bundled KaTeX fonts use [SIL Open Font License 1.1](packages/fonts/fonts/OFL.txt); see the [font notices](packages/fonts/fonts/NOTICE.txt).
