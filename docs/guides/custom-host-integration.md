# Integrate FormulaX in a custom editor

[FormulaX](../../README.md) · [简体中文](../../README.zh-CN.md)

FormulaX supplies a LaTeX dialog, a read-only renderer, and a numbering coordinator. The host editor owns the document, selection, undo history, and save format. These examples keep the formula's ID and editable LaTeX in the host model. The generated SVG lives in a transient view.

## FormulaX contract

1. Open `openHostModal({ document, initialLatex, trigger })` from `@formulaxjs/core/host` for a simple LaTeX edit. It returns a string or `null`. For numbering also pass the display mode to `openHostNumberedModal`, which returns `{ latex, numbered }` or `null`. For repeated edits, make one `createHostDialogs()` per editor and call `destroy()` when it unmounts. The shared example uses `dialogs.editNumbered(input)`.
2. Keep a reference to the selection or target before opening a dialog. Confirm that it is still valid before applying the result inside the host's update operation. Preserve the ID for an edited formula. For an inserted formula, call `createId({ display, existingIds }, generateId?)` with the current model's ID set. The optional generator must return a legal unique string synchronously. FormulaX falls back to its default allocator when the custom result is unusable.
3. Mount `mountReadonly(latex, { container, display })` from `/readonly` on a dedicated view element. Handle a failed render, update or replace the view when the formula changes, and call `destroy()` when the node goes away. The separate synchronous `render` takes `{ document, metrics, ... }` and returns a detached element on success.
4. Rebuild `createNumberingCoordinator().setFormulas(...)` from the model's document order. Include each mounted formula's `element` for scroll and highlight behavior. For a reference, persist the target ID and call `mountRef(span, targetId, coordinator)` from `/numbering`. Its label follows the coordinator, including when an edit or reorder changes numbering. Release the reference binding and coordinator when the host unmounts. The shared example traverses registered anchors in document order after each host update, and connects a reference to the first numbered block.
5. For JSON, use `codec.serialize(record)` and validate on reopen with `codec.deserialize(payload)`. For HTML, write the codec's attributes and its plain LaTeX fallback text to the supplied element. The formal input comes from `data-latex`. Reserve SVG for a transient preview. Normalize supported MathML or Word OMML to LaTeX before saving. [MathML API](../../packages/core/README.md#mathml-and-office-clipboard) · [Storage decision](../adr/0002-latex-only-formula-storage.md)

### HTML exchange

The default format uses `formulax`. Extensions can declare a finite metadata vocabulary and a format name. The following example writes both through the shared codec. A reader without the custom configuration still reads the standard formula fields from HTML.

```ts
import { createHostCodec } from '@formulaxjs/core/host';

const standard = createHostCodec();
const lesson = createHostCodec({
  metadata: { source: ['lesson', 'worksheet'] },
  formats: ['lesson'],
  serialize: ({ meta }) => ({ format: 'lesson', meta }),
});
const record = { id: 'lesson_1', latex: 'x+1', display: 'block', numbered: true } as const;
const defaultData = standard.serialize(record);
const lessonRecord = { ...record, meta: { source: 'lesson' } };
const lessonData = lesson.serialize(lessonRecord);
const restored = lesson.deserialize(lessonData);

const encoded = lesson.encodeHtml(lessonRecord);
const element = document.createElement(encoded.tag);
for (const [name, value] of Object.entries(encoded.attributes)) element.setAttribute(name, value);
element.textContent = encoded.text;
const decoded = lesson.decodeHtml(element.localName, {
  get: name => element.getAttribute(name),
});
const standardDecoded = standard.decodeHtml(element.localName, {
  get: name => element.getAttribute(name),
});
```

## Run the three examples

The runnable project is in [examples/custom-host](examples/custom-host). Use Node.js 22.24.0 or later in the Node 22 line for this example, and use the package versions below. [Supported Node.js lines](../../SECURITY.md) Copy its files to an empty directory outside the FormulaX repository. Build FormulaX, then pack `packages/core` and place its archive beside those files.

From the FormulaX repository root:

```sh
corepack pnpm install --frozen-lockfile
corepack pnpm build:packages
cd packages/core
corepack pnpm pack
```

From the isolated example directory:

```sh
npm init -y
npm pkg set type=module
npm install --save-exact slate@0.148.6 slate-react@0.148.2 lexical@0.54.0 @lexical/react@0.54.0 quill@2.0.3 react@19.2.0 react-dom@19.2.0 ./formulaxjs-core-0.1.0.tgz
npm install --save-dev --save-exact typescript@5.8.3 vite@6.3.5 @types/react@19.2.0 @types/react-dom@19.2.0
npx --no-install tsc -p tsconfig.json
npx --no-install vite
```

Open the printed local URL and choose a host. Insert an inline and a numbered block formula, confirm each dialog, and click **Reference first numbered block**. Activate the reference to jump to the block. Use **Edit formula** to change an existing formula and test **Cancel** without changing it. Click **Save JSON**, copy the text, reload the same page, paste the JSON, and click **Restore JSON**. You can delete and re-edit a restored formula. **Destroy editor** releases the formula views, reference binding, and dialogs.

The document-format readers in these minimal examples accept the examples' own model shapes. Integrate the same record checks with the full node schema and clipboard rules of the consuming editor.

| Host | Complete adapter | Model and lifecycle |
| --- | --- | --- |
| Slate 0.148.6 and Slate React 0.148.2 | [slate.tsx](examples/custom-host/slate.tsx) | The void element holds an empty text child. The display mode chooses block or inline. Tracked ranges and paths survive ordinary edits while the dialog is open. Confirmed edits use a Slate transform. |
| Lexical 0.54.0 | [lexical.tsx](examples/custom-host/lexical.tsx) | A registered `DecoratorNode` owns the serialized formula envelope. The edit captures the key and resolves it again inside `editor.update`. React mounts and releases the view. |
| Quill 2.0.3 | [quill.ts](examples/custom-host/quill.ts) | Separate inline and block blots serialize the same formula envelope. The adapter uses `insertEmbed` for insertion and a single Delta for replacement. The view is released when the blot is removed. |

All three use [the shared FormulaX integration](examples/custom-host/shared.ts). [main.ts](examples/custom-host/main.ts) wires controls and [index.html](examples/custom-host/index.html) provides the page. The host APIs are documented by [Slate](https://docs.slatejs.org/api/nodes/element), [Lexical](https://lexical.dev/docs/concepts/nodes), and [Quill](https://quilljs.com/docs/api).
