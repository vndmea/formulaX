# FormulaX for TinyMCE

`@formulaxjs/tinymce` provides formula editing, numbering, and references for iframe and inline TinyMCE editors. The adapter and workspace demo use TinyMCE `8.12.0`. Build with `corepack pnpm build:packages`, then pack matching formula-editor and TinyMCE adapter builds to install in another project.

```sh
npm install tinymce@8.12.0 ./formulaxjs-formula-editor-0.1.0.tgz ./formulaxjs-tinymce-0.0.1.tgz
```

Serve the installed TinyMCE files under your application's static asset path. This example expects the distribution at `/vendor/tinymce/`. [TinyMCE demo](../../apps/host-tinymce-demo)

```ts
import tinymce from 'tinymce/tinymce';
import { registerFormulaXTinyMCE } from '@formulaxjs/tinymce';

registerFormulaXTinyMCE(tinymce, {
  modal: { locale: 'en' },
  numbering: { startNumber: 1 },
  generateId: ({ existingIds }) => {
    let index = 1;
    while (existingIds.has('lesson_' + index)) index += 1;
    return 'lesson_' + index;
  },
  codec: { metadata: { source: ['lesson'] }, writeAttributes: () => ({ source: 'lesson' }) },
});

const [editor] = await tinymce.init({
  target: document.querySelector<HTMLTextAreaElement>('#editor')!,
  base_url: '/vendor/tinymce',
  suffix: '.min',
  license_key: 'gpl', // For applications using TinyMCE under the GPL.
  plugins: 'formulax',
  toolbar: 'undo redo | formulax formulaxreference',
});
// From a host control, when insertion is allowed:
// editor.execCommand('FormulaXInsert', false, { display: 'block' });
// editor.execCommand('FormulaXInsertReference');
```

Pass `display: 'inline'` to the formula command for an inline formula. The dialog supports `modal.locale` values `'en'` and `'zh_CN'`. Save `editor.getContent()`, restore via `editor.setContent(html)`, and remove the editor with `editor.remove()`. Keep a stable formula ID when updating content. The custom generator may use the supplied ID set; failed custom results fall back to the standard allocator. The codec saves LaTeX, stable metadata, and plain text readable without scripts.

[MIT license](../../LICENSE). TinyMCE is a separate dependency subject to its own license.
