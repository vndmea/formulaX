# FormulaX AI tools

`@formulaxjs/ai-tools` requires a maintained Node.js release satisfying `>=22.24.0 <23 || >=24.24.0 <25 || >=26.15.0`. [Security policy](../../SECURITY.md) It validates FormulaX LaTeX, creates an SVG preview and analyzes formula numbering. These operations run locally without a browser or network access.

## Use from the repository

From the repository root after installing the workspace dependencies:

```sh
corepack pnpm build:packages
printf '%s\n' '{"latex":"\\frac{a}{b}","display":"block","maxWidth":320}' \
  | node packages/ai-tools/dist/cli.js render_formula_svg
```

PowerShell passes the same JSON on standard input:

```powershell
'{"latex":"\\frac{a}{b}","display":"block","maxWidth":320}' |
  node packages/ai-tools/dist/cli.js render_formula_svg
```

The package provides the `formulax-ai` bin when installed in a Node project. Use `--help` for command names. These examples use the local build.

## Programmatic API

```ts
import { analyzeNumbering, renderFormulaSvg, validateLatex } from '@formulaxjs/ai-tools';

const latex = String.raw`\frac{a}{b}`;
const validation = validateLatex({ latex });
const preview = renderFormulaSvg({ latex, display: 'block', maxWidth: 320 });
const numbering = analyzeNumbering({
  formulas: [{ id: 'fx_ab12', latex, display: 'block' }],
  references: [{ targetId: 'fx_ab12' }],
});
```

Each tool accepts a JSON object containing only its documented fields. Omit optional fields to use defaults.

| CLI / MCP tool | Input | Successful result |
| --- | --- | --- |
| `validate_latex` | `latex: string`, optional `display: "inline" \| "block"`, default `"inline"` | `ok: true`, `normalizedLatex`, `display`, `environment` (top-level multiline environment or `null`), `diagnostics: []` |
| `render_formula_svg` | Same as validation, optional `maxWidth` from 16 to 4096 CSS px | `ok: true`, `svg`, `width`, `height` above the reference baseline, `depth` below it, `diagnostics: []` |
| `analyze_numbering` | `formulas` with `id`, `latex`, `display`, optional `numbered`; optional `references` with `targetId`, `startNumber` (default 1), `mode: "formula" \| "rows"` (default `"formula"`) | `ok: true`, `entries`, `nextNumber`, `references` and `diagnostics` |

Each reference contains `targetId`, `status` and `label`. A label is available only for `resolved` references. Other statuses are `invalid-id`, `duplicate-id`, `missing`, `invalid-latex` and `unlabeled`. An analysis can succeed with diagnostics for individual formulas or references. The numbering core keeps its existing behavior for explicit tags, disabled numbering and overflow.

The SVG returns a complete preview with default size 24 CSS px. Its viewBox height is `height + depth`. With no width specified, the renderer skips automatic wrapping. A single unbreakable term may extend beyond `maxWidth`. Only the required, verified KaTeX WOFF2 faces are embedded. Glyphs outside those fonts use a system fallback and can look different across viewers. Persist the LaTeX plus applicable host metadata. [Storage decision](../../docs/adr/0002-latex-only-formula-storage.md)

## CLI and MCP

The CLI tool commands consume a single UTF-8 JSON object from stdin and emit one JSON line. Exit `0` means the tool finished, `2` means input, LaTeX or resource-limit error, and `1` means execution timeout or an internal failure. Programmatic and CLI failures have `ok: false`, `error: { code, message }` and `diagnostics`. Diagnostic positions are zero-based UTF-16 offsets in the original LaTeX.

Configure a local MCP stdio client with `node` as the command and the following arguments:

```json
{
  "command": "node",
  "args": ["/absolute/path/to/formulaX/packages/ai-tools/dist/cli.js", "mcp"]
}
```

The server negotiates MCP `2025-11-25` and offers the three tools above. Stdout carries individual UTF-8 JSON-RPC messages separated by LF. Client input accepts LF or CRLF. Finish initialization with `notifications/initialized` before listing or calling tools. Successful calls return `structuredContent` and equivalent JSON in a text content block. Known tool failures have `isError: true`. The client can send `notifications/cancelled` with `params.requestId` for ongoing tool work. [MCP lifecycle](https://modelcontextprotocol.io/specification/2025-11-25/basic/lifecycle)

CLI input and each MCP frame accept at most 256 KiB of UTF-8. Individual LaTeX strings accept 8 KiB. Numbering accepts up to 256 formulas, 512 references and 128 KiB total LaTeX. The diagnostic list holds up to 128 entries, including an omission count when truncated. Previews are at most 1 MiB, and successful MCP responses are at most 4 MiB. CLI and MCP calculations run one at a time with a three-second execution limit and up to eight queued requests. The synchronous programmatic API uses static size limits.

FormulaX code is [MIT licensed](LICENSE). The bundled previews embed original font byte sequences distributed by the formula-fonts package under [OFL 1.1](../formula-fonts/fonts/OFL.txt), with [notices](../formula-fonts/fonts/NOTICE.txt).
