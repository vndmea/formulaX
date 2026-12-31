# FormulaX

[English](README.md)

FormulaX 在浏览器中编辑 LaTeX 公式，可独立使用，也可接入 CKEditor 5、Tiptap 和 TinyMCE。文档可同时保存行内公式、带编号的块公式和正文引用，公式内容以 LaTeX 为准。

## 从源码启动

请使用满足 `>=22.24.0 <23 || >=24.24.0 <25 || >=26.15.0` 的最新维护版 Node.js，并使用仓库指定的 pnpm。若 Node.js 未附带 Corepack，请先单独安装，再执行仓库命令。 [安全政策](SECURITY.md)

```sh
corepack pnpm install --frozen-lockfile
corepack pnpm build:packages
corepack pnpm dev
```

打开 Vite 打印的地址体验 [Playground](apps/playground)。本地 Pages 演示还包含 [CKEditor 5](apps/host-ckeditor5-demo)、[Tiptap](apps/host-tiptap-demo) 和 [TinyMCE](apps/host-tinymce-demo)。运行 `corepack pnpm build:pages` 可在 `.pages-dist` 中生成演示首页与四个演示。静态站点需挂在构建采用的仓库前缀下，默认是 `/formulaX/`。这些命令使用当前源码里的包，从其他项目使用构建产物时请阅读相应包文档。

## 选择包和入口

| 包 | 用途 |
| --- | --- |
| [`@formulaxjs/core`](packages/core/README.md) | LaTeX 解析、排版、独立编辑、只读渲染与宿主工具。 |
| [`@formulaxjs/fonts`](packages/fonts/README.md) | 可选的 KaTeX 字体度量、WOFF2 文件和浏览器加载器。 |
| [`@formulaxjs/ckeditor5`](packages/ckeditor5/README.md) | 在 CKEditor 5 中插入公式与引用。 |
| [`@formulaxjs/tiptap`](packages/tiptap/README.md) | 在 Tiptap 中插入公式与引用。 |
| [`@formulaxjs/tinymce`](packages/tinymce/README.md) | 在 TinyMCE 的 iframe 或行内编辑模式中插入公式与引用。 |
| [`@formulaxjs/ai-tools`](packages/ai-tools/README.md) | 通过 Node.js CLI、stdio MCP 或 TypeScript 校验 LaTeX、生成 SVG 预览和分析编号。 |

[公式编辑器入口表](packages/core/README.md#entry-points)列出浏览器入口，以及无需 DOM 的解析、排版、编号、静态 SVG 和 [MathML 导入导出](packages/core/README.md#mathml-and-office-clipboard)入口。

## 接入

- Slate、Lexical、Quill 或其他编辑器请参考[自定义宿主接入指南](docs/guides/custom-host-integration.md)。
- 自动化接入与工具调用请参考 [Agent Skill](skills/formulax/SKILL.md)。
- 宿主持久化 LaTeX 公式内容，可另存公式 ID、显示模式、编号状态和引用目标。SVG 在显示时生成。[存储决策](docs/adr/0002-latex-only-formula-storage.md)

## 性能与包体积

| 测量项目 | 结果 |
| --- | ---: |
| 编辑器冷启动 / 热挂载（P50） | 51.70 / 31.60 ms |
| 挂载 50 条只读公式（P50） | 60.10 ms |
| 各包运行产物，Brotli，不含字体包 | 1,015.47 KiB |
| 各包运行产物，Brotli，含字体包 | 1,320.38 KiB |

性能数据来自 Windows 无头 Chromium。包体积同时计入 ESM 和 CommonJS。 [完整基准报告](docs/benchmarks.md)

FormulaX 源码采用 [MIT 许可](LICENSE)。随包分发的 KaTeX 字体采用 [SIL Open Font License 1.1](packages/fonts/fonts/OFL.txt)，详见[字体声明](packages/fonts/fonts/NOTICE.txt)。
