# 5-I15 派单：P15（TeX 编程原语 5 条）

- 日期：2026-12-14 · 拟稿：coder-fx · 批准：用户 2026-12-14 11:43（经 professor-fx 转达，T4=P1）
- 纪律：**先派单，后实现**（本文件为实现提交的父提交）；**不得自签**；实现前送 professor-fx 只读审查（P4 规格冻结）；QA 独立验收；推送走三签门
- 与 P14 的关系：**独立分包**。P14（52 条）未验收前不实现本包、不在 P14 断言上堆叠；本包不修改 P14 交付文件（`symbols.ts`/`types.ts`/`parse.ts`/`commands.ts`/`layout/operators.ts`）
- 报批依据：`C:\Users\wenzh\OpenBot\Agents\agent-04712346-6a05-4558-98e6-22e7f45fae39\coverage-refresh\P11-P15-APPROVAL-DRAFT.md` §6
- KaTeX 基准：v0.19.1（`src/macros.ts`；原语在 gullet 层，不在 macros 表）

## 1. 范围

5 条 TeX 编程原语：`\begingroup`、`\endgroup`、`\expandafter`、`\noexpand`、`\mathchoice`。

- 均属**展开期**能力，实现面集中在 `kernel/latex/gullet.ts`（宏作用域栈与展开主循环）。
- 不新增节点类型、不改布局（除 `\mathchoice` 取支后的内容原样进入解析）。
- 风险等级：**最高**（改 gullet 本体，宏用例与诊断位置全线受影响），故压尾且单独成包。

## 2. 机制裁定

| 编号 | 命令 | 机制 | 说明 |
| :--- | :--- | :--- | :--- |
| M1 | `\begingroup` / `\endgroup` | 作用域栈 | 分别调用既有 `Namespace.beginGroup()` / `endGroup()`，**不输出任何字符**；与 `{`/`}` 共用同一栈。作用域不配对（多余 `\endgroup`）按 `endGroup` 现有「栈底不弹」语义静默容忍，或报 `invalid-macro-definition`——实现前与 professor 定稿（见 §5-R2）。 |
| M2 | `\expandafter` | 展开顺序 | 读取其后两个 token A、B；先对 B 做**一次**展开（零参内建宏展开体 / 零参用户宏展开体；B 不是宏则原样），把 A 与 B 的一次展开结果重新注入 token 流继续处理。仅支持零参宏的「一次展开」；带参宏或 `\def` 等复杂 B 按原样注入并登记限制（L2）。 |
| M3 | `\noexpand` | 抑制一次展开 | 读取其后一个 token，**原样输出**（不查宏表、不展开）；仅抑制当前这一遍。由于本项目是 expand-then-parse 单遍展开，顶层 `\noexpand\R` 会把 `\R` 原样交给解析器（未展开的宏名在解析层仍是 `unsupported-command`）；其主要价值在 `\edef`/`\xdef` 体展开（`expandBodyTokens`）中抑制一次展开（L3）。 |
| M4 | `\mathchoice` | 取支 | 读取四个花括号组 `{D}{T}{S}{SS}`，**恒取第一组（D，display）内容**注入 token 流，其余三组跳过（不展开）。理由：本项目为单一布局模式，无 D/T/S/SS 样式上下文可判定（P14 §5-L5 已登记同类口径）；不新增 style 贯通（L1）。若 professor 要求样式贯通，本机制改为「节点级四支 + 布局期选择」，属**范围变更**，须重新报批。 |

**前置验证（spike，实现第一步）**：
1. `\begingroup … \endgroup` 与 `{…}` 混用时作用域栈平衡（含 `\def` 本地/全局可见性）。
2. `\expandafter` 的重注入不破坏 `posMap`（诊断位置仍指向源）。
3. `\mathchoice` 跳过三组时不影响 `posMap` 与 `\arraystretch` 记录。
spike 结论先回写本文件再动实现；若任一不成立，改机制或改登记限制。

## 3. 逐条台账（预登记，状态一律 `待验`）

| # | 条目 | KaTeX 语义 | 取支/行为 | 断言样例 | 限制 | 状态 |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| 1 | `\begingroup` | 开本地作用域 | 作用域栈压栈，零输出 | `\begingroup\def\x{1}\x\endgroup` → `1` | 不参与序列化（L4） | 待验 |
| 2 | `\endgroup` | 关本地作用域 | 作用域栈出栈，零输出 | `\begingroup\def\x{1}\endgroup\x` → `\x` 不可见（`unsupported-command`） | 堆底不配对行为待 R2 | 待验 |
| 3 | `\expandafter` | 先展开第二 token，再处理第一 token | A + B 一次展开重注入 | `\def\a{\R}\def\b{\Z}\expandafter\a\b` → `\mathbb{R}\mathbb{Z}` | 仅零参（L2） | 待验 |
| 4 | `\noexpand` | 抑制一次展开 | 下一 token 原样输出 | `\edef\x{\noexpand\a}\x`（`\a` 不展开） | 单遍展开与体存回行为待 R3（L3） | 待验 |
| 5 | `\mathchoice` | 按 D/T/S/SS 取支 | 恒取 D 支 | `\mathchoice{a}{b}{c}{d}` → `a` | 无样式贯通（L1） | 待验 |

## 4. 允许 / 禁止路径

**允许**（仅限 `packages/formula-editor/`）：
- `src/kernel/latex/gullet.ts`（M1–M4 主体）
- `src/kernel/latex/parse.ts`（仅当 `\begingroup` 等需要解析层兜底诊断；默认不改）
- `test/p15-tex-primitives.test.ts`（新建）、`test/p15-tex-primitives.dom.test.ts`（新建，如需）
- `test/macros.test.ts` 等既有宏用例：**仅允许追加**；若原有用例因作用域语义必须调整，逐条登记并经 professor 预审

**禁止**：其它包与 `apps/`；`AGENTS.md`；P14 已交付的 6 个源文件（`symbols.ts`/`types.ts`/`parse.ts` 默认不动/`commands.ts`/`layout/operators.ts`）；`docs/` 中除本文件、`specs/EDITOR-008.md` 台账行与 `STATUS.md` 外任何文件；任何推送或新分支。

## 5. 限制登记（预登记）与待定项

- **L1**：`\mathchoice` 恒取 D 支，不实现 D/T/S/SS 样式选择（单一布局模式，无样式上下文）。
- **L2**：`\expandafter` 仅对零参宏做一次展开；带参宏、`\def` 等作为 B 时原样注入，不保证 TeX 全语义。
- **L3**：`\noexpand` 仅抑制单遍展开；顶层 `\noexpand` 后的宏名在解析层可能 `unsupported-command`，主要用途在 `\edef`/`\xdef` 体。
- **L4**：`\begingroup`/`\endgroup`/`\expandafter`/`\noexpand`/`\mathchoice` 均为展开期原语，**不参与序列化**（保存为展开后/取支后内容），与既有宏「展开后保存」一致。
- **待定 R2**：`\endgroup` 不配对（栈底）时的行为——静默容忍（现状）或报诊断。**实现前请 professor 裁定**；默认按现状静默。
- **待定 R1**：`\mathchoice` 是否接受「恒取 D 支」作为本包限制（而非样式贯通）。**实现前请 professor 明确**；若不接受，本包范围变更、重新报批。
- **待定 R3**：`\noexpand` 在 `\edef`/`\xdef` 体中保留的 token，若被存回宏体后**使用时不再二次展开**（现有 `expandZeroArg` 直出 body 文本），则 `\edef\x{\noexpand\a}\x` 的 `\a` 最终不会被展开，与 TeX 语义有差。需 professor 裁定按哪条口径登记（L3 扩写 / 要求体使用期二次展开——后者属展开器语义变更，范围扩大）。**实现前定稿**。

## 6. 验收与交付

1. **六道门 + 既有门**：全量 vitest、根/包 `tsc` 0、内核浏览器 39、宿主 E2E 26、旧入口 13、AC30 `build:packages` + `verify-kernel-domfree`、旧入口七路径零 diff、lint 0。
2. **专用用例** `test/p15-tex-primitives.test.ts`：5 条逐条「解析/展开 → 结果 → 序列化 → 诊断位置」；重点覆盖 `posMap` 重映射与 `\def` 作用域可见性。
3. **QA 参照**：qa-fx 自 KaTeX v0.19.1 源与 TeX 语义独立构造期望（含 `\expandafter` 顺序、`\mathchoice` 取支、作用域可见性），不采信本台账。
4. **交付格式**：同一 SHA + 改动清单 + 复现命令 + 已测/未测；STATUS.md 记「待QA」。
5. **不得自签**：实现方不出放行；qa-fx 独立 PASS + professor-fx 明确意见后才推送。

## 7. 顺序与风险

1. spike（作用域/posMap/取支）→ 2. M1 `\begingroup`/`\endgroup` → 3. M3 `\noexpand` → 4. M2 `\expandafter` → 5. M4 `\mathchoice` → 6. 用例与六门 → 7. 交 qa。

风险：gullet 主循环改动会波及全部宏用例与诊断位置（最高风险）；`\expandafter` 重注入易破坏 `posMap`；`\mathchoice` 的 D 支取舍可能被 QA 判语义缺失（L1）；`\endgroup` 不配对行为需 professor 先定（R2）。若 qa 判阻断，按缺陷流程修复或经 professor 裁定改登记为限制。

## 8. 启动条件

- **前置**：P14（`c87d942`）5-Q14 通过且无阻断，或 professor-fx 明确允许并行。
- 实现前送 professor-fx 只读审查本派单（重点 R1/R2）。
- 不与 P14 同提交、不同推送。
