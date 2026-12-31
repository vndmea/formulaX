# FormulaX formula editor

`@formulaxjs/formula-editor` provides LaTeX parsing, a browser editor, read-only rendering, and host integration primitives. Build from this checkout with `corepack pnpm build:packages`. In another project, install a matching packed build with `npm install ./formulaxjs-formula-editor-0.1.0.tgz`. Create the archive by running `corepack pnpm pack` in this package after the build.

## Entry points

| Import | Environment | Main exports |
| --- | --- | --- |
| `@formulaxjs/formula-editor` | DOM-free | `parseLatex`, `serializeFormulaDoc`, `createKernelSession` |
| `@formulaxjs/formula-editor/layout` | DOM-free | `layoutFormula`, font provider and geometry types |
| `@formulaxjs/formula-editor/svg` | DOM-free | `renderSvg` for an already parsed formula |
| `@formulaxjs/formula-editor/mathml` | DOM-free | `toMathML`, `fromMathML`, `fromOmml` and `importMathMarkup` |
| `@formulaxjs/formula-editor/numbering/core` | DOM-free | `computeFormulaNumbering`, `inspectFormulaNumbering` |
| `@formulaxjs/formula-editor/browser` | Browser | `createFormulaEditor` |
| `@formulaxjs/formula-editor/readonly` | Browser | `mountReadonly` and synchronous `render` with a supplied document and metrics |
| `@formulaxjs/formula-editor/toolbar` | Browser | `createToolbar` and toolbar configuration |
| `@formulaxjs/formula-editor/numbering` | Browser | `createNumberingCoordinator` and `mountRef` |
| `@formulaxjs/formula-editor/host` | Browser integration | `createHostDialogs`, `openHostModal`, `openHostNumberedModal`, `createId`, and `createHostCodec` |

## Standalone editor

Pass a mounted element to the editor. Check the results of loading and saving before writing to your application. Destroy the editor when its container is removed.

```ts
import { createFormulaEditor } from '@formulaxjs/formula-editor/browser';
import { createToolbar } from '@formulaxjs/formula-editor/toolbar';

const container = document.querySelector<HTMLElement>('#formula')!;
const editor = createFormulaEditor({ el: container, plugins: [createToolbar()] });
const loaded = editor.loadLatex('x+1');
if (loaded.ok) {
  const saved = editor.save();
  if (saved.ok) console.log(saved.latex);
}
// In the host's unmount handler:
// editor.destroy();
```

For a preview, call `mountReadonly(latex, { container, display: 'block' })` on a dedicated element. When the result is successful, use its `update` method to replace LaTeX and `destroy` when the preview is removed.

## MathML and Office clipboard

```ts
import { toMathML, importMathMarkup } from '@formulaxjs/formula-editor/mathml';

const presentation = toMathML('x^2', { annotation: false });
if (presentation.ok) {
  const imported = importMathMarkup(presentation.mathml);
  if (imported.ok) console.log(imported.latex);
}
```

Use `mathml: true` on `createFormulaEditor` or `mountReadonly` to add native MathML for assistive technology. For synchronous `render`, append the successful result's SVG `element` and optional `mathmlElement` together. In the editor, `clipboardMathML: true` adds Presentation MathML in the HTML clipboard format for a complete math selection. The LaTeX text format is still available. Pasting MathML or OMML requires the source application and browser to expose a supported XML or HTML representation. Office clipboard support varies by version and platform. [Microsoft 365 MathML support](https://learn.microsoft.com/en-us/office/math/mathml)

Store the LaTeX as the source of truth. See the [security policy](../../SECURITY.md) for XML limits and application sanitization.

For new rich-text hosts, the [custom host guide](../../docs/guides/custom-host-integration.md) covers editing modals, stable IDs, serialization, and reference bindings. Persist the LaTeX source. Geometry, SVG, and editor state are derived. Optional precomputed metrics and browser font loading are available in [`@formulaxjs/formula-fonts`](../formula-fonts/README.md).

[MIT license](../../LICENSE)
