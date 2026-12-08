# FormulaX 独立公式编辑器

这是重构首期的内部工作区包。`src/index.ts` 是无 DOM 的 TypeScript 内核入口，`src/browser.ts` 提供浏览器挂载接口。两者均无运行时依赖。

```ts
import { createFormulaEditor } from '@formulaxjs/formula-editor/browser';

const editor = createFormulaEditor({
  el: container,
  layout: { toolbar: { position: 'bottom' }, className: 'my-formula-editor' },
  plugins: [{
    id: 'fractions',
    actions: [{ id: 'insert', label: '插入分数', run: ({ insertFraction }) => { insertFraction(); } }],
  }],
});

const loadResult = editor.loadLatex(savedLatex);
// 宿主使用 loadResult 处理导入诊断。
const result = editor.save();
if (result.ok) {
  saveToHost(result.latex);
}
// 宿主关闭弹窗或卸载容器时调用。
editor.destroy();
```

只传 `el` 即可编辑，工具栏有动作时才显示。`layout.className` 只附加到实例根元素，可通过 CSS 自定义 `--formula-editor-gap`、`--formula-editor-surface-padding`、`--formula-editor-surface-min-height` 和 `--formula-editor-surface-background`。宿主管理弹窗、确认取消及持久化。

首期支持 ASCII 字母、数字和嵌套分数。完整行为见 [编辑规格](../../docs/refactor/specs/EDITOR-001.md)及[布局与插件规格](../../docs/refactor/specs/EDITOR-002.md)。根 `pnpm test` 覆盖内核和 DOM，`pnpm test:browser:formula-editor` 执行 Chromium 回归。
