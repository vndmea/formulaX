# 5-I15 派单：P15（TeX 编程原语 5 条）

- 日期：2026-12-14 · 拟稿：coder-fx · 批准：用户 2026-12-14 11:43（经 professor-fx 转达，T4=P1）
- 纪律：**先派单，后实现**（本文件为实现提交的父提交）；**不得自签**；实现前送 professor-fx 只读审查（P4 规格冻结）；QA 独立验收；推送走三签门
- 与 P14 的关系：**独立分包**。P14（52 条）未验收前不实现本包、不在 P14 断言上堆叠；本包不修改 P14 交付文件（`symbols.ts`/`types.ts`/`parse.ts`/`commands.ts`/`layout/operators.ts`）
- 报批依据：`C:\Users\wenzh\OpenBot\Agents\agent-04712346-6a05-4558-98e6-22e7f45fae39\coverage-refresh\P11-P15-APPROVAL-DRAFT.md` §6
- KaTeX 基准：v0.19.1（`src/macros.ts`；原语在 gullet 层，不在 macros 表）

**冻结记录（2026-12-14，professor-fx 回复 `c5a1d068`）**：派单 `7eae4a1` **有条件冻结**——按下列 4 点订正本文件后方可开工；**不同意提前并行改代码**：P15 实现须等 P14 5-Q14 通过**并推送后**再动 `gullet.ts`。① R1 同意恒取 D 支、其余三组跳过并记 L1，补规格（4 组校验、D 支重入展开、posMap/arraystretch 保持）；② R2 否决静默容忍，改维护组类型栈并报诊断（多余/交叉 `\endgroup` → `unexpected-close`；EOF 未闭合 `\begingroup` → `unclosed-group` @ `ctx.end`）；③ R3 更正：`emitExpandedToken`（`gullet.ts:754-763`）已递归展开 0 参用户宏，无需改架构——`expandBodyTokens` 遇 `\noexpand` 跳过下一 token 的定义期展开、原样存回，调用期再展开；顶层 `run()` 遇可展开命令按 `treatAsRelax` 零宽消费，否则原样直出，L3 收窄；④ P14 类别裁定：冒号关系族与否定/变体关系族统一取 `rel`（HTML 视觉支 `\mathrel` 与 TeX class 3；MathML `\mathop` 仅为 `<mo>` 映射，L2 成立）。

## 1. 范围

5 条 TeX 编程原语：`\begingroup`、`\endgroup`、`\expandafter`、`\noexpand`、`\mathchoice`。

- 均属**展开期**能力，实现面集中在 `kernel/latex/gullet.ts`（宏作用域栈与展开主循环）。
- 不新增节点类型、不改布局（除 `\mathchoice` 取支后的内容原样进入解析）。
- 风险等级：**最高**（改 gullet 本体，宏用例与诊断位置全线受影响），故压尾且单独成包。

## 2. 机制裁定

| 编号 | 命令 | 机制 | 说明 |
| :--- | :--- | :--- | :--- |
| M1 | `\begingroup` / `\endgroup` | 作用域栈 + 组类型栈 | 分别调用既有 `Namespace.beginGroup()` / `endGroup()`，**不输出任何字符**；与 `{`/`}`、环境体共用同一作用域栈。另维护轻量**组类型栈**（`brace`/`env`/`begingroup`）区分组来源：多余或交叉 `\endgroup`（栈顶非 `begingroup`）报 `unexpected-close` @ `\endgroup`；EOF 时仍有未闭合 `\begingroup` 报 `unclosed-group` @ `ctx.end`（对齐 `parse.ts:121,169` 与 KaTeX `Parser.ts:827`）。 |
| M2 | `\expandafter` | 展开顺序 | 读取其后两个 token A、B；先对 B 做**一次**展开（零参内建宏展开体 / 零参用户宏展开体；B 不是宏则原样），把 A 与 B 的一次展开结果重新注入 token 流继续处理。仅支持零参宏的「一次展开」；带参宏或 `\def` 等复杂 B 按原样注入并登记限制（L2）。**须计入 `guardExpansion`**；展开内建宏 B 时按调用 token 位置重定位，避免 `pos` 越界。控制字后空白按 `tokenizeLatex` 现状（`gullet.ts:48-55` 不吞空白）与 `handleFuturelet`（`gullet.ts:632-644`）口径处理。 |
| M3 | `\noexpand` | 抑制一次定义期展开 | ① `expandBodyTokens`（`\edef`/`\xdef` 体）：遇 `\noexpand` 跳过其下一 token 的定义期展开并**原样存入 body**；调用期由 `emitExpandedToken`（`gullet.ts:754-763`，已递归展开 0 参用户宏）按新定义展开。例：`\def\a{1}\edef\x{\noexpand\a}\def\a{2}\x` → `2`，而 `\edef\y{\a}` → `1`。② 顶层 `run()`：若下一 token 为可展开命令（`ctx.ns` 已定义或可展开原语），按 KaTeX `treatAsRelax`（`MacroExpander.ts:344`）**零宽消费**；不可展开则原样直出。内建宏与带参宏在 `\edef`/`\xdef` 体内本就不展开（同 T5），`\noexpand` 对其为透传（L3）。 |
| M4 | `\mathchoice` | 取支 | 校验并读取**四个显式花括号组** `{D}{T}{S}{SS}`（跳过组间空白）：缺组或非 `{` 报 `unclosed-group` / `invalid-macro-definition`（取缺失位置）。**恒取第一组（D，display）内容重入展开主循环**（保持 `posMap` 与 `\arraystretch` 记录），其余三组纯跳过、不展开、无副作用。理由：单一布局模式无 D/T/S/SS 上下文（L1）；不新增 style 贯通。 |

**前置验证（spike，实现第一步）**：
1. `\begingroup … \endgroup` 与 `{…}`、`\begin{}` 混用时作用域栈与组类型栈平衡（含 `\def` 本地/全局可见性、多余/交叉 `\endgroup` 诊断位置）。
2. `\expandafter` 的重注入不破坏 `posMap`（诊断位置仍指向源）、计入 `guardExpansion`、控制字后空白按 `gullet.ts:48-55`/`632-644` 口径，内建宏 B 的 `pos` 不越界。
3. `\mathchoice` 四组校验、D 支重入展开循环（`posMap` 与 `\arraystretch` 保持）、其余三组纯跳过无副作用。
4. `\noexpand` 在 `\edef`/`\xdef` 体中存回后于调用期展开（`\def\a{1}\edef\x{\noexpand\a}\def\a{2}\x` → `2`），顶层可展开命令零宽消费、不可展开原样直出。
spike 结论先回写本文件再动实现；若任一不成立，改机制或改登记限制。

**spike 结论（2026-12-14 12:57，coder-fx；原型实测后回写，以下为实现口径）**：

- **S1 作用域栈（M1）成立**：`groups` 类型栈（`brace`/`env`/`begingroup`）与 `Namespace` 作用域栈同点推进，`\begingroup`/`\endgroup` 零输出。实测：`\begingroup\def\x{1}\x\endgroup` → `1`；`\begingroup\def\x{1}\endgroup\x` → `unsupported-command @ 29`；`\def\x{1}\begingroup\def\x{2}\endgroup\x` → `1`；两层嵌套遮蔽 → `21`；`\begingroup\begin{matrix}1\end{matrix}\endgroup` 正常。诊断：裸 `\endgroup` → `unexpected-close @ 0`；`{\endgroup}` → `unexpected-close @ 1`；`\begin{matrix}\endgroup…` → `unexpected-close @ 14`；`\begingroup a` → `unclosed-group @ 13`（= EOF）。**边界（2026-12-14 13:38 订正，QA D1）**：`}` 与 `\end` **不能**关闭 `begingroup` 作用域——KaTeX 报 `Expected '\endgroup', got '}'`，本实现报 `unexpected-close` 于该 `}`/`\end` 位置（`{\begingroup x}` @ 14、`{\begingroup}` @ 12、`\begin{matrix}\begingroup 1\end{matrix}` @ 27；对照 `{\begingroup x\endgroup}` → `{x}`）。原 spike 稿「`}` 可关闭（与 `Namespace` 对称）、可见诊断不变」**错误，已作废**：静默关闭会让 `\begingroup` 泄漏到外层作用域，与 R2 冲突。R2 要求的「多余/交叉 `\endgroup`」诊断按上表成立。
- **S2 重注入（M2）成立**：`\expandafter` 以 `tokens.splice(i, …, [A, ...B一次展开])` 重注入并回到主循环，`posMap` 保留源坐标（实测 `\def\a{1}\expandafter\a x` → text `1x`、`posMap [7,24]`）。B 为预定义宏时按 B 的调用位置重定位（`\def\a{1}\expandafter\a\R` → `1\mathbb{R}`）；B 非宏原样（`\expandafter x y` → `xy`）；带参宏按 L2 不展开。空白口径：`\expandafter` 后恒跳空白；A 为控制字时跳 A 与 B 间空白（A 为非控制字则不跳，保留 TeX 语义）。缺 A/B → `invalid-macro-definition @ EOF`。**计入 `guardExpansion`：仅 B 实际展开时计 1 次**。
- **S3 抑制（M3）成立**：`\edef` 体内 `\noexpand` 跳过下一 token 的定义期展开并原样存回（`\def\a{1}\edef\x{\noexpand\a}\def\a{2}\x` → `2`；对照 `\edef\y{\a}` → `1`）。顶层 `\noexpand` 零宽：下一 token 可展开则一并零宽消费（`\def\a{1}\noexpand\a` → 空），不可展开则交回主循环原样处理（`\noexpand x` → `x`）；`\noexpand` 后无 token → `invalid-macro-definition @ EOF`。`\noexpand` 后空白一并跳过（TeX 控制字后空白口径）。**可展开判据（2026-12-14 13:38 订正，QA D3）**：原稿「对齐 KaTeX `isExpandable`」表述不准，且初版把 `\mathchoice` 列为可展开，与 KaTeX 相反。落地判据 = 命令 token 且（`Namespace` 已定义用户/预定义宏 **或** `\expandafter`/`\noexpand`）；命中不可展开原语名单（`\begingroup`/`\endgroup`/`\mathchoice`/`\left`/`\mathop`/`\def` 族/样式命令/`\limits`/`\nolimits` 等 KaTeX `primitive: true`）则不可展开；其余按 KaTeX `functions` 表能否命中分族判定——分式/根式/重音/字体/文本/间距/函数名/大运算符/`\begin`/`\end` 等为可展开（消费），符号与定界符（`\alpha`/`\infty`/`\langle`）与 `\left`…`\right` 为不可展开（保留）。尺寸定界符 `\bigl`/`\Biggl` 登记为**不消费**（偏差 L6：本引擎 `(`…`)` 为配对组，消费后会 `unclosed-group`）。实测：`\noexpand\mathchoice{a}{b}{c}{d}` → `a`；`\noexpand\frac{1}{2}` → `{1}{2}`；`\noexpand\mathbb{R}` → `{R}`；`\noexpand\alpha` → `\alpha`；`\noexpand\foo` → `unsupported-command`。
- **S4 取支（M4）成立**：校验四个显式花括号组后 `splice` D 支内容重入主循环，`posMap` 与 `\arraystretch` 天然保持（实测 `\mathchoice{\frac{1}{2}}{b}{c}{d}` → `\frac{1}{2}`、`posMap 12..22`）。其余三组纯跳过、无副作用（`\def\a{1}\mathchoice{a}{\def\a{2}}{c}{d}\a` → `a1`）。诊断：缺组 → `unclosed-group @ EOF`（如 `\mathchoice{a}{b}{c}` @ 20）；组位置非 `{` → `invalid-macro-definition @ 该 token`（如 `\mathchoice a…` @ 12），D 支内的 `\begingroup` 等可正常组合。`\mathchoice` 计 1 次展开。**D 支是独立组（2026-12-14 13:38 订正，QA D2）**：KaTeX 为四组各开一个作用域，D 支内的 `\def` 在支末即失效；初版直接 `splice` D 支内容导致 `\def` 泄漏到外层。实现改为在 D 支两侧注入零宽 `groupStart`/`groupEnd` 哨兵 token（不产出花括号、不进 `posMap` 文本），使 D 支自带一层作用域。实测：`\mathchoice{\def\a{2}}{}{}{}\a` → `unsupported-command @ 28`（KaTeX 同为未定义 `\a`）；`\def\a{1}\mathchoice{\def\a{2}}{}{}{}\a` → `1`（外层同名宏不被覆盖）；`\mathchoice{\begingroup x}{}{}{}` → `unexpected-close @ 25`（D 支组结束遇未闭合 `\begingroup`）。
- **S5 台账样例订正（重要）**：原第 3 行样例 `\def\a{\R}\def\b{\Z}\expandafter\a\b` → `\mathbb{R}\mathbb{Z}` **不成立，且与本包无关**：既有引擎在「用户宏体内嵌套预定义宏」时不展开（`expandZeroArg` → `emitExpandedToken` 只递归 0 参**用户**宏，预定义宏原样落文本 → `unsupported-command @ \R`），属 T5 既有口径，P15 不改。样例改为 `\def\a{1}\def\b{2}\expandafter\a\b` → `12`，并补 `\def\a{1}\expandafter\a\R` → `1\mathbb{R}`（B 为预定义宏，成立）。
- **S6 新限制 L5（登记）**：5 条原语只在**顶层 token 流**生效（`\noexpand` 额外覆盖 `\edef`/`\xdef` 体）。用户宏体（`\def\a{…}`）内的这 5 条会原样落入展开后文本，由 parse 报 `unsupported-command`（实测 `\def\a{\begingroup x\endgroup}\a`、`\def\a{\expandafter}…`、`\def\a{\mathchoice{x}{y}{z}{w}}\a` 均如此）。原因同 S5：展开层只迭代一遍、宏体以文本落盘，不再二次进 gullet。P15 不改展开架构。

## 3. 逐条台账（5 条均已验收：5-Q15 二轮 PASS，绑 `826a85a`）

| # | 条目 | KaTeX 语义 | 取支/行为 | 断言样例 | 限制 | 状态 |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| 1 | `\begingroup` | 开本地作用域 | 作用域栈压栈，零输出 | `\begingroup\def\x{1}\x\endgroup` → `1` | 不参与序列化（L4） | 已验收（5-Q15 二轮 PASS，绑 `826a85a`） |
| 2 | `\endgroup` | 关本地作用域 | 作用域栈出栈，零输出；多余/交叉报 `unexpected-close` | `\begingroup\def\x{1}\endgroup\x` → `\x` 不可见（`unsupported-command`）；裸 `\endgroup` → `unexpected-close` | EOF 未闭合 `\begingroup` → `unclosed-group` @ EOF | 已验收（5-Q15 二轮 PASS，绑 `826a85a`） |
| 3 | `\expandafter` | 先展开第二 token，再处理第一 token | A + B 一次展开重注入，计入守卫 | `\def\a{1}\def\b{2}\expandafter\a\b` → `12`；`\def\a{1}\expandafter\a\R` → `1\mathbb{R}`（spike S5 订正第 3 行原样例） | 仅零参（L2） | 已验收（5-Q15 二轮 PASS，绑 `826a85a`） |
| 4 | `\noexpand` | 抑制一次定义期展开 | `expandBodyTokens` 原样存回；顶层可展开命令零宽消费 | `\def\a{1}\edef\x{\noexpand\a}\def\a{2}\x` → `2`；`\edef\y{\a}` → `1` | 内建/带参宏透传（L3） | 已验收（5-Q15 二轮 PASS，绑 `826a85a`） |
| 5 | `\mathchoice` | 按 D/T/S/SS 取支 | 校验 4 组后恒取 D 支重入展开 | `\mathchoice{a}{b}{c}{d}` → `a`；缺组 → `unclosed-group`/`invalid-macro-definition` | 无样式贯通（L1） | 已验收（5-Q15 二轮 PASS，绑 `826a85a`） |

## 4. 允许 / 禁止路径

**允许**（仅限 `packages/formula-editor/`）：
- `src/kernel/latex/gullet.ts`（M1–M4 主体）
- `src/kernel/latex/parse.ts`（仅当 `\begingroup` 等需要解析层兜底诊断；默认不改）
- `test/p15-tex-primitives.test.ts`（新建）、`test/p15-tex-primitives.dom.test.ts`（新建，如需）
- `test/macros.test.ts` 等既有宏用例：**仅允许追加**；若原有用例因作用域语义必须调整，逐条登记并经 professor 预审

**禁止**：其它包与 `apps/`；`AGENTS.md`；P14 已交付的 6 个源文件（`symbols.ts`/`types.ts`/`parse.ts` 默认不动/`commands.ts`/`layout/operators.ts`）；`docs/` 中除本文件、`specs/EDITOR-008.md` 台账行与 `STATUS.md` 外任何文件；任何推送或新分支。

## 5. 限制登记（已按 professor 裁定定稿）

- **L1**：`\mathchoice` 恒取 D 支，其余三组跳过；不实现 D/T/S/SS 样式选择（单一布局模式，无样式上下文）。
- **L2**：`\expandafter` 仅对零参宏做一次展开；带参宏、`\def` 等作为 B 时原样注入，不保证 TeX 全语义。
- **L3**：内建宏与带参宏在 `\edef`/`\xdef` 体内本就不展开（同 T5 既有语义），`\noexpand` 对其为透传；`\noexpand` 的抑制作用限于 0 参用户宏的定义期展开与顶层可展开命令的零宽消费。
- **L4**：5 条原语均为展开期原语，**不参与序列化**（保存为展开后/取支后内容），与既有宏「展开后保存」一致。
- **L5（spike S6 新增）**：5 条原语只在顶层 token 流生效（`\noexpand` 另覆盖 `\edef`/`\xdef` 体）；用户宏体内的原语按既有单遍展开口径落为文本，由 parse 报 `unsupported-command`，与「用户宏体内嵌套预定义宏不展开」同源（S5）。
- **L6（2026-12-14 13:38 新增，QA D3 派生；2026-12-14 17:10 按 QA T6 订正补全 16 条）**：`\noexpand` 不消费尺寸定界符（**16 条全表**：裸 `\big`/`\Big`/`\bigg`/`\Bigg`、左 `\bigl`/`\Bigl`/`\biggl`/`\Biggl`、右 `\bigr`/`\Bigr`/`\biggr`/`\Biggr`、中缀 `\bigm`/`\Bigm`/`\biggm`/`\Biggm`；实现注释按 l/r 8 条列举，行为覆盖全表）：KaTeX 视其为可展开并零宽丢弃，但本引擎把 `\bigl(`…`\bigr)` 视为配对组，消费左定界符会使 `(` 落单并 `unclosed-group`。故登记为偏差：`\noexpand\bigl(x\bigr)` → `\bigl(x\bigr)`（KaTeX 为 `(x\bigr)`→随后报错）。不影响其余五族判据。
- **已定 R2**：`\endgroup` 不配对/交叉报 `unexpected-close` @ `\endgroup`；EOF 未闭合 `\begingroup` 报 `unclosed-group` @ `ctx.end`（professor 2026-12-14 否决静默容忍）。
- **已定 R1**：`\mathchoice` 恒取 D 支为本包限制（professor 同意，不扩范围）。
- **已定 R3**：`\noexpand` 按 §2-M3 两处语义实现（professor 更正：`emitExpandedToken` 已递归展开 0 参用户宏，无需改展开器架构）。

## 6. 验收与交付

1. **六道门 + 既有门**：全量 vitest、根/包 `tsc` 0、内核浏览器 39、宿主 E2E 26、旧入口 13、AC30 `build:packages` + `verify-kernel-domfree`、旧入口七路径零 diff、lint 0。
2. **专用用例** `test/p15-tex-primitives.test.ts`：5 条逐条「解析/展开 → 结果 → 序列化 → 诊断位置」；重点覆盖 `posMap` 重映射与 `\def` 作用域可见性。
3. **QA 参照**：qa-fx 自 KaTeX v0.19.1 源与 TeX 语义独立构造期望（含 `\expandafter` 顺序、`\mathchoice` 取支、作用域可见性），不采信本台账。
4. **交付格式**：同一 SHA + 改动清单 + 复现命令 + 已测/未测；STATUS.md 记「待QA」。
5. **不得自签**：实现方不出放行；qa-fx 独立 PASS + professor-fx 明确意见后才推送。

## 7. 顺序与风险

1. spike（作用域/posMap/取支）→ 2. M1 `\begingroup`/`\endgroup` → 3. M3 `\noexpand` → 4. M2 `\expandafter` → 5. M4 `\mathchoice` → 6. 用例与六门 → 7. 交 qa。

风险：gullet 主循环改动会波及全部宏用例与诊断位置（最高风险）；`\expandafter` 重注入易破坏 `posMap`，且须计入 `guardExpansion`、处理控制字后空白（`tokenizeLatex` 不吞空白）与内建宏 `pos` 越界；`\mathchoice` 的 D 支取舍可能被 QA 判语义缺失（L1）；`\endgroup` 诊断位置须与 `parse.ts:121,169` 对齐。若 qa 判阻断，按缺陷流程修复或经 professor 裁定改登记为限制。

## 8. 启动条件

- **前置（硬）**：P14（`c87d942`）5-Q14 通过**且已推送**后，才可动 `gullet.ts`；professor 明确**不同意提前并行改代码**。
- 本派单已按 2026-12-14 professor 冻结意见（`c5a1d068`）4 点订正（见文首冻结记录），订正提交为实现的父提交。
- 不与 P14 同提交、不同推送。

## 9. 5-Q15 缺陷修复记录（2026-12-14 13:38，coder-fx）

qa-fx 对 `18cf286` 的独立验收为**失败(3)**（`147600ed-e30e-4801-9992-49a64fe18b28`，报告 `.qa-dflash/acceptance-18cf286/QA-VERDICT.md`），三条均为阻断。修复如下，均已补回归用例：

| 缺陷 | 根因 | 修复 | 回归断言 |
| :--- | :--- | :--- | :--- |
| D1 花括号/环境结束静默吞 `\begingroup` | `groupEnd`/`\end` 无条件出栈 | 出栈前查栈顶类型，`begingroup` 时报 `unexpected-close`，不出栈 | `{\begingroup x}` @14；`{\begingroup}` @12；`\begin{matrix}\begingroup 1\end{matrix}` @27；对照 `{\begingroup x\endgroup}` → `{x}` |
| D2 `\mathchoice` D 支 `\def` 泄漏 | D 支内容直接 splice 无作用域 | D 支两侧注入零宽 `groupStart`/`groupEnd` 哨兵 | `\mathchoice{\def\a{2}}{}{}{}\a` @28；`\def\a{1}\mathchoice{\def\a{2}}{}{}{}\a` → `1`；`\mathchoice{\begingroup x}{}{}{}` @25 |
| D3 `\noexpand` 判据与 KaTeX 双向不符 | 以「函数名近似」判可展开，误判 `\mathchoice` 与 `\frac` 族 | 改为 `NON_EXPANDABLE_COMMANDS` 名单 + 家族归类（分式/字体/间距/函数名/重音/大运算符/文本/环境 可展开；符号/定界符/`\left` 不可展开）；`\mathchoice` 归入不可展开 | `\noexpand\mathchoice{a}{b}{c}{d}` → `a`；`\noexpand\frac{1}{2}` → `{1}{2}`；`\noexpand\mathbb{R}` → `{R}`；`\noexpand\alpha` → `\alpha`；`\noexpand\foo` @9 |

伴随订正：S1 边界句（`}`/`\end` 不可关 `begingroup`）、S3 可展开判据（弃 `isExpandable` 对齐措辞，改家族归类）、S4（D 支为独立组）、新增 L6（尺寸定界符不消费）。S5 归因与 S6/L5 经 qa 接受，不变。

修复后本地探针与专用用例（43 条）全绿；**修复 `826a85a` 已通过 5-Q15 二轮独立验收（PASS，无阻断），并经三签推送 `119706f`（CI 全绿）**。`18cf286` 未推送。
