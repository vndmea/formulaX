import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    coverage: {
      reporter: ['text', 'html'],
    },
    projects: [
      {
        extends: true,
        test: {
          name: 'node',
          include: [
            'packages/core/test/**/*.test.ts',
            'packages/fonts/test/**/*.test.ts',
            'packages/ai-tools/test/**/*.test.ts',
          ],
          exclude: ['packages/core/test/**/*.dom.test.ts'],
          environment: 'node',
        },
      },
      {
        extends: true,
        test: {
          name: 'jsdom',
          include: [
            'packages/ckeditor5/test/**/*.test.ts',
            'packages/tiptap/test/**/*.test.ts',
            'packages/tinymce/test/**/*.test.ts',
            'packages/core/test/**/*.dom.test.ts',
          ],
          environment: 'jsdom',
        },
      },
    ],
  },
});
