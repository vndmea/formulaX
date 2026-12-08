# FormulaX 独立公式编辑器

这是 FormulaX 重构的内部工作区包。`src/index.ts` 是无 DOM 的 TypeScript 内核入口，`src/browser.ts` 提供浏览器挂载接口。两者均无运行时依赖。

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

编辑器支持 ASCII 字母、数字、`+`、`-`、`=`，以及可嵌套的分数、根式、上下标、圆括号和方括号。插件动作可调用 `insertStructure({ type: 'radical', indexed: true })` 插入带根指数的根式，也可调用 `insertStructure({ type: 'scripts', role: 'sup' })` 添加上标。两种命令同样可从编辑器实例调用。

选区可通过拖动或 Shift 加方向键调整，复制与剪切输出 LaTeX，粘贴会先验证语法。编辑器随容器宽度折行，`save()` 返回的 LaTeX 字符串可用于重新打开公式。具体语法和编辑规则见 [结构规范](../../docs/refactor/specs/EDITOR-003.md)和[选区与输入规范](../../docs/refactor/specs/EDITOR-004.md)。

根 `pnpm test` 覆盖内核和 DOM，`pnpm test:browser:formula-editor` 执行 Chromium 回归。
