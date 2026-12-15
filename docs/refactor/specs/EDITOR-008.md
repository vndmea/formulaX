# EDITOR-008 KaTeX 语法覆盖台账与逐项验收口径（阶段五）

状态：草案（2026-12-09，glm 起草，5-S0 交付物）。定位：阶段五的常设验收口径——把 [路线图](../ROADMAP.md) 阶段 5 的退出条件（每项都有版本、样例、导入、结构编辑、只读渲染、保存和回归状态）落为逐命令台账与执行约定，接续 [EDITOR-005](EDITOR-005.md) 语法支持矩阵的阶段三登记。覆盖路线与分批见 [KaTeX 覆盖路线](../KATEX-COVERAGE.md)；首批执行结果（98 符号 + `\operatorname`）见[阶段五交接检查点 1](../HANDOVER-PHASE-5.md)。等价保存与分开验收原则沿用 KATEX-COVERAGE §对整体实现的约束。

## 目标

为阶段五每一批语法覆盖定义统一的逐项验收矩阵（台账）、登记状态机与执行纪律，使「支持到什么程度」可逐命令回答、可独立核验、可回归追踪。本规格只定义口径与登记格式，不新增产品行为；每批的具体命令清单、参数与编辑规则由该批的派单规格（在 [HANDOVER-PHASE-5](../HANDOVER-PHASE-5.md) 登记编号）按本口径展开。

## 逐项验收矩阵（台账）

每条命令 / 符号 / 环境一行，字段为验收契约：

| 字段 | 约定 |
| --- | --- |
| 条目 | 命令或环境名；**别名逐条独立登记**（`\to` 与 `\rightarrow` 各占一行，不合并） |
| 参考版本 | KaTeX v0.19.1 支持表的行（分类 + 官方状态），由 QA 独立取自官方表，勿从实现抄值 |
| 样例 | 至少一条导入样例与一条含该条目的保存往返样例 |
| 数学类别 | 本项目六类之一（Ord/Op/Bin/Rel/Open/Close）；与 KaTeX 分类不同处登记为已知偏差 |
| 可导入 | 诊断口径：合法输入导入成功；非法参数返回带位置的既有诊断，原子性不放宽 |
| 结构编辑 | 按 [README 分层验证](README.md)：内核行为用 Vitest；真实键鼠、选区与 IME 用 Playwright 或可复现手工用例并记录环境 |
| 只读渲染 | 字形按码点断言（`\uXXXX` 转义 + 码点注释，见执行纪律）；几何按固定度量（fontSize 32 / 字宽 16，间距表 ±0.01px） |
| 保存往返 | 等价保存规则（见下）；别名按导入拼写保存 |
| 限制 | 该条目不支持的行为（如仅可渲染不可结构编辑），逐条写明而非笼统「部分支持」 |
| 登记状态 | 枚举：`已验收` / `待验` / `已知偏差` / `限制登记` / `需信任·默认关` / `官方不支持` |
| 回归状态 | 用例位置与最近一次同 SHA 结果 |

首批台账状态：S5-A 98 项（`已验收`，含 5 项字形修复）与 S5-B `\operatorname` 8 项（`已验收`）；用例映射 `test/symbols-extended.test.ts`、`test/operatorname.test.ts`，QA 记录 EDITOR-PHASE-5.md §7（另见 §8 推送扩展签核）。后续批次在各自派单规格内追加行，交付时替换 `待验`。

## 等价保存语义

- **规范形折叠**：语义等价的写法可改写为规范形（如 `\operatorname{sin}` → `\sin`、表内函数名的分组形式折叠）；重开后语义、样式作用范围与操作数绑定须一致。
- **别名保拼写**：同字形别名按导入拼写保存，互不改写。
- **显式变体保拼写**：语义不同的显式变体命令（`\dfrac`/`\tfrac`/`\limits`/`\nolimits`、间距命令等）按导入拼写保存，不折叠为基础形式、空白或 Unicode 字形；是否属语义等价按「语义不等价必保留」判定。
- **语义不等价必保留**：凡引入会改变绑定、间距或作用域差异的写法（如 inner 类间距差异、`\limits` 显式限位）不做折叠，待该批规格裁定。
- **空格语义**：空格只作为名称与后续原子的分隔记号（`\operatorname{foo} f` ≡ `\operatorname{foo}f`）；空白敏感内容（`\text`、宏名内）属其批次自己的规则，届时单独裁定。

## 执行纪律（承首批教训）

1. **独立参照**：QA 期望值独立取自 KaTeX v0.19.1 官方支持表并固定于 QA 参照文件（首批范式：`.qa-dflash/acceptance-<sha>/ref/expected-glyphs.json`；后续批次同目录按族扩展，如间距值表、重音码点表，命名 `expected-*.json`）；实现表值与参照不一致按「实现错 / 基准错」分别分诊，禁止互相抄值（自洽掩盖防线）。
2. **易混码点锁定**：字形断言一律 `\uXXXX` 转义书写并附码点注释；易混对（ε/ϵ、φ/ϕ、相似点号）必须有测试锁定（symbols.test.ts 码点锁定断言为既有范式）。
3. **同 SHA 执行**：验收记录绑定实测 SHA（env.txt），修复后同基底复跑；推送按防复发规则双签（flash1017 同 SHA 签核 + glm 放行 + glm 亲自改动的 pro0813 独立复核）。
4. **回归门**：六道（宿主 E2E、内核浏览器、vitest、旧入口 ckeditor5、AC30 打包探针、旧入口零 diff）；基线计数允许在派单申报新增用例后增长。
5. **登记先于实现**：每批先在派单规格登记条目与状态（`待验`），验收后替换；官方不支持与需信任条目只登记不实现，需信任条目默认关（`\href` 等），启用条件随宿主决策单独确认。

## 首批已知偏差与延后项（登记）

| 条目 | 状态 | 说明 |
| --- | --- | --- |
| `\cdots` / `\ldots` | 已知偏差 | 本项目六类体系取 Ord；KaTeX/TeX 为 inner（间距差异）。inner 类引入延至间距/盒子布局或分数/界符批次，届时按「语义不等价必保留」裁定 |
| `\uparrow` / `\downarrow` | 已知偏差（注记） | 取 Rel（KaTeX 支持表双列注记）；`\left\uparrow` 界符用法延后登记 |
| `\operatorname` 名内空格 | 限制登记 | 名内非 ASCII 字母（`arg\,max` 式）现返回 invalid-character；自由文本能力属 KaTeX 扩展行为，登记为后续批次候选项 |
| 首批其余 98+8 项 | 已验收 | 见台账首段 |
| 5-P3 批次 11 项（间距 7 + `\dfrac`/`\tfrac`/`\limits`/`\nolimits`） | 已验收 | 5-Q2 两轮收口（b6b0f82，§10–11）；间距值经独立参照核准；d1 序列化分隔缺陷修复同步覆盖既有 `a\times b` 类通用缺口 |
| 5-P4 批次 19 项（重音 11 + 宽体 2 + 线 2 + 花括号 2 + 注记 2） | 已验收（含下列登记项） | 5-Q3 收口（2ba073c4，§13）；布局草案值经 QA 核准（gap 0.05em/线粗 0.06em/注记 0.68×） |
| 重音 4 码点（`\bar` `\acute` `\grave` `\vec`） | 已知偏差 | 实现取 U+00AF/U+00B4/U+0060/U+2192，KaTeX 声明 U+02C9/U+02CA/U+02CB/U+20D7（vec 为 SVG 实现）；理由 = 字体栈可得性（Georgia 缺 U+02CA/U+02CB/U+2192；Cambria 全覆盖、Times 补 U+2192）；Cambria 实测 IoU：bar 1.0 / acute 0.769 / grave 0.731；7/11 重音码点与 KaTeX 完全一致，宽体（^/~）与花括号（U+23DE/U+23DF）与 stretchy 声明一致。组合附加符重访随字体度量策略批次评估（证据 glyph-shape.json） |
| `\overset` 样例字面 `!` | 限制登记 | `!` 非可键入字面（isFormulaCharacter 既有集合未含，与本包无关）；台账样例取 `\overset{a}{=}`；`!` 字面量（含阶乘语义与 `\!` 解析交互）归后续符号/标点覆盖批次评估 |
| 用户宏体内零参内建宏 | 限制登记 | 5-Q13 F1（既有，非 P13 回归）：`\def\x{\larr}\x`、`\def\x{\R}\x` 报 `unsupported-command`；`\def\x{\leftarrow}\x` 正常。属 5-I10 起既有行为，本轮只登记不修 |
| 上花括号 gap 0（下花括号/线 0.05em） | 已知偏差 | 装饰-基座间距不对称观察（5-Q3 F3）；草案未规定花括号 gap；一致化列入下一产品提交清单 |
| 5-P11 批次 56 项（定界符 40 + 尺寸档 16） | 已验收 | 5-I11 交付（HANDOVER-PHASE-5「批次六派单」+「P11 收口记录」）；5-Q11 flash-fx 独立 PASS（六门实跑 d9b4386，产品树 = d19c1ae；19/19 夹具，非 sizeable 拒绝 144 例）；用例 `test/delimiters-p11.test.ts`（17）+ `test/delimiters-p11.dom.test.ts`（4）；限制：4 条宏括号取 MathML 单码点、伸缩按字号同比放大（无 size 变体）、8 条宏界符非 sizeable；F1（推送链计数）docs-only 已关闭 |
| 5-P12 批次 7 项（bra/ket 5 + 地基 2） | 已验收 | 5-I12 候选 505f7e9 → **验收对象 160758f**（F3 修复 08fe451、限制登记 160758f；HANDOVER「批次六第二包派单」收口记录）；5-Q12 两轮：首轮判 F3 阻断（键入 `|` 得 U+007C 无 literal、不可挂角标、保存漂移），修复后第二轮同 SHA PASS（产品树 87829205…）；`\bra` `\ket` `\braket` `\Bra` `\Ket` + 字面 `|`（U+2223、ord、sizeable）+ 带参预定义宏；限制：`\mathinner` 丢弃（内容按 Ord）、宏展开有损（保存展开形）、`\Braket`/`\Set` 待 `\middle`（**已由 T5-B2 接续，见下表**）、缺参按空参续走（F4）、用户宏体文本重分词吞并为既有行为（F5）；派单滞后于实现（流程偏差已登记），QA 参照独立自 KaTeX 源提取 |
| 5-P13 批次 63 项（零参纯别名） | 已验收 | 5-I13 派单 6e96ef8（先派单后实现成立，派单为父提交）→ 实现 `32fd317`（2 文件 +278：宏表 +71、测试 +207）；**5-Q13 PASS**（qa-fx 绑定 32fd317，自 KaTeX v0.19.1 src/macros.ts 独立提取，六类计数 13/11/14/3/17/5 全对，夹具 288/288，产品测试 75/75）；63 条逐条取自 KaTeX 源、宏表加行 `numArgs: 0`、不改解析器；剔除 `\lq`（反引号）与 `\rq`（prime 语义）；序列化保存展开后形式；P14 52 条 / P15 5 条 / 带参 9 条 / `\middle` 不在本包；**F1 限制（既有非阻断）**：用户宏体内零参内建宏不展开（`\def\x{\larr}\x`、`\def\x{\R}\x` 报 `unsupported-command`），属 5-I10 起既有行为 |
| 5-P14 批次 52 项（html/MathML 支 38 + `\DOTSB` 14） | 通过（5-Q14 PASS，绑 `c87d942`） | 5-I14 派单 [`dispatch/P14-html-dotsb-dispatch.md`](../dispatch/P14-html-dotsb-dispatch.md)（含 52 行台账、机制 M1–M5、限制 L1–L7）；先派单后实现成立：派单 `642aeae` → 订正 `be71a7a` → 实现期订正 `a808e13` → 实现 `c87d942`（10 文件 +535/−60）；预登记风险项：`\not` 叠加语义（L3）、`\var*lim` 运算符本体装饰标记与限位保持（L7）、9 条双码点关系（L2）；派单订正记录中的 `6d54f9f` 已被 amend 为 `be71a7a`（`\minuso` 码点 U+29B5、大写冒号族行号、M4 表驱动、M5 改为本体标记）；实现期订正 ⑤：`test/symbols.test.ts` 与 `test/symbols-extended.test.ts` 随表追加 P14 行、glyph 单字符断言放宽为多码点（QA 接受：未删其它断言）；**5-Q14 PASS**：QA 自 KaTeX v0.19.1 独立提取 52 条（rel 34/op 11/ord 6/bin 1），与实现 52/52 相等；`\mathchoice` 无关本包；类别口径经 professor-fx 12:36 裁定取 `rel` |
| 5-P15 TeX 编程原语 5 条（`\begingroup`/`\endgroup`/`\expandafter`/`\noexpand`/`\mathchoice`） | 已验收（5-Q15 二轮 PASS，绑 `826a85a`；已推送 `119706f`） | 5-I15 派单 [`dispatch/P15-tex-primitives-dispatch.md`](../dispatch/P15-tex-primitives-dispatch.md)（5 行台账、机制 M1–M4、限制 L1–L6）；**先派单后实现**：`7eae4a1`（预登记）→ 冻结订正（2026-12-14，professor `c5a1d068` 4 点：R1 `\mathchoice` 恒取 D 支 + 4 组校验、R2 组类型栈诊断、R3 `\noexpand` 定义期保留/调用期展开与顶层 `treatAsRelax`、P14 类别取 `rel`）→ spike 结论回写 `09f7419`（S1–S6：作用域栈/重注入/抑制/取支成立，第 3 行样例与 L5 订正）→ 首版实现 `18cf286`（2 文件 +348/−1）→ **5-Q15 失败(3)**（D1 `}`/`\end` 静默吞 `\begingroup`、D2 `\mathchoice` D 支 `\def` 泄漏、D3 `\noexpand` 判据与 KaTeX `isExpandable` 双向不符）→ **修复 `826a85a`**（2 文件 +147/−7：`gullet.ts` +87、`test/p15-tex-primitives.test.ts` +67/13 用例，专用用例 30→43；父提交 `61aea72`）。修复要点：D1 出栈前查栈顶类型报 `unexpected-close`；D2 D 支两侧注入零宽 `groupStart`/`groupEnd` 哨兵成独立作用域；D3 改 `NON_EXPANDABLE_COMMANDS` primitive 名单 + 函数族归类，`\mathchoice` 归入不可展开，新增 L6（尺寸定界符不消费）。文件哈希（SHA-256 前 16 位）：`kernel/latex/gullet.ts` `241B72ECC5E1C696` · `test/p15-tex-primitives.test.ts` `F23B53244685FD40`。自测全 exit 0：vitest **57 文件 813 用例**、根/包 `tsc` 0、`eslint .` 0、`build:packages` + `test:kernel-domfree` PASS、内核浏览器 39、旧入口 13、宿主 E2E 26、旧入口七路径对 `d9ab7b2`/`216f98c`/`e09b195` 零 diff。限制：L5 原语仅在顶层 token 流生效（用户宏体内落为文本，同既有 F1 口径）、L6 尺寸定界符不消费。**待 5-Q15 二轮独立验收（绑 `826a85a`）** |
| T5-A 界符与字面量（已知限制收口） | 已验收（qa 二轮 PASS 绑 `8bde88b`；随 `2ad22218` 推送） | 派单 [`dispatch/T5-A-delimiter-literal-dispatch.md`](../dispatch/T5-A-delimiter-literal-dispatch.md)（`fa82550` 冻结 + `e3e5dfa` 注意点/oracle）→ 实现 `6b9863e`（7 文件 +311/−15）→ **qa 首轮失败(1) D1**：`\big.` 仍产空 `<text>` → **修复 `e359e53`**（`view/draw.ts` 文字分支加 `box.text !== undefined` 守卫 + DOM 断言，2 文件 +11/−4）。范围：**A1** `.` 作 null delimiter（`\left.`/`\right.`/`\big.`，空字形零宽保盒）；**A2/A2b** `/` `.` 独立字面（ord，literal 标记可挂角标）与 `<` `>` `/` `.` 作定界符实参（`<`/`>` 渲染 `⟨`/`⟩`，序列化保原拼写）；**A3/A4** 不改表（4 条宏括号维持 MathML 单码点；8 条非 sizeable 维持 `invalid-character`，与 KaTeX 同拒绝）。实现要点：`delimiters.ts` 类型+`LITERAL_DELIMITERS` 4 行；`parse.ts` 字面集与 `createTypedSymbol`；`layout.ts` 空字形不产出 mark/`box.text`（`\big.` 保留尺寸盒高）；`isFormulaCharacter` 开放 `/` `.` 键入。自测：vitest **59 文件 924 用例**（基线 57/906，+2 文件/+18）、根/包 tsc 0、eslint 0、build+domfree PASS、浏览器 39/13/26、七路径×3 基线零 diff。登记差异：`a<^2` 维持 `missing-base`（KaTeX 可挂 `<`）；`/` `.` 按 KaTeX 可挂；`\big.` 保留尺寸盒高（1.2/1.8/2.4/3.0em），KaTeX HTML 实测 0em（按冻结注意点②保盒）。文件哈希（前 16 位）：`kernel/delimiters.ts` `89451D08E968EB43` · `kernel/nodes.ts` `9F3DEE3975C8B182` · `kernel/latex/parse.ts` `DF84E19E266356F6` · `layout/layout.ts` `538DD3CE2C31986B` · `view/draw.ts` `6A83956448B4495C` · `test/t5-a-delimiter-literal.test.ts` `68F8D3507E372573` · `.dom.test.ts` `90FB388E8758CAB8` · `test/delimiters-p11.test.ts` `2C0215C33764FE41`；产品树 `e359e53:packages` = `51b6a220cb0734390d4125d221ad77a31548c154`（`8bde88b` 与推送头 `2ad22218` 同树）。**已收口**：qa 二轮同 SHA PASS 绑 `8bde88b`（证据校验 21/21），随 `2ad22218` 整链非 force 快进推送，云端同 SHA CI 全绿 |
| T5-B1 `\middle` 中缀定界符 | 已验收（qa PASS 绑 `a4244ae`；已推送，CI `49481168067` success） | 派单 [`dispatch/T5-B1-middle-dispatch.md`](../dispatch/T5-B1-middle-dispatch.md)（`fa82550` 冻结 + `e3e5dfa`/`7d8dcc4` 纠偏与 §7 口径）；实现 `FormulaMiddleNode` + 解析深度计数 + 布局两遍（`middleHeight` 透传止于 `\frac`/矩阵/嵌套 `delimiters`）+ `draw.ts` 文本白名单；在途修复 `b155f29`（边界盒复用表限定单次 `layoutFormula`）、`2195e85`（剪贴板悬空 `\middle` 用 `\left. … \right.` 包裹）、`a71d875`（挂角标中缀两侧 0.05em）。用例 `test/t5-b1-middle.test.ts`（33）+ `.dom.test.ts`（6）。qa PASS 0 阻断：六门 61/963、浏览器 39/13/26、旧入口 21/21、独立探针 29/29、真实浏览器 direct/sup/sub 均 1.6/1.6 px。登记差异：`\frac`/矩阵内中缀取自然字号 `1em`（KaTeX 为固定 size 1 ≈`1.2em`）；`\middle.` 按空定界符（无字形/不拉伸/无 0.05em）；剪贴板包裹会多一层空定界符组（跨编辑器可解析优先）；环境体（`\begin{align}`）内 `\middle` 未单独 oracle |
| T5-B2 `\Braket` / `\Set` / `\set` | 待QA（产品提交 `853aead`；交付 SHA 见 STATUS 与本批回执） | 派单 [`dispatch/T5-B2-braket-dispatch.md`](../dispatch/T5-B2-braket-dispatch.md)（§7 两条守卫、§7.3 `\mid` 放行裁定、§7.4 KaTeX v0.19.1 MathML 补跑 oracle、§7.5 预审修复 `40cb4e60`、§7.6 B2-03 口径订正与实参内 `\let`）；实现 `gullet.ts` 专用助手（`helper: braket/set/smallset`，实参扫描就地展开，`\left`/`\right`/`\middle`/16 条 `\big*` 的定界符实参跳过全部空白后原样保留，嵌套 helper 含顶层 `\let` 别名按活动宏定义解析并计入同一展开计数器；`\Braket` 仅合并相邻字面 `||`，两个 `\|` 各出一个 middle）+ `symbols.ts` **仅**新增 `symbolEntry('mid', '∣', 'rel')`。用例 `test/t5-b2-braket.test.ts`（29）+ `.dom.test.ts`（6）。自测：vitest 63 文件/998 用例（基线 61/963）、tsc 0、eslint 0、`build:packages` + `test:kernel-domfree` PASS、浏览器 39/26/13、旧入口七路径×3 基线 21/21 零 diff；含 `\let` 顺序/花括号作用域两条回归与一条实参内声明限制用例。**旧断言修改**：`symbols.test.ts` 与 `symbols-extended.test.ts` 的 `SYMBOLS` 计数项 48→49（136→137）、relation 命令清单在 `parallel` 后加 `mid`（依据 §7.3 裁定 1，未删其它断言）。登记差异：宏拼写不保真（保存展开形，同 `\R` 口径）；`\Braket{\left|x\right|}` KaTeX 报错 / 本引擎按守卫 (b) 正常渲染（KaTeX 即使无空格也因 `\|`→`\mskip` 宏报错）；`\bra@ket`/`\bra@set` 固定报 `invalid-character`；`\def`/`\newcommand` 把 helper 写进宏体的别名在顶层即报 `unsupported-command`（展开层既有边界，顶层 `\let` 别名可用；**实参内声明带参 helper 别名不支持**，报 `invalid-character`，KaTeX 同样报错，随长尾宏兼容项处理，见派单 §7.6）；`\Braket{a\|\|b}` 两个 middle（KaTeX v0.19.1 实测，原派单口径错误已订正） |

## 阶段四移交评审项裁定（glm，2026-12-09）

- **AC27 多公式/位置边界规格增补建议**：判归 **EDITOR-007 增补**（宿主交互与焦点范围，非语法覆盖）。增补本身随下一宿主批次排期，不占用阶段五语法批次。
- **blur+focus 宿主可见副作用**：判归 **文档化**——登记为 EDITOR-007 已知行为（随 AC27 增补一并记录）；本阶段不引入行为约束，若后续批次出现可复现缺陷再按缺陷流程升级。

## 边界与兼容

- 本规格为 docs 交付物，不触产品代码；台账不改变任何既有诊断、原子性与保存规则。
- 旧入口零改动约束（阶段四纪律）继续适用；需信任条目默认关。
- 后续批次顺序与范围属用户决策（[路线图「需要确认的取舍」](../ROADMAP.md)）；批次派单在确认后进入 HANDOVER-PHASE-5 任务表。
