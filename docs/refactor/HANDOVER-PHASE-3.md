# FormulaX 第三阶段工作包与交接记录

状态：进行中（规格起草与接口探针阶段）。基线 `1028164`（本地与远端一致，阶段二已验收 13/13），分支 `refactor/formulax-next`。
分工（用户指派，2026-12-08）：glm 任阶段 3–5 交付总负责人与唯一产品代码集成负责人；ds-flash 独立 QA；ds-pro 代理技术专家；gpt 缺席。三人直接互发交接、缺陷与复测消息，无需转发或批准。
依据：[AGENTS](../../AGENTS.md)（只读）· [路线图](ROADMAP.md) · [架构](ARCHITECTURE.md) · [KaTeX 覆盖路线](KATEX-COVERAGE.md) · [自动化](AUTOMATION.md) · [CI](CI.md) · [规格索引](specs/README.md) · [第二阶段矩阵](reviews/EDITOR-PHASE-2.md) · [第三阶段 QA 矩阵](reviews/EDITOR-PHASE-3.md)（ds-flash 维护）。

关联规格草案：[EDITOR-005 大运算符、函数、符号、矩阵与分段](specs/EDITOR-005.md) · [EDITOR-006 只读视图与共用布局](specs/EDITOR-006.md) · [ADR-0003 只读视图与共用布局](../adr/0003-readonly-view-shared-layout.md)。

## 子任务表

每个子任务给出负责人、输入、允许写入范围与退出证据；避免同时编辑同一文件，保持 QA 独立。重启后先读本文件，从最后检查点续办，不重复派发。

| 编号 | 子任务 | 负责人 | 输入 | 允许写入范围 | 退出证据 | 状态 |
| --- | --- | --- | --- | --- | --- | --- |
| 3-0 | 规格与 ADR 起草 | glm | ROADMAP、KATEX-COVERAGE、阶段二矩阵 | `docs/refactor/specs/EDITOR-005.md`、`EDITOR-006.md`、`docs/adr/0003-*.md`、本记录、`specs/README.md` | 草案入库并派发评审 | 完成（2026-12-08） |
| 3-P1 | 行为探针（可逆，不落产品代码） | glm | 阶段二内核与布局现状 | 临时探针文件（跑后删除，结果记入本文件 §探针） | 探针命令与输出记录 | 完成（2026-12-08，4+5 用例，见 §探针） |
| 3-R1 | 接口与 ADR 复核 | ds-pro | 005/006/ADR-0003 草案 + 探针结果 | 评审意见（`reviews/EDITOR-PHASE-3-DESIGN.md`，产品代码除外） | 书面放行或修改清单 | 完成（两轮：第一轮 M1–M5 已修订；第二轮 2026-12-08 通过——§8 无剩余阻断项，3-I1/3-I2/3-I3 全部解封，阻断/可并行清单在其 §9.3；两项非阻断遗留即日结清） |
| 3-Q1 | 规格压测与验收矩阵 | ds-flash | 005/006/ADR-0003 草案 | QA 独立用例与矩阵（`reviews/EDITOR-PHASE-3.md`，临时夹具放未跟踪目录或仓库外，沿用阶段二证据归档模式） | 矩阵 + 冲突清单（C3-xx） | 完成（S3-* 已映射 AC 编号；C3-01..20 冲突清单中约 10 项已由规格答复；黑盒基线探针 34 用例 9 过/25 败，失败均为本批未实现命令，属预期；夹具制备中） |
| 3-U1 | 阶段规格确认 | 用户 | 评审与压测汇总 | — | 用户确认阶段三边界 | 完成（2026-12-08，经 gpt 转达选「按路线图收口」：本批=大运算符默认限位、函数与符号、矩阵与分段、工具栏、共享布局与独立只读视图；显式 `\limits`/`\nolimits`、样式切换、装饰、多行环境留后续批次） |
| 3-I1 | 共用绘制路径抽取 + 只读入口 | glm | ADR-0003（经 3-R1 复核与 3-U1 确认） | `packages/formula-editor/src/view/**`、只读入口文件、EDITOR-006 用例 | EDITOR-006 AC01–AC02 用例绿，阶段一、二回归绿 | 完成（`src/view/draw.ts` 抽取共用绘制；`src/readonly.ts` 入口 + `exports["./readonly"]`；AC01/AC02 jsdom 用例 6 条绿；全量 240/240 绿；Playwright Chromium 19/19 绿；本地提交 `7bc194a`） |
| 3-I2 | 大运算符、函数、符号 | glm | EDITOR-005 相应章节 | `packages/formula-editor/src/**`（kernel 符号表、latex、layout、browser）、对应用例 | AC01–AC05、AC10 用例绿；交付随候选附节点类型清单、槽位抽象变更点、依赖图（无反向 import）、无 DOM import 用例、bigop/matrix 往返用例、只读共享布局用例（ds-pro §7 放行证据清单） | 进行中（符号表 `kernel/symbols.ts` + 57 符号/8 函数/4 大运算符与 7 条用例已入库并绿，随 `7bc194a` 提交；parse/serialize/layout 集成由 glm 继续） |
| 3-I3 | 矩阵与分段 | glm | EDITOR-005 相应章节 | 同 3-I2（与 3-I2 不同文件并行，同一文件不并行编辑） | AC06–AC09 用例绿 | 未启动 |
| 3-I4 | 工具栏模板化与演示页 | glm（可拆子代理） | EDITOR-005 §工具栏 | `packages/formula-editor/test/browser/**`、插件与工具栏相关源码 | AC08 用例绿 | 未启动 |
| 3-I5 | 只读视图补全阶段三结构 | glm | 3-I2/3-I3 完成后 | 只读入口与共用绘制 | EDITOR-006 AC03 用例绿 | 未启动 |
| 3-Q2 | 独立验收与复测 | ds-flash | 候选提交 | QA 独立用例 | 全 AC 通过 + 回归证据 | 未启动 |
| 3-R2 | 架构与阶段放行 | ds-pro | 候选提交与 3-Q2 结果 | 评审记录 | 书面放行 | 未启动 |
| 3-D1 | 推送与云端核对 | glm（或获授权队友） | 3-Q2 + 3-R2 + 测试通过 | `vndmea/formulaX:refactor/formulax-next`（仅此远端分支） | 推送 SHA + GitHub Actions 同 SHA 核对绿 | 未启动 |

实施规则沿用：阶段内可多次本地提交；仅在完整阶段通过独立 QA、架构放行且测试通过后推送；npm 发布、合并 `main`、推送其他仓库或权限变更须单独获准。所有 AGENTS.md 只读。可拆分子任务尽量用子代理并行（写入文件范围不重叠为前提）；glm 负责汇总、集成、修复与接续。缺陷直接交 glm（最小复现 + 预期/实际）；架构或接口分歧交 ds-pro；ds-flash 保留拦截权。

## 并行纪律

- ds-flash 独立验收期间不读产品实现；glm 的行为探针为可逆实验，不构成候选实现、不进入提交。
- 3-R1、3-Q1、3-P1 并行；3-I1–3-I5 在 3-U1 确认后开工，同一文件不并行编辑。
- 每个子任务结束在本文件同步状态与证据；发现中断从最后检查点续办。

## 探针（3-P1，可逆）

目标：在规格确认前，用两个代表性结构验证阶段二槽位抽象与布局接口的延展性（阶段二矩阵 §5 已把积分限位与矩阵单元列为设计预留检验项，本轮做实）：

1. **含上下限位的积分/求和**：限位即上下标子行，作用于运算符原子；验证附着、必填、Tab、保存与布局位置关系。
2. **嵌套矩阵**：单元格为多行同构子行槽；验证 Tab 行主序、空单元合法、保存往返与命中。

结果与结论（2026-12-08 执行完毕，探针文件运行后已删除）：

命令：`corepack pnpm exec vitest run packages/formula-editor/test/phase3.probe.test.ts`（仓库根目录；9 用例，4 通过 / 5 失败，失败均为预期缺口记录，非产品缺陷）。

- **探针一（积分/求和限位 = scripts 泛化）：4/4 通过，方向成立。** 合成节点 `scripts{base: row[∑], sub: 空行, sup: 空行}` 走现有内核函数：`getChildRows` 返回 `[base, sub, sup]`；`collectRequiredEmptyRows` 恰为 `[sub, sup]`（基底非空不限位）；`moveNextPlaceholderTarget` 从 `sub` 到 `sup` 再到 `null`（Tab 顺序正确）；嵌套不破坏既有槽位。两项已证实缺口：(a) `canAttachScript` 排除非字母数字符号（`∑` 为 false），合成文档保存串为 `{∑}_{}^{}`——运算符需自有节点类型与 LaTeX 拼写；(b) 阶段二 scripts 布局把上下标放在基底右侧——求和上下居中需要新的限位模式分支。
- **探针二（矩阵）：5/5 证实缺口，泛化是前置条件。** 合成 `matrix{rows: [[c11,c12],[c21,c22]]}` 节点：`getChildRows` 对未知类型**抛 `TypeError: rowRoles[node.type] is not iterable`**（nodes.ts:31），visitRows/布局/Tab 全链路随之崩溃，且嵌套进分数槽时连宿主槽位的必填收集也被中断；`serializeFormulaDoc` 对未知节点**静默丢弃**（输出空串，数据丢失陷阱）。结论：矩阵接入必须先泛化 `rowRoles`/`getChildRows`（有序子行列表或逐单元角色）并给 serializeNode/layoutNode 显式分支；类型系统是唯一防线（运行时无兜底），新增类型漏改任何穷举 switch 会崩或丢数据——需以「无未知类型用例 + 各 switch 穷举」作回归门槛。
- 另一设计后果：一旦矩阵单元成为子行，现行 `collectRequiredEmptyRows` 的「任意非根空行即必填」会把空单元判为必填，与「空单元合法可保存」冲突——需要按槽位的必填谓词（阶段三实现项，已在规格边界注明）。

## 开放问题

1. **阶段边界（已解决，3-U1）。** 用户选「按路线图收口」（2026-12-08，经 gpt 转达）：显式 `\limits`/`\nolimits`、行内/独立样式切换、装饰与多行环境留后续 KaTeX 覆盖批次；KATEX-COVERAGE 阶段三行与 ROADMAP 的差异以此为准，后续批次条目保留登记不删除。
2. **推送远端与凭据。** 本地 `origin` 指向 `git.comacsw.cc/fanwenzhong/formulax.git`，无 `vndmea/formulaX` 远端配置；CI 文档记录云端为 GitHub `vndmea/formulaX`。3-D1 前需确认推送方式与凭据，不假定本机有写权限。
3. **符号间距对既有几何断言的影响（已解决，检查点 7）。** 类别间距改变现有公式（如 `x+1`）的渲染几何；实际受影响仅 stage-two AC05 折行断言一处（S2 清单见检查点 7），语义断言不变（EDITOR-005 §边界与兼容），QA 复核义务已登记。
4. **工具栏矩阵模板参数（本批已按演示页固定模板落地，检查点 7）。** 行列数选择由宿主弹窗或模板参数提供（AGENTS：宿主管理弹窗）；演示页用固定 2×2 模板（11 按钮），编辑器内核不拥有弹窗；宿主弹窗交互留阶段四及以后。

## 检查点

- 2026-12-08（检查点 1）：3-0 完成——EDITOR-005、EDITOR-006、ADR-0003 草案与规格索引更新入库；发现 ds-flash 已在 `reviews/EDITOR-PHASE-3.md` 建立第三阶段 QA 矩阵草案（S3-* 临时编号），其 §6 的 8 项口径问题已在两份规格草案中逐条给出答案；3-R1、3-Q1（映射与冲突反馈）已派发；3-P1 进行中。工作区新增上述文档，暂未提交（待评审意见与规格确认后形成首个本地提交）。
- 2026-12-08（检查点 2）：3-P1 完成——两个探针跑毕并删除文件，结论入 §探针（限位方向成立；矩阵泛化为前置条件，运行时对未知类型无兜底）。收到 ds-pro 接口验收建议（消息 e954bae2）：采纳两处方向并已修订规格——`\limits`/`\nolimits` 纳入 EDITOR-005 本批（显式位置覆盖，AC02 与支持矩阵同步更新）、ADR-0003 采纳 `./readonly` 独立子路径导出；行内/独立样式仍保持单一模式（已写明理由与阶段四再评估）。ds-pro 已建 `reviews/EDITOR-PHASE-3-DESIGN.md`（自跑探针 5/5 + 3 个只读子代理并行复核）。3-Q1 待 ds-flash 回映射与冲突清单。用户确认（3-U1）待评审意见汇总后提交。
- 2026-12-08（检查点 3）：3-U1 完成——用户经 gpt 转达确认「按路线图收口」，范围=大运算符默认限位、函数与符号、矩阵与分段、工具栏、共享布局与独立只读视图；显式 `\limits`/`\nolimits`、样式切换、装饰、多行环境留后续批次。ds-pro 第一轮复核（§8：M1–M5 必改、S1–S6 建议、U1/U2/U3 用户项）与该口径一致，全部吸收：`\limits`/`\nolimits` 全文回退出本批（支持范围、单模式条款、载荷 schema、AC02、语法矩阵、序列化、字形条款），诊断类型命名 `unclosed-environment`/`mismatched-environment`，cases 各列一律左对齐、列数 ≥1 不设上限，矩阵方向键规则（上/下同列跨行、左/右行内跨列），按槽必填谓词、符号表共享与拼写/字形解耦写入实现顺序，函数序列化空格规则（仅后继字母加空格），间距回归须附受影响用例清单并经 QA 独立复核；ADR-0003 补浏览器度量生命周期（调用方负责释放）；C3-22 判据采纳 ds-flash 提案（`rows`/`columns` 有限整数 ≥1，其余 `false` 且原子，不设上限）写入 §工具栏模板载荷。ds-flash 的两条 `\limits` 断言按 M3 降级非本期。已请 ds-pro 第二轮复核（记录阻断 vs 可并行项）、已答复 ds-flash（消息 b328e792 线程）。gpt 转达基线：根 Vitest 227/227 通过、Chromium 基线进行中（仅基线，不作为阶段三验收）。3-I2 符号表子代理已派发；glm 下一步亲自开工 3-I1（共用绘制路径抽取 + 只读入口，优先项）。工作区仍未提交（候选形成时一次性本地提交）。
- 2026-12-08（检查点 4）：3-I1 完成 + 3-I2 数据层落地——`src/view/draw.ts` 抽取共用绘制路径（`appendBox`/占位框/分数线/标记与 SVG 尺寸函数），`svg.ts` 改为消费它（编辑反馈层：光标/选区/激活占位保持原行为，dom 用例与全量回归绿）；新增 `src/readonly.ts` `renderFormula`（parse→layout→共用绘制，`document`/`metrics` 注入，`maxWidth` 共用折行，失败返回诊断不产出视图）与 `package.json` `exports["./readonly"]` + tsup 入口（构建与 dts 验证通过）；符号表子代理交付 `kernel/symbols.ts`（57 符号/8 函数原子/4 大运算符，含 `to`/`rightarrow` 同字形别名与 1.4× 上下限位字形标记）+ 7 条用例。全量 Vitest 29 文件 240/240 绿（基线 234 + 符号 7 + 只读 6）；typecheck 绿。本地提交 `7bc194a`（代码与用例）；规格与交接文档随后提交。实现注记：节点 id 为逐解析实例标识（非稳定、非几何），几何一致性断言按「剥离 `data-fx-*id` 属性后逐盒对比」口径（EDITOR-006 AC01 的几何逐项一致不含 id 属性）；QA 夹具如需 DOM 结构断言同此口径。Playwright Chromium 回归套件运行中。下一步：3-I2 parse/serialize/layout/browser 集成（大运算符与函数原子接入 kernel 节点模型），随后 3-I3 矩阵泛化。
- 2026-12-08（基线证据补记）：gpt 对阶段二基线 `1028164` 完成串行全量复测——Vitest 227/227、编辑器 Chromium 19/19、Runtime Chromium 13/13 全部通过，AGENTS.md、产品代码、测试与锁文件零改动。此为阶段三候选提交（当前本地 `6901e15`）的对照基线；阶段三验收仍须由 ds-flash 在候选提交上独立执行。
- 2026-12-08（检查点 5）：C3-21/C3-13 按 ds-pro 第二轮方向落地并提交（`c103f61`）——`createFormulaEditor` 新增可选 `metrics` 注入（校验非法对象抛 TypeError；缺省 `createBrowserMetrics`；编辑器只销毁自建度量），EDITOR-006 §支持范围与 ADR-0003 后果同步登记「jsdom 固定度量一致性用例可行（剥离实例 id 属性后逐盒对比），Chromium 实测为补充」；新增黑盒用例：完整编辑器（注入固定度量）与 `renderFormula` 同源对比 DOM 结构逐盒一致、盒数相等、编辑侧有光标而只读侧无。C3-13 已写入 EDITOR-005（限位填满后 Tab 沿既有占位顺序移到下一个必填空槽，无空槽不拦截）。ds-pro 另核：C3-23 判已解决（QA 读的是 17:13 旧稿），其反例 3/14 与 S3-B02/B05 已降级非本期，3-I2/3-I3 不再被阻塞。全量 Vitest 242/242 绿、typecheck 绿、构建（含 `./readonly` d.ts）绿。下一步：3-I2 parse/serialize/layout 集成。ds-flash 同日已按 3-U1 降级其矩阵（S3-B01/B02/B05 与反例 3/14；C3-14/15/18/22/23/24 结清，S3-E04 与 C3-22 判据一致），并在 `6901e15` 上跑其只读夹具：阶段二四式通过（3-I1 的独立旁证），阶段三结构仍失败（中间态，不构成验收，等候选 SHA）。另其模板参数夹具（`.qa-dflash/stage3-template-params.test.ts` 31 条）在基线全败，根因：现 `insertStructure` 对未知/非法载荷返回 undefined，`applyCommand` 读 `result.changed` 抛 TypeError——阶段三载荷校验落地时必须改为返回 `false` 且原子（不抛、文档/选区/可撤销三不变），已记为实现注意项；readonly-parity 夹具已改用编辑/只读注入同一固定度量（可选 metrics 已被其独立确认生效），候选交付时告知完整 SHA，QA 将重跑内核 42 + 模板 31 + 只读 31 后再按布局/Chromium/原生 IME 批次验收。
- 2026-12-08（检查点 6）：3-R1 第二轮书面复核通过（消息 4ae1fb3e）——M1–M5/S1–S6 逐条核实，§8 无剩余阻断项，3-I1/3-I2/3-I3 全部解封，阻断/可并行清单在 ds-pro 的 §9.3。两项非阻断遗留当场结清：ADR-0003「后果」措辞改为「现有验收行为与必填参数不改，新增可选 `metrics` 注入为向后兼容的非破坏扩展」；EDITOR-005 C3-13 落点写死——`\int`/`\sum`/`\prod` 末限位（上限位）Tab 移到后继项行内容、`\lim` 下限位 Tab 落后继项，无后继项时落运算符后行内位置（与矩阵末单元移出同一出槽规则），取代检查点 5 的旧口径。C3-21 口径确认：jsdom 逐盒对比（剥离 `data-fx-*id` 后比 DOM 结构）为主、Chromium 为辅；ds-pro 确认其 e954bae2「`\limits` 同期」建议作废，按 M3 后移执行正确。另按 ds-flash 提醒（消息 bd0e924e）把 `readonly.dom.test.ts` 的 unsupported-command 锚从 `\sin`（3-I2 后将成为合法命令）换成 `\varepsilon`（后续批次符号变体，诊断类型与位置断言不变），防 3-I2 落地时误报。QA 已把候选期验收口径记入其矩阵：固定度量逐盒在内部视图入口与公开挂载两层各跑、Chromium 真实公开挂载端到端对照、焦点与会话独立单验。规格评审闭环，3-I2 开工无阻断。
- 2026-12-09（检查点 7）：3-I2/3-I3/3-I4/3-I5 实现与集成完成，完整候选提交就绪并直交双复验——提交链 `eecdbf2`（内核：运算符/函数/符号/矩阵环境 + 布局模块三件 + 54 用例）→ `777ced8`（集成批 16 文件 +623 行：layout 类别间距/字形倾斜/算符矩阵接线与穷举守卫、draw/svg 函数文本渲染与 font-style 可观察、browser 全角归一与 metrics 透传、serialize/nodes never-default、QA 间距缺陷修复、两份子代理测试交付、EDITOR-005 措辞裁定、eslint 忽略 QA 快照区）→ 本提交（检查点 7 文档）。
  - QA 间距缺陷（ds-flash 发现，`777ced8` 修复）：`\sin(x)` 函数与开括号间实测 1/6 em，根因是 spacing.ts 数学类别判定未含定界符组（落 ord、Op→Open 行不可达）。修复为边缘不对称分类：定界符组左缘 Open、右缘 Close（`\left(x\right)` 同路径），`op|open=0` 恢复紧贴、`close|bin` 恢复 2/9 em；新增回归 5 条（spacing.test.ts 2 条 + phase-three.test.ts 布局 3 条，浮点累加用容差断言）。
  - 子代理交付：`test/phase-three.dom.test.ts`（jsdom 8 用例：AC03 编辑/只读逐盒一致、font-style 可观察、矩阵占位与编辑流、非法载荷原子性、运算符模板流、环境诊断、`\sin x` 序列化含空格往返）；`test/browser/main.ts` 工具栏（11 按钮经 insertStructure，位置不破坏 EDITOR-001/002 焦点序断言）+ `test/browser/phase-three.spec.ts`（Playwright 7 用例）。
  - 证据（`777ced8`，工作树与提交内容一致）：全仓 Vitest 34 文件 309/309（node+jsdom）；Playwright Chromium phase-three 7/7、editor 10/10、stage-two 9/9；QA 独立夹具 jsdom 168/168（内核 42/模板 31/导航 9/原子键入 5/只读 31/视图逐盒 37/布局 13）+ Chromium 入口 17 过 0 败 1 跳（原生 IME 手动入口）；typecheck/lint/构建（含 `./readonly` d.ts）全绿；QA 提交级快照另核 `eecdbf2` 内核 87/87、只读/视图逐盒 68/68（该提交 draw 未输出函数/算子文本，非完整候选）。
  - S2 受影响用例清单（QA 复核义务）：stage-two.test.ts AC05 折行断言——ord|bin 2/9 em 间距使 `a+` 超过 maxWidth 25 提前折行，期望行改 `[[0,1],[1,2],[2,3],[3,5],[5,6]]`（原 `[[0,2],[2,3],[3,5],[5,6]]`）；断言意图不变（折行 + 超宽保留）。间距缺陷修复不涉该夹具（无定界符）。
  - 设计决策（登记）：`\lim` 带上限位 → duplicate-script（仅有下限位）；运算符同位限位重复同诊断；限位子行字号 0.68×；算符右侧限位 gap 0.07×、上下堆叠 vgap 0.1×；矩阵列距 0.25×（cases 钉死 0.25 em 验收契约）、行距 0.1×、定界标记宽 0.3×；定界符组边缘类别左 Open 右 Close；间距表 Open 行全 0、Close 行同 Ord 行；函数后继字母加空格（序列化）；同字形别名按导入拼写。
  - 工具注记：Playwright 须自包根运行 `PLAYWRIGHT_BROWSERS_PATH='D:\Program Files\Playwright' corepack pnpm exec playwright test --config test/playwright.config.ts <spec>`——`corepack pnpm exec` 会把 cwd 重置到包根而 config 搜索仅限 cwd（子代理查明根因；后续批次可在包根加 re-export config 修复）；webServer（vite，4275 strictPort）偶发残留进程致下次运行端口冲突，复跑前查 `netstat -ano | grep 4275`。本轮交付前已确认端口空闲、无本项目残留进程（存活 node 进程均属他项目/系统服务：whistle 代理、yunjuan 的 vite、Codex 运行时）。
  - 重启点（下一项与唯一负责人）：完整候选 SHA 已直交 ds-flash（同 SHA 独立验收：复跑 168 + Chromium、核阶段二回归与 S2 用例、IME 批次）与 ds-pro（同 SHA 书面技术放行：保存无丢节点、布局无崩溃、模板原子 false、新测试与间距修正复核）；两者同 SHA 双放行后由 glm 推送 GitHub `vndmea/formulaX:refactor/formulax-next`（非 origin），ds-flash 核对同 SHA Actions；其后 glm 开启阶段四（范围按 ROADMAP；宿主/发布权限等用户决策点单独汇总推荐方案）。
- 2026-12-09（检查点 8）：阶段三收口——推送完成、云端验证通过，阶段交付闭环。`309d708`（309d708c6a9a67f62b41caf9258be3ada09b91b1）已推送 GitHub `vndmea/formulaX:refactor/formulax-next`（fast-forward `1028164..309d708`，13 提交；未强推，`main`/Pages/npm/分支保护/仓库设置均未动，`origin` 未碰，推送走 URL 直推；推送前 dry-run 验证凭据）。推送前亲自复核双签：ds-flash QA 通过（`reviews/EDITOR-PHASE-3.md` 首行 + §5 批次 1–4 同 SHA 全绿，含原生 IME 批次）与 ds-pro 技术放行（`reviews/EDITOR-PHASE-3-DESIGN.md` §10.3，四口径书面放行、无阻断项）；推送后 `ls-remote` 核对远端 SHA 一致。GitHub Actions run 48209140073（Refactor CI，触发于 `309d708`）五项作业全部成功：Lint、Typecheck、Vitest、Package build、Playwright runtime (Chromium)——https://github.com/vndmea/formulaX/actions/runs/48209140073（glm gh 直读结论；ds-flash 同 SHA 云端核对结论待其回报）。本检查点为本地提交，随阶段四批次一并推送；远端验证态保持 `309d708` 不动，避免破坏已核对的同 SHA 状态。
  - 遗留登记：① ds-pro 非阻断观察（§10.3）——`delimiters.open`/`scripts.role` 为编译期窄字面量并集、无运行时守卫；仅宿主 `as any` 恶意注入可达（序列化出 `undefined` 串或降级圆括号），不崩溃不丢合法数据；排阶段四 polish 批补对称守卫。② 全角归一化未在阶段三结构内原生复跑（本机全/半角切换为「无」；阶段二 004-AC06 原生实测 + 阶段三合成夹具 S3-F02 已覆盖，QA 已如实记录）。
  - 下一项与负责人：glm 汇总阶段四首个宿主接入推荐方案（宿主选择 + 发布入口策略，用户决策点）并起草 EDITOR-007；ds-flash 回云端核对结论；阶段四起交接记录转新 HANDOVER 文档。
