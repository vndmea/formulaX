# FormulaX formula editor

`@formulaxjs/core` provides LaTeX parsing, a browser editor, read-only rendering, and host integration primitives. Build from this checkout with `corepack pnpm build:packages`. In another project, install a matching packed build with `npm install ./formulaxjs-core-0.1.0.tgz`. Create the archive by running `corepack pnpm pack` in this package after the build.

## Entry points

| Import | Environment | Main exports |
| --- | --- | --- |
| `@formulaxjs/core` | DOM-free | `parseLatex`, `serializeFormulaDoc`, `createKernelSession` |
| `@formulaxjs/core/layout` | DOM-free | `layoutFormula`, font provider and geometry types |
| `@formulaxjs/core/svg` | DOM-free | `renderSvg` for an already parsed formula |
| `@formulaxjs/core/mathml` | DOM-free | `toMathML`, `fromMathML`, `fromOmml` and `importMathMarkup` |
| `@formulaxjs/core/numbering/core` | DOM-free | `computeFormulaNumbering`, `inspectFormulaNumbering` |
| `@formulaxjs/core/browser` | Browser | `createFormulaEditor` |
| `@formulaxjs/core/readonly` | Browser | `mountReadonly` and synchronous `render` with a supplied document and metrics |
| `@formulaxjs/core/toolbar` | Browser | `createToolbar` and toolbar configuration |
| `@formulaxjs/core/numbering` | Browser | `createNumberingCoordinator` and `mountRef` |
| `@formulaxjs/core/host` | Browser integration | `createHostDialogs`, `openHostModal`, `openHostNumberedModal`, `createId`, and `createHostCodec` |

## Standalone editor

Pass a mounted element to the editor. Check the results of loading and saving before writing to your application. Destroy the editor when its container is removed.

```ts
import { createFormulaEditor } from '@formulaxjs/core/browser';
import { createToolbar } from '@formulaxjs/core/toolbar';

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
import { toMathML, importMathMarkup } from '@formulaxjs/core/mathml';

const presentation = toMathML('x^2', { annotation: false });
if (presentation.ok) {
  const imported = importMathMarkup(presentation.mathml);
  if (imported.ok) console.log(imported.latex);
}
```

Use `mathml: true` on `createFormulaEditor` or `mountReadonly` to add native MathML for assistive technology. For synchronous `render`, append the successful result's SVG `element` and optional `mathmlElement` together. In the editor, `clipboardMathML: true` adds Presentation MathML in the HTML clipboard format for a complete math selection. The LaTeX text format is still available. Pasting MathML or OMML requires the source application and browser to expose a supported XML or HTML representation. Word or WPS clipboard behavior varies by version, operating system, and browser. The supported interchange depends on the markup available to FormulaX. [Microsoft 365 MathML support](https://learn.microsoft.com/en-us/office/math/mathml)

Store the LaTeX as the source of truth. See the [security policy](../../SECURITY.md) for XML limits and application sanitization.

For new rich-text hosts, the [custom host guide](../../docs/guides/custom-host-integration.md) covers editing modals, stable IDs, serialization, and reference bindings. Persist the LaTeX source. Geometry, SVG, and editor state are derived. Optional precomputed metrics and browser font loading are available in [`@formulaxjs/fonts`](../fonts/README.md).

[MIT license](../../LICENSE)
