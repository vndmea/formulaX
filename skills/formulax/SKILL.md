---
name: formulax
description: Integrate FormulaX LaTeX editing and rendering into browser hosts, persist formulas and references safely, or validate and preview formulas with the Node.js CLI and MCP server.
---

# FormulaX integration

1. Confirm which packages and entry points are available in the consuming project. Build this checkout with `corepack pnpm install --frozen-lockfile` and `corepack pnpm build:packages`. Use matching build artifacts when testing across projects.
2. For browser editing, start with `createFormulaEditor` from `@formulaxjs/core/browser`. Use `createToolbar` from `/toolbar` for the default toolbar and `mountReadonly` from `/readonly` for rendered previews. Check `ok` before consuming results and call `destroy` from the host's unmount handler.
3. For Node, use the package root to parse and serialize, `/layout` for geometry, `/numbering/core` for document numbering, and `/svg` or `@formulaxjs/ai-tools` for static SVG. These paths do not require browser globals. Use `/mathml` for bounded Presentation MathML export and MathML or OMML import. Optional `mathml: true` renders an assistive MathML tree, and `clipboardMathML: true` adds a rich copy format in the editor. Persist LaTeX and review [the security policy](../../SECURITY.md) for Node and XML limits. Browser font loading belongs to `@formulaxjs/fonts/browser`.

## Choose a host

- [CKEditor 5](../../packages/ckeditor5/README.md) uses the `FormulaX` plugin and its formula and reference toolbar items.
- [Tiptap](../../packages/tiptap/README.md) uses `FormulaXTiptap.configure(...)` and the `openFormulaX` and `insertFormulaXReference` commands.
- [TinyMCE](../../packages/tinymce/README.md) uses `registerFormulaXTinyMCE` before initializing the editor.
- For Slate, Lexical, Quill, or another host, use [the custom host guide](../../docs/guides/custom-host-integration.md). Keep editing transactions in the host. Use one `createHostDialogs()` instance for repeated edits and close it on unmount.

## Store and restore a document

Persist LaTeX as the formula content. Save host metadata such as stable IDs, display mode, numbering, and reference targets separately from rendering. Restore the saved formula before deciding whether an edit replaces a formula or inserts a new one. A cancelled dialog ends without a document update. Keep the ID when replacing an existing formula. Allocate new IDs against the document's IDs with `createId` and optional synchronous `generateId`. Use `createHostCodec` for the allowed structured metadata and HTML exchange. For HTML, set the codec's attributes and fallback text through DOM APIs; keep `data-latex` as the source and plain text for no-script readers. [Storage decision](../../docs/adr/0002-latex-only-formula-storage.md)

For clipboard exchange with Word or WPS, check whether the browser exposes supported MathML or OMML. Save the converted LaTeX. [Office clipboard details](../../packages/core/README.md#mathml-and-office-clipboard)

## Tool calls and troubleshooting

Run `formulax-ai validate_latex`, `formulax-ai render_formula_svg`, or `formulax-ai analyze_numbering` with one JSON object on stdin. Start MCP with `formulax-ai mcp` over stdio. Use the [AI tools README](../../packages/ai-tools/README.md) for the built entry point, MCP initialization, and input and output examples. Treat diagnostics and reference status as tool results. A generated SVG is a preview.

If an import fails, check the first LaTeX diagnostic and the source offset. Check the host's model selection and edit permissions before calling a command. If numbering or jump links are wrong, check model order, duplicate IDs, and whether each bound element is still attached to the same document. If the Node process asks for a DOM, audit the import path for a browser entry point. If glyphs fall back unexpectedly, test the [font provider and asset URLs](../../packages/fonts/README.md) against the files served by the host.
