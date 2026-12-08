# FormulaX 第二阶段独立验收矩阵（EDITOR-003 / EDITOR-004）

状态：已执行独立验收（2026-12-08）。13 项全部通过；`004-AC06` 的原生全角 `ｘ２` 已用微软拼音实测（该输入法逐字符组合，故 `ｘ２` 为两次确认；单次组合路径由 DOM 回归覆盖），中文确认、取消组合与整段拒绝亦已实测。未改产品、其它文档、Git 索引或远端。基线 `4bbe81e`，分支 `refactor/formulax-next`；候选为已暂存但未提交的 `packages/formula-editor` 与阶段二文档，QA 临时夹具位于未跟踪目录 `.qa-dpsk/`。
编写：QA-dpsk。范围：EDITOR-003 AC01–AC06（2A，6 项）与 EDITOR-004 AC01–AC07（2B，7 项），共 13 项。2A 与 2B 全部通过后一次推送。
依据：[AGENTS](../../../AGENTS.md) · [KaTeX 覆盖路线](../KATEX-COVERAGE.md) · [EDITOR-003](../specs/EDITOR-003.md) · [EDITOR-004](../specs/EDITOR-004.md) · [架构](../ARCHITECTURE.md) · [路线图](../ROADMAP.md) · [规格索引](../specs/README.md) · [第一阶段矩阵](EDITOR-001-PHASE-1.md)。
方法：逐条把 SPEC 的可观察结果转成判定断言；按内核、固定字体度量布局、DOM 事件、Chromium 键鼠/剪贴板、Windows 实机输入法分层；正式用例与 QA 独立用例分别记录，合成输入法事件不替代原生验收。

## 0. 阶段口径

- **范围与顺序。** 2A 为根式、上下标、配对括号（EDITOR-003）；2B 为范围/结构选区、结构化删除、LaTeX 剪贴板、自动折行与输入法（EDITOR-004）。2A 通过后进入 2B 联调，13 项全部通过、第一阶段回归通过、自动化接线核对完成后，合并阶段提交并一次推送。
- **继承约束。** 独立挂载、实例隔离、仅保存 LaTeX、导入失败保留文档/选区/历史、无 DOM 内核入口、零第三方运行时依赖，均继续适用。
- **判定记号。** **通过** 需该条全部断言成立且有可复现用例与证据；**失败** 为可复现的不符合；**阻塞** 为环境或依赖缺失；**未测** 必须列明原因。不得删弱断言、跳过用例或关闭检查规避失败。
- **非门槛。** 积分限位、装饰标注、矩阵单元只作为 2A 子行与槽位抽象的**设计预留检验项**（第 5 节），不是本阶段功能或 AC 门槛。
- **状态。** 13 项已执行并全部通过：`003-AC01` 至 `003-AC06`、`004-AC01` 至 `004-AC07`。`004-AC06` 的原生全角确认已用微软拼音实测，逐字符组合的粒度说明见 §9.3。正式与独立用例、日志和逐项证据见第 9 节。

## 1. 2A 矩阵（EDITOR-003）

| 编号 | 最小操作 | 通过断言（缺一不可） | 验证/证据 | 重点边界 | 状态 |
| --- | --- | --- | --- | --- | --- |
| 003-AC01 | 导入 `\sqrt[3]{\frac{a}{b}}`，保存，用保存串重开 | 导入成功；保存串为 `\sqrt[3]{\frac{a}{b}}` 或语义等价且根指数/被开方项/分数槽一致；重开结构等价；串内无占位或编辑元数据 | 正式 `stage-two.test.ts` 的 AC01/02/04 往返表；`stage-two.spec.ts` AC01/06；QA `003-AC01`。见 §9.1、§9.2 | `\sqrt` 与 `[` 之间的空白；嵌套根式；根指数与被开方槽的顺序 | 通过 |
| 003-AC02 | 分别导入 `x^2_n`、`{ab}^2`、`x^2^3` | 前两者保存为 `x_{n}^{2}`、`{ab}^{2}`；单字符参数加花括号，先下标后上标，多项底数保组；`x^2^3` 返回第二个 `^` 的位置诊断（字符索引 3），原文档/选区/历史不变，不部分应用 | 正式 `stage-two.test.ts` 的 AC02/04 诊断；QA `003-AC02`。见 §9.1、§9.2 | `x_n^2`、`x^{2}_{n}`、重复下标、`^2` 缺底数、结构作底数 | 通过 |
| 003-AC03 | 插入带根指数的空根式，填 `3`，Tab，填 `x`；删空 `x` 后保存 | 插入后光标在根指数且两槽有占位；Tab 到被开方项；删空恢复占位；保存为 incomplete 并定位被开方项；根指数 `3` 保留；平方根模板从被开方项开始 | 正式 `stage-two.test.ts` AC03；`stage-two.spec.ts` AC03；QA `003-AC03`（含删空根指数与被开方项）。见 §9.1、§9.2 | 删空根指数应保存失败并定位根指数；Tab 经过空槽；嵌套根式 | 通过 |
| 003-AC04 | 键入 `(x+1)`；导入 `[\frac{a}{b}]`、`\left[\frac{a}{b}\right]`、缺少 `\right` 的输入 | 左括号插入配对模板且光标进入内容；内容末尾右括号退出模板，保存 `(x+1)`；固定括号与 `\left`/`\right` 伸缩括号分别保留、不互相改写；缺 `\right` 返回位置诊断并保留当前会话 | 正式 `stage-two.test.ts` 的 AC04 往返与诊断；`stage-two.spec.ts` AC04；QA `003-AC04`（含空括号与错配边界）。见 §9.1、§9.2 | 嵌套括号；错配 `\left(`/`\right]`；空括号语义；`\left.` 等不可见定界符不在本期 | 通过 |
| 003-AC05 | 在 `x` 后用键盘和插件分别附加上标，键入 `2`，各撤销两次 | 两条入口均得到 `x^{2}`；插件经同一编辑命令；第一次撤销移除 `2`，第二次移除上标结构并恢复 `x` 后光标；事务数与选区正确 | 正式 `stage-two.test.ts` AC05；`stage-two.spec.ts` AC05；QA `003-AC05`。见 §9.1、§9.2 | 非折叠/多项目选区的绑定；`_` 同侧重复；无底数诊断；插件命令接口 | 通过 |
| 003-AC06 | 点击嵌套根式、固定/伸缩括号及分数中的各个槽 | 命中行与 offset 与可见内容一致；点击后键入落入该槽；根号横线覆盖被开方项，上下标在底数正确侧；嵌套结构可独立编辑 | 正式 `stage-two.test.ts` AC06 度量；`stage-two.spec.ts` AC01/06 真实点击与重开；QA `003-AC06`。见 §9.1、§9.2 | 前置符号造成的横向偏移；根号横线/括号边框命中；分子分母邻接；2B 折行后的命中 | 通过 |

## 2. 2B 矩阵（EDITOR-004）

| 编号 | 最小操作 | 通过断言（缺一不可） | 验证/证据 | 重点边界 | 状态 |
| --- | --- | --- | --- | --- | --- |
| 004-AC01 | 在 `abcd` 中反向拖选 `bc`，输入 `x`，撤销，重做 | 得到 `axd`；撤销恢复 `abcd` 及反向选区（锚点在右、可动端在左）；重做恢复 `axd` 与光标；整个替换为一次事务 | 正式 `stage-two.test.ts` AC01；`stage-two.spec.ts` AC01；QA `004-AC01`。见 §9.1、§9.2 | 正向/反向；同逻辑行项边界；端点落在项内；折行后的视觉位置 | 通过 |
| 004-AC02 | 对 `a\frac{b}{c}d` 从分子拖到分母并复制；另从分子拖到 `d` 之后 | 第一种选中整个分数并复制 `\frac{b}{c}`；第二种提升到共同根行，复制 `\frac{b}{c}d`，前缀 `a` 保留；不出现部分分子/分母 | 正式 `stage-two.test.ts` AC02；`stage-two.spec.ts` AC02；QA `004-AC02`。见 §9.1、§9.2 | 分母到分子；根行起点到分子；同一行内跨项；嵌套分数 | 通过 |
| 004-AC03 | 分数后按两次 Backspace；分数前用 Delete 重复；撤销其中一次删除 | 第一次按键只高亮结构，不改文档/历史；第二次删除并记一次事务；撤销恢复完整分数及删除前选区；Backspace 与 Delete 对称 | 正式 `stage-two.test.ts` AC03；`stage-two.spec.ts` AC03；QA `004-AC03`（双向、空槽、结构首尾）。见 §9.1、§9.2 | 光标在槽内 vs 贴着结构；空槽；结构位于行首/行尾；已选中结构时再按键 | 通过 |
| 004-AC04 | 剪切完整根式并粘贴到另一编辑器；在有效选区粘贴 `\sqrt{x` | 剪贴板文本精确为 `\sqrt{x}`（仅 LaTeX）；剪切仅在写入成功后删除，源实例记一笔删除事务；目标粘贴记一笔插入事务；失败粘贴保留目标内容/选区/历史并定位未闭合输入；有可见反馈 | 正式 `stage-two.test.ts` AC04；`stage-two.spec.ts` AC04；QA DOM 4 条 AC04（精确 LaTeX、写入失败不删、空白/坏语法、空槽可编辑）与 C2-01 1 条；Chromium C2-01/空白。见 §9.1、§9.2 | 剪贴板写入失败不得删除（C2-01）；含空必填槽选区（C2-01）；无选区粘贴；粘贴可解析但不可保存的文本 | 通过 |
| 004-AC05 | 把含 `a+\sqrt{x}` 及后续项的容器缩到三行，从中间行向下再向上 | 按容器宽度在顶层项间折行，结构完整（`\sqrt{x}` 不被拆开）；保存串与宽容器一致、无 LaTeX 换行命令；宽度变化保留逻辑选区；上下键到目标视觉行最近横坐标；超宽结构可横向滚动 | 正式 `stage-two.test.ts` AC05；`stage-two.spec.ts` AC05；QA `004-AC05` 与插件命令 DOM。见 §9.1、§9.2 | 单个结构宽于容器；折行点落在结构边界；折行后命中；`aligned` 显式分行属后续，不在本期 | 通过 |
| 004-AC06 | 确认全角 `ｘ２`；另一次取消组合；再确认不支持的汉字 | 第一次只写入一次 `x2`，一次撤销恢复原选区；取消与拒绝均保留原文、选区和历史；拒绝有可见反馈；组合期间公式与历史不变 | 合成：正式 `stage-two.dom.test.ts` 与 QA DOM 4 条全部通过；原生：中文确认、取消、整段拒绝通过；全角 `ｘ２` 通过（微软拼音逐字符各一次组合：`compositionend` 的 `data` 分别为 `ｘ`、`２`，每次确认各写入一次，各一次撤销恢复其原选区；单次组合 `ｘ２` 由 DOM 回归覆盖）。见 §9.3 | 混合串 `x中`（C2-04）；组合覆盖选区；全角 `＋－＝`；重复组合；实例隔离见 004-AC07 | 通过（原生逐字符组合） |
| 004-AC07 | 两个实例分别执行方向键、输入法组合及撤销，随后销毁其一 | 仅焦点实例接收按键、组合与选区变化；另一实例文档/选区/历史不变；销毁后另一实例仍可编辑；无跨实例监听或全局注册表 | 正式 `stage-two.dom.test.ts` AC06/07；QA DOM `004-AC07`；QA Chromium `004-AC07`；原生输入法期间第二实例始终为 `cd`。见 §9.1、§9.2、§9.3 | 销毁聚焦实例；组合进行中销毁；方向键跨实例边界；隐藏工具栏下的焦点顺序 | 通过 |

## 3. 重点压测清单

- **上下标绑定。** 折叠光标贴在底数后、非折叠选区、多项目选区、完整结构作底数；`x_n^2` 与 `x^2_n` 规范化一致；同侧重复与缺失底数诊断；上下标槽的 Tab 顺序与空槽必填；键入 `2` 与撤销两次的事务边界。QA 用例区分“插入结构”和“键入参数”两次事务。
- **固定与伸缩括号。** 键入左括号生成配对模板、右括号在内容末尾退出；固定 `(...)`/`[...]` 与 `\left...\right` 分别往返；嵌套与错配；缺 `\right` 诊断位置；空括号按 C2-03 保留必填槽，加载可显示，保存失败并定位内容槽；括号内容槽的 Tab 与占位。
- **根指数。** `\sqrt{x}` 与 `\sqrt[3]{x}` 两种模板；根指数为第一个必填槽、被开方项第二；删空根指数与被开方项分别定位；根指数只在 `\sqrt` 后紧跟方括号时识别；嵌套根式与分数中的根式。`\sqrt` 后方空白：解析器当前接受，记录为非门槛观察，不据此判 AC 失败。
- **跨槽拖选。** 锚点/可动端方向；同一逻辑行按项边界；不同逻辑行提升到最近共同行并覆盖完整结构；分子拖到分母选中整个分数；分子拖到根行 `d` 之后覆盖分数与 `d`；选中完整结构再复制；拖选后再键入替换；撤销恢复方向与端点。
- **纯 LaTeX 剪贴板。** 复制/剪切文本精确、无占位或元数据；剪切先写后删，写入失败不删；含空必填槽选区的反馈路径；粘贴完整解析后一次性替换，失败不改文档/选区/历史并定位错误；无选区在光标处插入；跨实例各记一笔事务。真实剪贴板权限与安全上下文已由 Chromium 用例覆盖。
- **折行与显式多行。** 只在顶层项之间自动换行；完整结构不被拆开，超宽结构横向滚动；折行只改显示，保存串不插入换行命令；改宽保留逻辑选区；上下方向键优先当前结构同方向相邻槽，其次目标视觉行最近横坐标；`aligned`/`\\` 显式分行不在本期。
- **Windows 输入法。** 组合开始/更新/结束期间文档与历史不变；确认后一次提交、一次撤销；取消组合不改文档/选区；全角字母数字与 `＋－＝` 映射 ASCII；不支持字符有反馈；混合串整段拒绝；组合覆盖选区；两个实例只由焦点实例接收。原生实测记录见 §9.3：全角 `ｘ２` 需先临时启用全/半角快捷键（或经输入法菜单切全角），微软拼音逐字符组合，验证后已恢复设置并读回。
- **实例隔离。** 方向键、组合、撤销、销毁均只影响焦点实例；隐藏输入框的全局监听已按实例 `AbortController` 隔离；QA DOM 与 Chromium 双实例用例均通过。

## 4. 规格冲突与已确认口径

| 编号 | 原冲突/歧义 | 已确认口径 | 验收落点 | 状态 |
| --- | --- | --- | --- | --- |
| C2-01 | “可保存选区”与“含空必填槽反馈”未说明 copy/cut/paste 边界 | 仅可保存片段允许复制/剪切；含空必填槽时不写剪贴板、不删除、保留公式/选区/历史并给出可见反馈；剪切仅在写入成功后删除；粘贴先完整解析，可解析的空槽结构保留占位并可继续编辑；空文本或纯空白跳过；语法失败原子保留内容/选区/历史并提示错误位置；无选区在光标处插入 | AC04；QA C2-01 与 AC04 DOM/Chromium | 已澄清、已落实 |
| C2-02 | 非折叠、多项目选区是整体作底数，还是只作用于最后一项 | 非折叠多节点选区整体加组作底数，例如 `{ab}^{2}`；单项保持该项；撤销恢复原选区；跨逻辑行的范围行为按 2B 联调口径执行 | AC02/AC05；内核与 Chromium | 已澄清、已落实 |
| C2-03 | `()` 与 `\left(\right)` 是否作为合法空定界对 | 空括号加载后显示必填内容槽，可继续编辑；保存失败并定位内容槽；不因 KaTeX 接受空定界对而放宽本产品规则 | AC04；QA 空括号用例 | 已澄清、已落实 |
| C2-04 | 组合串 `x中` 是部分提交还是整串拒绝 | 确认文本含任一未支持字符时整段拒绝；保留公式、选区与历史，并给出可见反馈；不产生部分输入 | AC06；合成 DOM 与原生中文拒绝 | 已澄清、已落实 |

以上口径已写入 `docs/refactor/specs/EDITOR-003.md` 与 `EDITOR-004.md`，本轮按此执行。

## 5. 未来作用域预留检验项（非本阶段门槛）

| 未来作用域 | 2A 设计探针（现在可验证） | 判定与边界 |
| --- | --- | --- |
| 积分/求和限位 | 上下标槽作为任意底数的通用子行：`\frac{a}{b}^2`、`(\frac{a}{b})^2` 可插入、Tab、保存、重开；上下标节点不假设底数只能是单字符 | 只检查通用子行与槽位顺序；`\int`/`\sum` 及 `\limits` 不在本期功能，不判 AC 失败 |
| 装饰标注 | 嵌套根式、括号、分数中的子行遍历与 Tab：`\sqrt{\frac{a}{b}}`、`(\sqrt{x})`、`\frac{\sqrt{x}}{b}` 结构保持 | 只检查多级子行可遍历、可保存；`\hat`/`\overline` 的注释行不实现，不判 AC 失败 |
| 矩阵单元 | 多槽结构的有序槽位：根指数+被开方项、上下标两侧、括号内容在同一套 slot 接口下工作；结构保存/重开不依赖固定槽数 | 只检查槽位抽象可扩展；矩阵行/列/单元格不实现，不判 AC 失败；若抽象不足，记为阶段 3 前设计风险 |

## 6. 用例计划与执行结果

| 用例组 | 覆盖 | 层/环境 | 文件与状态 |
| --- | --- | --- | --- |
| K6 结构与命令 | 003 AC01–AC05；根式/上下标/括号编解码、槽位、Tab、保存、诊断 | Vitest `node` | `packages/formula-editor/test/stage-two.test.ts`，18 条通过 |
| L1 固定度量布局/命中 | 003 AC06；根号横线、脚标、括号轮廓、嵌套命中 | Vitest + 固定 `FormulaMetrics` | `stage-two.test.ts` AC06 与 `.qa-dpsk/stage2.acceptance.test.ts` `003-AC06`，通过 |
| K7 选区/删除/剪贴板内核 | 004 AC01–AC04；范围/结构选区、删除事务、序列化、粘贴原子性 | Vitest `node` | `stage-two.test.ts` AC01–AC05 与 QA 独立内核，通过 |
| D6 选区/删除 DOM | 004 AC07 双实例；QA DOM 还覆盖 AC06、C2-01、AC04；AC01–AC03 的拖选/删除由 K7 与 P7 覆盖 | Vitest `jsdom` | `.qa-dpsk/stage2.acceptance.dom.test.ts`，11 条通过；D6 未单独覆盖 AC01–AC03 |
| D7 剪贴板/输入法协议 | 004 AC04、AC06、AC07；ClipboardEvent、composition 事件顺序 | Vitest `jsdom` + 事件模拟 | `packages/formula-editor/test/stage-two.dom.test.ts` 1 条与 QA DOM 11 条，合成部分通过；原生部分见 M1 |
| P6 结构编辑 Chromium | 003 AC01–AC06；真实点击、键盘、Tab、重开 | Playwright（现有编辑器配置） | `packages/formula-editor/test/browser/stage-two.spec.ts`，通过 |
| P7 选区/剪贴板 Chromium | 004 AC01–AC04；真实拖选、剪贴板授权、跨实例 | Playwright | `stage-two.spec.ts` 与 `.qa-dpsk/browser/stage2.qa.spec.ts`，通过 |
| P8 折行/双实例 Chromium | 004 AC05、AC07；改宽、方向键、销毁 | Playwright | `stage-two.spec.ts` AC05/AC07 与 QA Chromium，通过 |
| M1 Windows 输入法实机 | 004 AC06；确认、取消、拒绝、全角、实例隔离 | Windows + Chromium + 系统输入法人工 | 中文确认/取消/拒绝通过；原生全角 `ｘ２` 通过（逐字符两次组合），详见 §9.3 |

- **可执行性结论。** 13 项均已通过。`004-AC06` 的合成事件协议回归与原 Windows 原生输入法验收均完成；原生全角需临时启用全/半角快捷键，验证后已恢复原设置并读回。
- **当前状态。** 阶段二候选已交付并完成本轮独立验收，13 项全部通过；正式与独立用例结果见 §9.1，逐项映射见 §9.2。未改产品、索引或远端。
- **回归门槛。** 第一阶段 QA 回归 36/36；正式包内 Vitest 55/55；正式 Chromium 19/19；QA 独立 22/22；QA Chromium 17/17；Runtime Chromium 13/13。根 `pnpm test` 全量与推送后 CI 本轮未重跑，按本轮授权只做上述入口。
- **证据要求。** 失败记录提交、Node/pnpm、Chromium/输入法版本；浏览器用例保留 trace 或截图；剪贴板记录实际文本；输入法记录系统与输入法版本、步骤、预期、实际；固定度量用例记录字体与度量参数。

## 7. 开放问题

1. **C2-01 空必填槽选区的剪贴板口径。** 已锁定：仅可保存片段允许 copy/cut；含空必填槽不写剪贴板、不删除、保留选区与历史并反馈；paste 接受可解析空槽结构，空白跳过，语法失败原子保留。无剩余开放问题。
2. **C2-02 非折叠选区的上下标绑定。** 已锁定：多节点选区整体加组作底数，单项保持该项，撤销恢复原选区；跨逻辑行范围按 2B 联调执行。无剩余开放问题。

C2-03、C2-04 已同样锁定并写入 SPEC；当前无影响交付的开放问题。

## 8. 只读核对记录

- 工作区 HEAD `4bbe81e`，分支 `refactor/formulax-next`；`git status --short` 显示阶段二候选与文档为已暂存改动，`.qa-dpsk/` 与本文件为未跟踪；QA 未执行 `git add`、提交、推送或远端操作。
- 本轮运行环境：Windows 11 Home China 10.0.26300；Node v22.23.4；pnpm 9.12.3；Playwright 1.59.1；Chromium for Testing 148.0.7778.96；Microsoft Pinyin（`zh-Hans-CN`）。
- 本轮日志：`.qa-dpsk/phase2-vitest.log`、`phase2-playwright.log`、`phase2-qa-regression.log`、`phase2-runtime-regression.log`、`qa-stage2-independent.log`、`qa-stage2-browser.log`、`phase2-vitest-after-fix.log`、`qa-stage2-independent-after-fix.log`、`phase2-native-fullwidth.log`。历史 `qa-stage2-kernel.log` 为首轮夹具错误记录（1 失败/11 通过），修正夹具后由 `qa-stage2-independent.log` 的最终 22/22 取代，非产品缺陷。
- 本文件只更新 QA 矩阵；未改产品、其它文档、Git 索引或远端，未删除 QA 临时夹具。

## 9. 验收证据

### 9.1 自动化结果

| 入口 | 结果 | 日志/备注 |
| --- | --- | --- |
| 正式包内 Vitest `corepack pnpm exec vitest run packages/formula-editor/test` | 55/55 通过（21 kernel、18 stage-two、1 stage-two DOM、15 editor DOM） | `.qa-dpsk/phase2-vitest.log` |
| 正式 Chromium `corepack pnpm exec playwright test --config packages/formula-editor/test/playwright.config.ts` | 19/19 通过（第一阶段 10、阶段二 9） | `.qa-dpsk/phase2-playwright.log` |
| QA 独立 Vitest（`.qa-dpsk/vitest.config.mts`，含 `stage2.acceptance.test.ts` 与 `stage2.acceptance.dom.test.ts`） | 22/22 通过（内核 11、DOM 11） | `.qa-dpsk/qa-stage2-independent.log` |
| QA Chromium（`.qa-dpsk/playwright.config.ts`，含 `browser/stage2.qa.spec.ts`） | 17/17 通过（第一阶段 14、阶段二 3） | `.qa-dpsk/qa-stage2-browser.log` |
| 第一阶段 QA 回归 | 36/36 通过 | `.qa-dpsk/phase2-qa-regression.log` |
| Runtime Chromium 回归 | 13/13 通过 | `.qa-dpsk/phase2-runtime-regression.log` |
| 候选含 `browser.ts` 归一化修正后复跑 | 正式 Vitest 55/55；QA 配置 58/58（4 文件，含阶段二独立用例） | `.qa-dpsk/phase2-vitest-after-fix.log`、`.qa-dpsk/qa-stage2-independent-after-fix.log` |

### 9.2 逐项证据映射

| AC | 正式用例 | QA 独立用例 | 结论 |
| --- | --- | --- | --- |
| 003-AC01 | `stage-two.test.ts` AC01/02/04 往返表；`stage-two.spec.ts` AC01/06 | `003-AC01 round-trips an indexed radical with a nested fraction` | 通过 |
| 003-AC02 | `stage-two.test.ts` AC02/04 诊断；AC01/02/04 往返表 | `003-AC02 normalizes scripts and preserves state on diagnostics` | 通过 |
| 003-AC03 | `stage-two.test.ts` AC03；`stage-two.spec.ts` AC03 | `003-AC03 fills, tabs, locates and deletes both indexed-root slots` | 通过 |
| 003-AC04 | `stage-two.test.ts` AC04 往返与诊断；`stage-two.spec.ts` AC04 | `003-AC04 creates, closes and distinguishes fixed and stretchy brackets` | 通过 |
| 003-AC05 | `stage-two.test.ts` AC05；`stage-two.spec.ts` AC05 | `003-AC05 attaches scripts to a collapsed base and a whole range` | 通过 |
| 003-AC06 | `stage-two.test.ts` AC06 度量；`stage-two.spec.ts` AC01/06 点击 | `003-AC06 places radical marks and script slots geometrically` | 通过 |
| 004-AC01 | `stage-two.test.ts` AC01；`stage-two.spec.ts` AC01 | `004-AC01 replaces a reverse selection...` | 通过 |
| 004-AC02 | `stage-two.test.ts` AC02；`stage-two.spec.ts` AC02 | `004-AC02 promotes cross-slot selections...` | 通过 |
| 004-AC03 | `stage-two.test.ts` AC03；`stage-two.spec.ts` AC03 | `004-AC03 stages structural deletion for Backspace and Delete` | 通过 |
| 004-AC04 | `stage-two.test.ts` AC04；`stage-two.spec.ts` AC04 | 精确 LaTeX、剪贴板写入失败、空白/坏语法、空槽 4 条 AC04 DOM 与 C2-01 1 条；Chromium C2-01 与空白 | 通过 |
| 004-AC05 | `stage-two.test.ts` AC05；`stage-two.spec.ts` AC05 | `004-AC05 wraps only top-level items...`；插件命令 DOM | 通过 |
| 004-AC06 | `stage-two.dom.test.ts` 合成组合 1 条 | 全角一次提交与撤销、取消、整段拒绝、组合期间不变 4 条 DOM；原生结果见 §9.3（全角 `ｘ２` 通过） | 通过（原生逐字符组合；单次组合由 DOM 覆盖） |
| 004-AC07 | `stage-two.dom.test.ts` AC06/07 | `004-AC07 isolates direction keys, composition and destroy...`；QA Chromium 双实例 | 通过 |

### 9.3 Windows 原生输入法实测（004-AC06）

环境：Windows 11 Home China 10.0.26300；Chrome for Testing 148.0.7778.96；Microsoft Pinyin（`zh-Hans-CN`）；QA 夹具 `http://localhost:5199/ime.html`（`.qa-dpsk/browser/ime.html`、`ime.ts`，Vite 端口 5199）；两个实例分别加载 `ab`、`cd`。

已实测通过：

- **中文确认与整段拒绝。** 在中文模式输入 `zhong`，捕获真实 `compositionstart`、逐字 `compositionupdate`（`z`→`zh`→`zho`→`zhon`→`zhong`）、`insertCompositionText`；候选确认后 `compositionupdate`/`compositionend` 的 `data` 为 `中`。公式保持 `ab`，选区仍为 `offset: 2`，`save` 为 `{ok:true,latex:"ab"}`，`canUndo:false`，输入框值清空；可见状态文本为 `This input contains unsupported characters.`；第二实例保持 `cd`。符合 C2-04 整段拒绝和 AC07 实例隔离。
- **取消组合。** 在组合 `zhong` 期间按 Esc，捕获 `compositionend` 的 `data` 为空串；公式仍为 `ab`，选区仍为 `offset: 2`，`canUndo:false`，状态为空，第二实例仍为 `cd`。符合取消保留原状态。
- **组合期间不变。** 上述组合过程中每次 `input` 事件的 `latexBefore`/`latexAfter` 均为 `ab`，没有事务或历史变化。
- **全角 `ｘ２` 确认（本轮补验，原生真实事件）。** 先经支持的 Windows 界面临时把“微软拼音 > 按键 > 全/半角切换”从“无”改为“Shift + 空格”（原值读取 `EnableFullHalfWidthSwitchKey=0`；验证后已改回“无”并读回 `Shift+空格 Selected=False`、`无 Selected=True`、注册表 `=0`）。在英语模式按 `Shift+Space` 进入全角（全角状态由随后的组合数据 `ｘ`、`２` 印证；任务栏输入法菜单本轮未在测试中打开读取），在 `ab` 选区上依次键入 `x`、`2`。捕获的真实事件：`keydown Process/229` → `compositionstart` → `compositionupdate data="ｘ"` → `beforeinput insertCompositionText data="ｘ" isComposing=true` → `input data="ｘ"` → `compositionend data="ｘ"`；随后 `２` 的事件序列相同，`compositionend data="２"`。即事件类型为 `compositionend`（非普通 `beforeinput`），原始 `data` 为全角 `ｘ`、`２`。提交后：公式 `x2`，`save` 为 `{ok:true,latex:"x2"}`，选区收拢到 `offset: 2`，`canUndo:true`，第二实例仍为 `cd`，无拒绝提示；每个确认各写入一次，无重复写入。两次确认对应的撤销：第一次 `Ctrl+Z` 得 `x`、选区 `offset: 1`；第二次得 `ab`、选区 `{offset: 0, anchor: 2}`，`canUndo:false`。**粒度说明：** 微软拼音对每个全角字符各发一次组合，`ｘ２` 是两次确认、两步撤销；规范要求的“单次组合 `ｘ２` 作为一个编辑提交、一次撤销恢复原选区”由合成 DOM 回归覆盖（`stage-two.dom.test.ts` 与 QA DOM 均以 `compose(input, "ｘ２")` 断言得到 `x2` 且一次撤销恢复选区）。将全角切回半角后键入 `x`，得到普通 `beforeinput insertText data="x"`（无组合），确认半角已恢复。
- **中文模式 `x2` 复验拒绝。** 中文模式下键入 `x`、`2`，`2` 选中候选 `先`，`compositionend data="先"`；产品整段拒绝，公式仍为 `ab`、选区 `0..2` 保留、`canUndo:false`，可见状态 `This input contains unsupported characters.`，再次印证 C2-04。
- **设置恢复读回。** “全/半角切换”=“无”，“输入法工具栏”=关（任务栏菜单项回读 `输入法工具栏(关) ToggleState=Off`）；注册表只读复核 `EnableFullHalfWidthSwitchKey=0`、`ToolBarEnabled=0`。全程未安装输入法、未直接写注册表；仅使用“设置”界面与任务栏输入法菜单两项受支持的可逆操作。
- **其他尝试（负结果，如实记录）。** V 模式 `v7389`、`vff58`、`vFF58` 均只得到普通拼音组合、无 Unicode 候选（该版本 V 模式不可用）；中文模式下 `Shift+Space` 未被 IME 消费（产生空格或 ASCII `x2`）；直接在副屏任务栏点击浮动输入法工具栏不能稳定保持输入焦点。以上均不影响上述键盘路径的结论。
- **结论。** `004-AC06` 通过：原生确认、取消、整段拒绝、全角 `ｘ２` 归一化与撤销恢复均已实测；唯一限制是微软拼音逐字符组合，`ｘ２` 需两次确认/两步撤销，单次组合路径由 DOM 回归覆盖。完整事件与读回见 `.qa-dpsk/phase2-native-fullwidth.log`。

### 9.4 非门槛观察

- 解析器当前接受 `\sqrt` 与 `[` 之间的空白，作为宽松输入处理；不因此放宽 `\sqrt` 后必须紧跟方括号的识别规则，也不作为 AC 失败。
- QA 独立 `003-AC03` 首轮因夹具在删根指数前未重新插入 `x` 导致误判，修正夹具后通过；不是产品缺陷，历史日志已保留。
- 本阶段固定度量用例使用测试内注入的 `FormulaMetrics`，未引入第三方字体依赖。

## 10. 放行结论

- **结果：13/13 通过。** `003-AC01` 至 `003-AC06`、`004-AC01` 至 `004-AC07` 全部通过；`004-AC06` 的原生全角 `ｘ２` 已实测（微软拼音逐字符组合，两次确认各一次写入、各一次撤销恢复其原选区；单次组合 `ｘ２` 的一次提交由 DOM 回归覆盖）。
- **建议：满足 13/13 放行门槛。** 自动化（正式 55/55、正式 Chromium 19/19、QA 独立 22/22、QA Chromium 17/17、第一阶段回归 36/36、Runtime 13/13）与原生输入法验收均有证据；候选含 `browser.ts` 归一化修正后已复跑正式 55/55 与 QA 配置 58/58。
- **仍需在推送后由 CI 复核：** 根 `pnpm test` 全量与 GitHub Actions 本轮未跑（按本轮授权只跑上述入口）；推送与合并按阶段流程执行，QA 未执行 `git add`、提交、推送或远端操作。
- **粒度提示（非阻塞）：** 微软拼音对每个全角字符各发一次组合，原生 `ｘ２` 为两次确认、两步撤销；如需验证“单次组合 `ｘ２` 一次提交/一次撤销”，使用 DOM 组合回归（现有用例）或换用能整段确认的输入法。此提示不改变 13/13 判定。
- **证据归档。** 矩阵中的 `.qa-dpsk/` 指向验收时的临时目录。原始用例、日志和测试浏览器配置已完整移到本机 `E:/MyCodes/formulaX-stage2-qa-evidence/`。
