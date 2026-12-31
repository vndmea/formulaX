# FormulaX for CKEditor 5

`@formulaxjs/ckeditor5` adds inline formulas, numbered blocks, and formula references. The peer range is CKEditor 5 versions 42 through 48. The workspace demo uses `ckeditor5@46.1.1`. Build this checkout with `corepack pnpm build:packages`. For a separate project, pack the adapter and the formula-editor dependency from the same checkout, then install both local archives with the demo's peer version.

```sh
npm install ckeditor5@46.1.1 ./formulaxjs-formula-editor-0.1.0.tgz ./formulaxjs-ckeditor5-0.0.1.tgz
```

```ts
import { ClassicEditor, Essentials, Paragraph, type EditorConfig } from 'ckeditor5';
import 'ckeditor5/ckeditor5.css';
import {
  FormulaX, DEFAULT_BUTTON_NAME, DEFAULT_REFERENCE_BUTTON_NAME, type CKEditorOptions,
} from '@formulaxjs/ckeditor5';

const config = {
  licenseKey: 'GPL', // For applications using CKEditor 5 under the GPL.
  plugins: [Essentials, Paragraph, FormulaX],
  toolbar: [DEFAULT_BUTTON_NAME, DEFAULT_REFERENCE_BUTTON_NAME],
  formulaX: {
    modal: { locale: 'en' },
    numbering: { startNumber: 1 },
    generateId: ({ existingIds }) => {
      let index = 1;
      while (existingIds.has('lesson_' + index)) index += 1;
      return 'lesson_' + index;
    },
    codec: { metadata: { source: ['lesson'] }, writeAttributes: () => ({ source: 'lesson' }) },
  },
} satisfies EditorConfig & { formulaX: CKEditorOptions };

const editor = await ClassicEditor.create(document.querySelector<HTMLElement>('#editor')!, config);
// Call from a host toolbar action when the selection allows insertion:
editor.execute(DEFAULT_BUTTON_NAME, { display: 'block' });
// Use DEFAULT_REFERENCE_BUTTON_NAME to open the reference picker after confirming.
```

Swap `modal.locale` to `'zh_CN'` for the Chinese formula dialog; it is independent of the CKEditor UI language. Save with `editor.getData()`, restore with `editor.setData(html)`, and call `editor.destroy()` on unmount. Exported formula HTML includes the LaTeX and a readable text fallback. A custom ID generator is optional; allocate within the supplied ID set and let the standard allocator handle an invalid or conflicting result. Codec additions are limited to declared metadata.

[Demo](../../apps/host-ckeditor5-demo) · [MIT license](../../LICENSE). CKEditor 5 is a separate dependency subject to its own license.
