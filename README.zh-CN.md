# FormulaX

[English](README.md) | 简体中文

FormulaX 在浏览器中编辑和渲染 LaTeX 公式。它可作为独立编辑器使用，也能嵌入 CKEditor 5 作为公式组件。编辑器支持多行公式、对齐、标号和编号，公式以 LaTeX 字符串保存。

## 工作区包与演示

| 项目 | 用途 |
| --- | --- |
| `@formulaxjs/formula-editor` | 公式解析与编辑、浏览器交互编辑和只读 SVG 渲染 |
| `@formulaxjs/ckeditor5` | CKEditor 5 插件，打开 FormulaX 编辑公式，并在宿主文档中保存 LaTeX |
| `@formulaxjs/tiptap` | Tiptap 公式与引用节点 |
| `@formulaxjs/tinymce` | TinyMCE 公式与引用插件 |
| [Playground](apps/playground) | 独立编辑器，可保存并重新打开 LaTeX |
| [CKEditor 5 演示](apps/host-ckeditor5-demo) | 展示宿主中的可编辑公式组件和只读视图 |
| [Tiptap 演示](apps/host-tiptap-demo) | 原生 Tiptap 编辑器中的公式节点和引用 |
| [TinyMCE 演示](apps/host-tinymce-demo) | 本地 TinyMCE iframe 与行内编辑 |

编辑器入口位于 [packages/formula-editor](packages/formula-editor)。[宿主演示](apps/host-ckeditor5-demo/src/main.ts) 展示如何注册 `FormulaX` 并调用编辑器的 `renderFormula` 入口生成只读视图。

## 本地运行

在工作区根目录使用 Node.js 22 和 Corepack。

```sh
corepack pnpm install --frozen-lockfile
corepack pnpm dev
```

CKEditor 5 演示读取工作区包的构建产物。启动演示前先构建两包。

```sh
corepack pnpm build:packages
corepack pnpm dev:host-ckeditor5
```

## 构建与测试

| 命令 | 用途 |
| --- | --- |
| `corepack pnpm build` | 构建新版两包和两个演示应用 |
| `corepack pnpm build:pages` | 在 `.pages-dist` 生成本地静态演示站点，演示路径为 `playground/`、`ckeditor5/`、`tiptap/` 和 `tinymce/` |
| `corepack pnpm lint` | 运行 ESLint |
| `corepack pnpm typecheck` | 在包构建完成后检查工作区类型 |
| `corepack pnpm test:kernel-domfree` | 在不含 DOM 类型的项目中检查内核产物的类型 |
| `corepack pnpm exec vitest run packages/formula-editor packages/ckeditor5 packages/tiptap packages/tinymce --reporter=dot` | 运行编辑器和三个宿主包的单元测试 |
| `corepack pnpm test:browser` | 运行 FormulaX 编辑器和 CKEditor 5 演示的浏览器测试 |

首次运行浏览器测试前，用 `corepack pnpm exec playwright install chromium` 安装 Chromium。

## 致谢

FormulaX 的早期版本使用了改编自百度 FEX 团队 [KityFormula](https://github.com/BaiduFE/kityformula) / kf-editor 生态的代码和资源。相关材料适用原版权和许可声明。
