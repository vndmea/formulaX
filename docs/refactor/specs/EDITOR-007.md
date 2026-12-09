# EDITOR-007 宿主接入与发布准备（阶段四）

状态：草案（2026-12-09，glm 起草；对齐 ds-flash `.qa-dflash/STAGE4-QA-SCENARIOS.md` 29 场景与 ds-pro 包契约清单；场景计数以 ds-flash 2026-12-09 更正为准：A5+B4+C4+D7+E4+F5=29，AC30 打包探针单列）。宿主选型：**CKEditor 5 作为可逆本地验证宿主**（依据：仓内最成熟适配器、弹窗与确认/取消流程现成可对照、`apps/ckeditor5-demo` 与 13 条既有用例提供行为参照）；正式宿主推广顺序仍是用户决策点（问题已发出，答案不阻塞本地验证与公共交付——适配器语义按宿主无关契约书写）。增补（2026-12-09，阶段五 5-S0 移交裁定）：支持范围新增 AC27 现行为契约边界与 blur+focus 已知行为两条（源建议 QA 终稿 §5.1/§5.2）。

## 目标

把新编辑内核 `@formulaxjs/formula-editor` 接入首个宿主，交付：宿主弹窗与确认/取消流程、LaTeX-only 写回、显示与再编辑、焦点管理与可访问性基准、首开性能记录口径、发布入口准备（类型/打包/干净安装检查）。实际 npm 发布、正式包名定案、旧 `@formulaxjs/ckeditor5` 替换策略、多宿主推广顺序均属用户决策，不在本批。

## 支持范围

| 项 | 形式 | 规则 |
| --- | --- | --- |
| 验证宿主 | `packages/ckeditor5-next`（新包，不改动旧 `packages/ckeditor5` 与 `apps/ckeditor5-demo`） | CKEditor 5 插件 + 命令 + 工具栏按钮 + 模型元素（属性存 LaTeX）；视图 widget 内嵌只读 SVG |
| 弹窗 | 原生 `<dialog>` + `showModal()` | 原生焦点陷阱与模态语义；确认/取消/关闭三种关闭路径；Esc 走 `cancel` 事件（`isComposing` 期间不关闭，组合输入归编辑器） |
| 写回 | 仅 LaTeX 字符串 | 确认 = `editor.save()` 成功取 `latex`；失败不写回、弹窗保持、焦点回首个必填槽 |
| 显示 | `renderFormula` 只读 SVG | 宿主文档变更时重渲染；不引入图片/HTML 输出形态 |
| 再编辑 | 点 widget 重开弹窗，`loadLatex(current)` | 无效 LaTeX 走诊断路径，不写坏宿主值 |
| 演示页 | `apps/host-ckeditor5-demo`（新 app） | 真实 CKEditor 5 + 新适配器；产品端到端与手动验收入口 |

## 适配器契约（载荷与接口）

```ts
// packages/ckeditor5-next 公开入口（草案接口，字段名与返回形态为验收契约）
export interface FormulaHostModalInput {
  initialLatex?: string;            // 再编辑时传当前宿主值
  trigger?: HTMLElement;            // 焦点返回目标；缺省取打开时的 document.activeElement
  editor?: { metrics?: FormulaMetrics };  // 透传 createFormulaEditor 选项（无 maxWidth：编辑器折行宽度由容器 el 的宽度决定，见下）
  modal?: {
    title?: string;                 // 缺省本地化「公式编辑器 / Formula Editor」
    confirmText?: string; cancelText?: string;
    closeOnBackdrop?: boolean;      // 缺省 true
    locale?: 'zh_CN' | 'en';
  };
}
export function openFormulaHostModal(input: FormulaHostModalInput): Promise<string | null>;
// resolve('latex')：仅确认且 save() 成功；resolve(null)：取消/Esc/关闭（含组合期 Esc 之外的路径）。
// save() 失败：Promise 保持未决，弹窗显示失败提示、焦点移到首个必填槽（编辑器内），宿主值不变。
```

- 弹窗打开：双 `requestAnimationFrame` 后 `createFormulaEditor({ el: host, metrics? })` + `loadLatex(initialLatex ?? '')`，随后 `focus()`（初始焦点落编辑器可编辑区）。编辑器折行宽度由容器 `el` 的 `clientWidth` 推导（browser.ts 现行行为），**宿主经弹窗内容器尺寸控制折行宽度**——`createFormulaEditor` 无 `maxWidth` 选项（pro0813 复核更正，2026-12-09）；`maxWidth` 仅存在于 `renderFormula` 只读入口。
- 焦点返回：关闭时 `trigger.focus()`（确认与取消同规则；页面仅一个焦点）。
- 焦点陷阱：`<dialog>` 原生 `showModal()`；Tab/Shift+Tab 循环不逃逸。
- 可访问性：`dialog` 角色、`aria-modal`、`aria-label`（标题）、按钮可访问名称（确认/取消/关闭）；编辑区沿用内核既有语义。
- 打开期间宿主值被外部改写（S4-F03）：**快照语义**——弹窗以打开时 `initialLatex` 为基线，确认覆盖宿主当前值、取消不回写；登记为已知行为，后续批次可加并发保护参数。**增补（2026-12-09，阶段五检查点 3 裁定）**：「覆盖」的**现行为契约**——确认路径移除该编辑字段内全部公式元素并在字段文末插入新公式（`plugin.ts:164-171`，AC27 实测）；本契约以**每字段单公式**为前提（当前验证宿主与既有用例均此前提）。多公式并存或公式前后有正文的宿主，其位置与兄弟节点语义**未定义**，留待并发保护参数批次一并裁定，不在本规格现行为内。
- 保存失败焦点重置的宿主可见副作用（**增补 2026-12-09，阶段五检查点 3 裁定**）：`save()` 失败路径的 `blur()+focus()`（焦点移回编辑器首个必填槽）会让宿主焦点跟踪器观察到一次 blur/focus 序列；宿主外部 focusout/blur 逻辑按常规焦点事件处理（本仓宿主 E2E 26 + 内核浏览器 26 与 vitest 均无回归）。登记为已知行为，本阶段不引入行为约束；后续批次出现可复现缺陷时按缺陷流程升级。
- 性能标记：沿用 `fx:` 前缀。宿主侧记录 `fx:host:modal-open`（open 调用）与 `fx:host:modal-first-frame`（双 rAF + `focus()` 后）；冷/热口径按 QA E 组（每态 N≥10，报中位数与 p95）；**阈值留空，验收前由用户确认**。
- 失败反馈归属：宿主弹窗层（适配器内置 zh/en 文案）；内核仅返回 `save()` 结果结构。

## 宿主无关边界（架构）

- 弹窗、确认取消、焦点恢复、持久化归适配器/宿主侧；内核不拥有弹窗（ARCHITECTURE 既有分工）。
- 宿主唯一持久化 = `save()` 返回的 LaTeX 字符串（ADR-0002）；内核不产 HTML/JSON/图片。
- `destroy()` 只清理自建 metrics 与监听；注入 metrics 与外部 document 归宿主释放（ADR-0003）。
- 旧入口不动：`packages/ckeditor5`、`packages/editor`、`packages/renderer`、`packages/runtime` 及其 demo/测试零改动（回归基线保持）。

## 发布入口准备（ds-pro 分工）

- 干净安装链：冷目录 `corepack pnpm install --frozen-lockfile` → `build:packages` → `typecheck` → 打包校验（publish-types/assets/unpkg）→ 全量 vitest + Playwright。
- 宿主消费探针：从 `@formulaxjs/formula-editor` dist 产物独立消费 `.`/`./browser`/`./readonly` 三子路径；确认 `.d.ts` 可被宿主 tsc 消费、内核入口类型面不要求 DOM lib。
- 实际 npm 发布（Trusted Publishing、`next` 预览标签、包名与正式切换）属用户授权流程，本批只交付可执行的检查与探针。

## 验收场景

对应 ds-flash 29 场景的映射（判据以场景清单为准，本表只登记编号与验证方式）：

| 编号 | 场景 | 验证方式 |
| --- | --- | --- |
| AC01–AC05 | 确认后写回（基本写回/只写目标字段/保存失败不写回/规范化字符串/连续确认链）= S4-A01–A05 | jsdom + Chromium（演示页） |
| AC06–AC09 | 取消保留原值（取消按钮/Esc/关闭控件/重开无残留）= S4-B01–B04 | jsdom + Chromium |
| AC10–AC13 | 只读展示与再编辑（同源布局/写回刷新/只读不占 Tab/无效串容错）= S4-C01–C04 | jsdom 逐盒 + Chromium |
| AC14–AC20 | 弹窗键盘与焦点（键盘打开/焦点陷阱/Esc/焦点返回×2/语义可访问/IME 不冲突）= S4-D01–D07 | Chromium 真键鼠 + jsdom 结构层 |
| AC21–AC24 | 首开记录口径（冷启/热启/测量方法/记录表）= S4-E01–E04 | Chromium（新 profile/禁缓存）；阈值待用户 |
| AC25–AC29 | 边界与清理（20 次开关/多字段/外部改写/销毁/多处只读）= S4-F01–F05 | jsdom + Chromium |
| AC30 | 发布入口探针：干净安装 + 三子路径独立消费 + `.d.ts` 宿主 tsc + 内核无 DOM lib（`corepack pnpm test:kernel-domfree`：`scripts/domfree/` 消费件 + `scripts/verify-kernel-domfree.mjs`，正例 `.` 入口 exit 0；判别组 `./browser`/`./readonly` **各自**必须报错且诊断点名 DOM 名并位于对应产物 d.ts——夹具零 DOM 引用，混合输出或诊断源自夹具即失败；**诊断路径须与对应 FormulaX dist 声明完整路径严格一致**（非后缀匹配）；整改设计与复测口径见 HANDOVER-PHASE-4 检查点 4–5 及补充） | 本地脚本（ds-pro 设计、glm 起草〔36441d9，判别组缺陷收黄牌整改中〕、pro0813 整改落地） |

## 边界与异常

- `loadLatex` 失败（诊断）：弹窗内显示诊断信息与原值恢复路径；宿主值不变（原子性沿用既有契约）。
- `save()` 失败（`empty`/`incomplete`）：不写回、弹窗保持、焦点到首个必填槽、可见失败提示。
- 弹窗销毁（打开中宿主卸载）：适配器须随宿主 `destroy()` 关闭打开中的弹窗（cancel 语义、不写回、清理监听并移除节点），无未捕获异常、无残留节点/监听。`<dialog>` 挂载于 `document.body`（宿主级弹窗，不随编辑器 root 移除）；**同一宿主同时至多一个活动弹窗**——已有活动弹窗时重复执行命令不开新窗（resolve(null)，不写回）。整改设计与复测口径见 HANDOVER-PHASE-4 检查点 6 及补充。
- CKEditor 5 peer 范围沿用旧适配器（`>=42 <49`）；演示页锁定单一版本便于验收对照。

## 实现顺序

1. `packages/ckeditor5-next`：modal（`<dialog>` + 编辑器生命周期）→ plugin（模型/命令/widget 展示）→ 单元用例（jsdom：modal 状态机、原子性、焦点返回、IME Esc 护栏）。
2. `apps/host-ckeditor5-demo`：vite + 真实 CKEditor 5 + 新适配器；产品 Playwright 套件（AC01–AC29 黑盒子集 + 焦点/键盘全量）。
3. 发布入口探针脚本（ds-pro 清单落地为可执行检查）。
4. 候选提交 → 同 SHA 双签（ds-flash 29 场景，执行口径见 `.qa-dflash/STAGE4-QA-EXECUTION.md`：J→C→N→P→S 分层、AC21–AC24 只记录不判过 + glm 技术放行（独立于实现方；glm 亲自实现的改动另需独立技术复核，见 HANDOVER-PHASE-4 检查点 3））→ 推送 GitHub → Actions。

## 开放问题

1. **正式宿主推广顺序**：CKEditor 5 为本地验证宿主；tinymce/tiptap 推广与优先级待用户（问题已发出，不阻塞本批）。
2. **首开性能阈值**：冷/热中位数与 p95 数值待用户确认（记录口径已固定）。
3. **正式包名与替换策略**：并行期新包名 `@formulaxjs/ckeditor5-next`；发布时是否回归 `@formulaxjs/ckeditor5` 名下（大版本切换）属发布决策。
4. 需信任命令（href/url/htmlClass/…）与扩展的宿主信任策略：阶段五评审，不在本批。
