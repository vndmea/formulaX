# EDITOR-001 首轮 QA 评审

QA-dpsk 已完成对 [首个 SPEC](../specs/EDITOR-001.md) 的只读评审，专家复核了几个关键代码路径。对照基线为 `7e9e886`。下表体现相对于新版目标的差距，结论来自静态阅读，未执行测试。

## 旧实现与新验收的差距

| 验收项 | 基线证据 | 对新版的要求 |
| --- | --- | --- |
| AC01–AC03 提交 | 旧 Runtime 入口提供读写 LaTeX、读取选区和销毁等操作。它提供序列化，独立编辑面仍需定义带校验的提交行为。[旧入口](../../../packages/runtime/src/editor/create-editor.ts#L19-L24) | 决定可提交条件。校验失败时显示原因，将焦点移到对应槽，宿主提交回调保持未触发 |
| AC06 未闭合分组 | 必填分组的解析路径尝试消费右花括号并返回，未处理缺失右花括号的结果。[旧解析器](../../../packages/runtime/src/latex/parse.ts#L396-L415) | 保留 `\frac{a}{b` 作为回归输入，断言诊断包含输入位置。以 `\frac{a}` 覆盖另一条必填参数缺失路径 |
| AC06 导入失败 | 旧 `setLatex` 解析后就应用文档和初始选区，默认清除历史。[旧编辑器](../../../packages/runtime/src/editor/FormulaRuntimeEditor.ts#L140-L157) | 拒绝导入时保留原文档、选区、撤销和重做。先验证行为，接口形态由实现方案评审确定 |
| AC03、AC04 分数槽恢复 | 基线导入有内容的分子或分母时不生成占位。删除最后一个字符时更新当前行，补位路径只处理根。[导入归一化](../../../packages/runtime/src/latex/parse.ts#L633-L655) · [删除逻辑](../../../packages/runtime/src/core/commands.ts#L247-L282) · [根层补位](../../../packages/runtime/src/core/commands.ts#L78-L99) | 对导入和命令插入的分数执行相同的删空、撤销和重做场景。两种来源都按同一必填规则显示空槽 |
| AC05 的空槽扩展 | 旧序列化以空内容表达占位，导入普通空分组时没有占位标记来恢复槽语义。[旧序列化](../../../packages/runtime/src/latex/serialize.ts#L27-L36) · [导入归一化](../../../packages/runtime/src/latex/parse.ts#L633-L655) | 评审 `\frac{}{}` 的导入语义与草稿表示。完整公式往返和未完成公式的兼容策略各自有用例 |

## 用例补充建议

| 范围 | 阶段 1 候选用例 | 可借鉴的用例 |
| --- | --- | --- |
| 空状态 | 空白和纯空白导入。空式退格不建立编辑历史。空式提交按待确认规则断言输出或反馈 | [根占位](../../../packages/runtime/test/editor.dom.test.ts#L68) |
| 占位与导航 | 首尾槽的 Tab 和 Shift+Tab，确认无目标时的焦点行为。切槽后键入落入目标槽且不改变另一槽，切槽本身不入历史 | [占位导航](../../../packages/runtime/test/runtime.test.ts#L369) · [浏览器 Tab](../../../packages/runtime/test/runtime.spec.ts#L31) |
| 光标与操作 | 在 `ab` 中间插入分数，验证文字顺序和分子焦点。末字符删除后光标仍在有效槽内 | [片段插入](../../../packages/runtime/test/runtime.test.ts#L341) · [退格](../../../packages/runtime/test/runtime.test.ts#L219) |
| 历史 | 插入分数一次撤销。撤销后新编辑清除重做。空栈撤销或重做不改变状态。导入被拒绝时保留可撤销和可重做的记录 | [历史](../../../packages/runtime/test/history.test.ts#L7) · [现有清历史用例](../../../packages/runtime/test/editor.dom.test.ts#L24) |
| 编解码与提交 | 完整分数往返等价。未闭合分组与缺少分组分别有诊断。分母为空时校验失败、文档保持且焦点定位分母 | [支持子集往返](../../../packages/runtime/test/runtime.test.ts#L83) |
| 双实例 | 对 A 编辑并销毁 A，确认 B 的公式、选区和历史保留，并可继续编辑 | [挂载与读写](../../../packages/runtime/test/editor.dom.test.ts#L5) |

QA 还提出了嵌套根式、范围与节点选区、未知命令、深层嵌套，以及历史容量等候选场景。嵌套根式、范围和节点选区跟随阶段 2。未知命令和解析边界进入 LaTeX 兼容规格，历史容量在需要明确上限时再补验收。首期 Tab 边缘建议保留正常焦点导航，避免无目标时把用户困在编辑面。实际规则写入确认后的 SPEC。

## 待确认取舍

- **空式提交。** QA 建议编辑态允许为空，提交时提示并定位根。宿主如需清空内容，可在各宿主规格中明确相应动作。
- **连续输入历史。** QA 建议合并同一槽内不间断的普通文本输入，以旧版默认的 800 ms 为起点。若采用，补充间隔等于和超过阈值，以及跨槽、删除或结构输入打断合并的用例。[旧历史实现](../../../packages/runtime/src/editor/history.ts#L24-L55)

两条都是建议。用例补充在实现前由 QA 与程序员按首期范围细化，并记录到 SPEC 的映射。
