# ADR-0003 只读视图与共用布局

状态：草案，待评审。关联 [EDITOR-006](../refactor/specs/EDITOR-006.md)、[架构](../refactor/ARCHITECTURE.md)、[路线图](../refactor/ROADMAP.md)。

## 背景

[架构](../refactor/ARCHITECTURE.md) 规定只读渲染经共用布局消费内核，且独立于编辑会话。阶段 1–2 中布局只由编辑视图（SVG 视图）消费，绘制代码与编辑反馈（光标、选区、占位激活）耦合在同一个视图实现里。阶段 3 需要：

- 阶段 3 交付独立只读视图（宿主在阶段 4 直接复用）；
- 编辑与只读复用同一布局规则，避免两套排版实现漂移；
- 保持内核入口无 DOM、零第三方运行时依赖。

## 决策

1. **布局层保持纯计算。** 布局接口维持「文档 + 字体度量 + 字号（+ 可选最大宽度）→ 盒子树」的纯函数，不感知编辑或只读模式。编辑专属信息（光标位置、选区、占位激活态）不进入布局层。
2. **视图层共用绘制路径。** 从现有 SVG 视图抽出只依赖盒子树的绘制代码；编辑视图与只读视图共用，差异仅限编辑反馈的附加层（光标线、选区高亮、占位激活样式）。
3. **只读入口为独立函数。** 形态（名称以实现评审为准）：

   ```ts
   renderFormula(latex: string, options: {
     document: Document;
     metrics: FormulaMetrics;
     fontSize?: number;
     maxWidth?: number;
   }): { ok: true; element: SVGElement } | { ok: false; diagnostics: FormulaDiagnostic[] };
   ```

   - `document` 与 `metrics` 由调用方注入，模块导入不触碰 DOM 全局，内核入口（`src/index.ts`）保持无 DOM。
   - `maxWidth` 与编辑视图共用同一折行规则（顶层项间折行、完整结构不拆开）。
   - 解析复用 `parseLatex`；失败返回与编辑器导入同一套诊断。
   - 不创建会话、历史或监听；可重复调用，同输入同几何，结果由调用方挂载与释放。
4. **不新增运行时依赖。** KaTeX 仅作渲染对照参考，不引入为依赖。
5. **几何一致性成为可测契约。** 固定度量用例断言同一 LaTeX 在两视图下的盒子几何逐项一致；两视图漂移视为回归。

## 后果

- `packages/formula-editor/src/view` 内部需要重构：绘制路径与反馈层分离。现有验收行为与必填参数不改；新增可选 `metrics` 注入为向后兼容的非破坏扩展。
- 浏览器侧度量（`createBrowserMetrics`）会挂载测量容器：只读入口渲染完成后，度量资源的释放由调用方负责，入口自身不持有全局状态、不留全局残留。
- 为使固定度量一致性用例不依赖真实浏览器文本测量，`createFormulaEditor` 新增可选 `metrics` 注入（增量公开选项；缺省仍为 `createBrowserMetrics`，编辑器只销毁自建的度量，注入度量归调用方）。几何一致性断言据此可在 jsdom 下执行，Chromium 实测（`getBBox`）作为补充。
- 布局盒子结构如需为只读场景新增字段，走本 ADR 修订，不静默扩展。
- 阶段四宿主显示、阶段五覆盖路线的只读渲染验收都以此入口为准。

## 待评审问题

- ~~入口命名与导出位置~~ 方向已定：独立子路径导出（如 `package.json` 的 `exports["./readonly"]`），与 `./browser` 的分层一致；正式确认随 3-R1 评审。
- 只读视图宽度约束（`maxWidth` 折行）已纳入签名草案，与编辑视图共用同一折行规则；实机样式（滚动归属等）随阶段四宿主接入细化。
