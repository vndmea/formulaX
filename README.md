# FormulaX

English | [简体中文](README.zh-CN.md)

FormulaX edits and renders LaTeX formulas in the browser. It can run as a standalone editor or as a formula widget inside CKEditor 5. The editor supports multiline equations, alignment, labels, and numbering. It saves formulas as LaTeX strings.

## Packages and demos

| Project | Purpose |
| --- | --- |
| `@formulaxjs/formula-editor` | Formula parsing and editing, an interactive browser editor, and read-only SVG rendering |
| `@formulaxjs/ckeditor5-next` | CKEditor 5 plugin that opens FormulaX for editing and stores the LaTeX in the host document |
| [Playground](apps/playground) | Standalone editor with controls to save and reopen LaTeX |
| [CKEditor 5 demo](apps/host-ckeditor5-demo) | Host integration with editable formula widgets and read-only views |

The source for the editor entry points is in [packages/formula-editor](packages/formula-editor). The [host demo](apps/host-ckeditor5-demo/src/main.ts) shows how to register `FormulaNext` and use the editor's `renderFormula` entry point for read-only views.

## Run locally

Use Node.js 22 and Corepack from the workspace root.

```sh
corepack pnpm install --frozen-lockfile
corepack pnpm dev
```

The CKEditor 5 demo uses the built workspace packages. Build them before starting the demo.

```sh
corepack pnpm build:packages
corepack pnpm dev:host-ckeditor5
```

## Build and test

| Command | Purpose |
| --- | --- |
| `corepack pnpm build` | Build both packages and both demos |
| `corepack pnpm build:pages` | Generate the local static demo site in `.pages-dist`, with the demos at `playground/` and `ckeditor5/` |
| `corepack pnpm lint` | Run ESLint |
| `corepack pnpm typecheck` | Type-check the workspace after building the packages |
| `corepack pnpm test:kernel-domfree` | Check the built kernel types in a project without DOM types |
| `corepack pnpm exec vitest run packages/formula-editor packages/ckeditor5-next --reporter=dot` | Run unit tests for both packages |
| `corepack pnpm test:browser` | Run the FormulaX editor and CKEditor 5 demo browser suites |

Install Chromium with `corepack pnpm exec playwright install chromium` before running the browser suites.

## Acknowledgements

Earlier versions of FormulaX used code and assets adapted from Baidu FEX Team's [KityFormula](https://github.com/BaiduFE/kityformula) / kf-editor ecosystem. The original copyright and license notices apply to that material.
