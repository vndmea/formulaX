# FormulaX for Tiptap

`@formulaxjs/tiptap` adds FormulaX inline and block nodes, numbering, and references. The adapter peers and the workspace demo use Tiptap `3.35.3`. Build with `corepack pnpm build:packages`, then pack matching formula-editor and Tiptap adapter builds for use in another project.

```sh
npm install @tiptap/core@3.35.3 @tiptap/pm@3.35.3 @tiptap/starter-kit@3.35.3 ./formulaxjs-formula-editor-0.1.0.tgz ./formulaxjs-tiptap-0.0.1.tgz
```

```ts
import { Editor } from '@tiptap/core';
import StarterKit from '@tiptap/starter-kit';
import { FormulaXTiptap } from '@formulaxjs/tiptap';

const editor = new Editor({
  element: document.querySelector<HTMLElement>('#editor')!,
  extensions: [StarterKit, FormulaXTiptap.configure({
    modal: { locale: 'en' },
    numbering: { startNumber: 1 },
    generateId: ({ existingIds }) => {
      let index = 1;
      while (existingIds.has('lesson_' + index)) index += 1;
      return 'lesson_' + index;
    },
    codec: { metadata: { source: ['lesson'] }, writeAttributes: () => ({ source: 'lesson' }) },
  })],
  content: '<p>Insert a formula here.</p>',
});
// Use from separate host controls, with an eligible editor selection:
editor.commands.openFormulaX({ display: 'block' });
// After confirming a numbered formula, editor.commands.insertFormulaXReference() opens the picker.
```

Use `display: 'inline'` to insert within text. Set `modal.locale` to `'zh_CN'` for the Chinese dialog. Serialize with `editor.getHTML()` and reopen with `editor.commands.setContent(html)`. Call `editor.destroy()` when the host is removed. IDs must be legal and unique in the document; the standard generator handles invalid custom results. The codec preserves LaTeX and supports allowlisted metadata.

[Demo](../../apps/host-tiptap-demo) · [MIT license](../../LICENSE)
