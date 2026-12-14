# 5-I14 派单：P14（html/MathML 38 + `\DOTSB` 14，共 52 条）

- 日期：2026-12-14 · 拟稿/实现：coder-fx · 批准：用户 2026-12-14 11:43（经 professor-fx 转达）
- 纪律：**先派单与台账预登记，后实现**（本文件为实现提交的父提交）；不得自签；QA 独立验收；推送走三签门
- 与 P15 的关系：**独立分包**。P15（5 条 TeX 原语）不并入本包、不在本包未验收断言上堆叠
- KaTeX 基准：v0.19.1 `src/macros.ts`（本地副本 `.qa-dflash/acceptance-d429594/ref/katex-0.19.1/pkg/package/src/macros.ts`）
- 报批依据：`C:\Users\wenzh\OpenBot\Agents\agent-04712346-6a05-4558-98e6-22e7f45fae39\coverage-refresh\P11-P15-APPROVAL-DRAFT.md` §5

**订正记录（2026-12-14，professor-fx 提前只读审查后，实现前）**：① `\minuso` 码点 U+29F5 → **U+29B5**（KaTeX `macros.ts:831` 实测）；② 大写冒号族行号改为 710/686/678/718/702/694、`\mapsfrom` 815；③ M4 增加 `parse.ts` 表驱动化要求；④ M5 由「宏包裹注记」改为「运算符本体装饰标记」，L5/L6/L7 与风险项同步改写。

**订正记录（2026-12-14，实现期）**：⑤ 既有快照测试 `test/symbols.test.ts` 需随表扩展同步：`SYMBOLS` 总数、六组命令清单、`BIG_OPERATORS` 清单各追加 P14 行，「glyph 单字符」断言放宽为「非空（单或多码点）」。属规格演进而非削弱（未删除任何既有断言）；本派单 §4 的「既有测试不得删改」按此口径理解为「不得删除/弱化断言，新增数据行与多码点放宽除外」，交 QA 复核。

## 1. 范围与取支规则

52 条 = **38 条 html/MathML 双支宏 + 14 条 `\DOTSB` 类**。

统一规则（承报批稿 §5.1）：**取「可化为纯字符」的那一支；两支都可化时取视觉（HTML）支。** 不引入 `\kern`/`\mkern`/`\raisebox`/`\char` 等需要字体度量或新原语的能力；按「最终字符 + 数学类别」直接登记。

## 2. 机制裁定

| 编号 | 机制 | 适用 | 说明 |
| :--- | :--- | :--- | :--- |
| M1 | 符号表加行（`kernel/symbols.ts`） | 38 条中的 35 条 | 命令 → 字形（单码点或双码点序列）+ 六类（`ord`/`op`/`bin`/`rel`/`open`/`close`）；序列化保留命令拼写 |
| M2 | 徽标按文本符号登记 | `\TeX` `\LaTeX` `\KaTeX` | 字形 `TeX`/`LaTeX`/`KaTeX`，`ord`；KaTeX 的 `\kern`/`\raisebox` 排版不复刻（限制 §5-L1） |
| M3 | 宏表加行（`kernel/latex/gullet.ts`，`numArgs: 0`） | `\iff` `\implies` `\impliedby` | 展开为 `\;\Longleftrightarrow\;` / `\;\Longrightarrow\;` / `\;\Longleftarrow\;`（三个关系符内核已有） |
| M4 | 大运算符表加行（`operatorEntry`）+ **解析表驱动化** | `\argmax` `\argmin` `\injlim` `\liminf` `\limsup` `\projlim` `\plim` | 字形 `arg max` / `arg min` / `inj lim` / `lim inf` / `lim sup` / `proj lim` / `plim`，限位一律 `under-over`（KaTeX `\operatorname*` / `\limits` 语义）。`parse.ts:222-254` 现硬编码 `int/sum/prod/lim` 四 case，须改为查 `getBigOperator(command)` 统一分派；`types.ts` 的 `FormulaOperatorCommand` 不再逐条硬编码，改由运算符表推导 |
| M5 | 大运算符**装饰标记**（扩展 `FormulaBigOperator` 可选 `mark`） | `\varlimsup`→`lim`+上划线、`\varliminf`→`lim`+下划线、`\varinjlim`→`lim`+下右箭头、`\varprojlim`→`lim`+下左箭头 | 标记作为运算符本体装饰绘制（线/箭头宽度随基座），上下限仍挂在运算符下方/上方同一盒子内，**不**用 `\overline{\lim}` 宏包裹（避免 `canAttachScript` 把下标挂到外层注记成右侧 `scripts`）。复用既有 `overline`/`underline` 画线与箭头字形，`layout/operators.ts` 负责绘制 |

**多码点符号前置验证（spike，实现第一步）**：确认 `FormulaSymbolNode.value` 为双码点字符串时，测量、绘制、序列化与命中测试均正常；若不成立，改为「同类别相邻双符号」并在台账逐条登记偏差。spike 结论先写回本文件再动实现。

**spike 结论（2026-12-14，已回写）**：**成立，无偏差**。`FormulaSymbolNode.value` 为多码点串时，`metrics.measureText` 按整串测宽、`layout` 生成单个 symbol 盒（`text` = 整串）、`serialize` 按 `command` 回写命令拼写；DOM 用例 `p14-html-dotsb.dom.test.ts` 实测 `a\Colonapprox b` 绘出单个 `<text>∷≈</text>`。命中测试/光标为结构级（按节点与行偏移，不按字形像素），不受多码点影响。故 M1 直接采用多码点序列，无需拆双符号。

## 3. 逐条台账（预登记，状态一律 `待验`）

| # | 条目 | KaTeX 行 | 取支（最终字符/序列） | 类 | 断言样例 | 限制 | 状态 |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| 1 | `\Colonapprox` | macros.ts:710 | `∷≈`（U+2237 U+2248） | rel | `a\Colonapprox b` | 双码点无内嵌调距（§5-L2） | 待验 |
| 2 | `\Coloneq` | 686 | `∷−`（U+2237 U+2212） | rel | `a\Coloneq b` | 同上 | 待验 |
| 3 | `\Coloneqq` | 678 | `∷=`（U+2237 `=`） | rel | `a\Coloneqq b` | 同上 | 待验 |
| 4 | `\Colonsim` | 718 | `∷∼`（U+2237 U+223C） | rel | `a\Colonsim b` | 同上 | 待验 |
| 5 | `\Eqcolon` | 702 | `−∷`（U+2212 U+2237） | rel | `a\Eqcolon b` | 同上 | 待验 |
| 6 | `\Eqqcolon` | 694 | `=∷`（`=` U+2237） | rel | `a\Eqqcolon b` | 同上 | 待验 |
| 7 | `\colonapprox` | 706 | `:≈`（U+003A U+2248） | rel | `a\colonapprox b` | 同上 | 待验 |
| 8 | `\coloneq` | 682 | `:−`（U+003A U+2212） | rel | `a\coloneq b` | 同上 | 待验 |
| 9 | `\coloneqq` | 674 | `≔`（U+2254） | rel | `a\coloneqq b` | — | 待验 |
| 10 | `\colonsim` | 714 | `:∼`（U+003A U+223C） | rel | `a\colonsim b` | 同上 | 待验 |
| 11 | `\dblcolon` | 670 | `∷`（U+2237） | rel | `a\dblcolon b` | — | 待验 |
| 12 | `\eqcolon` | 698 | `∹`（U+2239） | rel | `a\eqcolon b` | — | 待验 |
| 13 | `\eqqcolon` | 690 | `≕`（U+2255） | rel | `a\eqqcolon b` | — | 待验 |
| 14 | `\gvertneqq` | 774 | `≩`（U+2269） | rel | `a\gvertneqq b` | — | 待验 |
| 15 | `\imath` | 788 | `ı`（U+0131） | ord | `\imath` | 无点 i | 待验 |
| 16 | `\jmath` | 789 | `ȷ`（U+0237） | ord | `\jmath` | 无点 j | 待验 |
| 17 | `\lvertneqq` | 775 | `≨`（U+2268） | rel | `a\lvertneqq b` | — | 待验 |
| 18 | `\mapsfrom` | 815 | `↤`（U+21A4） | rel | `a\mapsfrom b` | — | 待验 |
| 19 | `\minuso` | 828 | `⦵`（U+29B5） | bin | `a\minuso b` | — | 待验 |
| 20 | `\ngeqq` | 776 | `≱`（U+2271） | rel | `a\ngeqq b` | — | 待验 |
| 21 | `\ngeqslant` | 777 | `≱`（U+2271） | rel | `a\ngeqslant b` | 与 `\ngeqq` 同字形 | 待验 |
| 22 | `\nleqq` | 778 | `≰`（U+2270） | rel | `a\nleqq b` | — | 待验 |
| 23 | `\nleqslant` | 779 | `≰`（U+2270） | rel | `a\nleqslant b` | 与 `\nleqq` 同字形 | 待验 |
| 24 | `\not` | 288 | `\u0338`（组合长斜线） | rel | `\not` | 独立组合符，不叠加后一符号（§5-L3） | 待验 |
| 25 | `\notin` | 299 | `∉`（U+2209） | rel | `a\notin b` | — | 待验 |
| 26 | `\notni` | 759 | `∌`（U+220C） | rel | `a\notni b` | — | 待验 |
| 27 | `\nshortmid` | 780 | `∤`（U+2224） | rel | `a\nshortmid b` | — | 待验 |
| 28 | `\nshortparallel` | 781 | `∦`（U+2226） | rel | `a\nshortparallel b` | — | 待验 |
| 29 | `\nsubseteqq` | 782 | `⊈`（U+2288） | rel | `a\nsubseteqq b` | — | 待验 |
| 30 | `\nsupseteqq` | 783 | `⊉`（U+2289） | rel | `a\nsupseteqq b` | — | 待验 |
| 31 | `\textregistered` | 253 | `®`（U+00AE） | ord | `\textregistered` | KaTeX 视觉支为圆圈 R，本包取 MathML 单码点（§5-L1） | 待验 |
| 32 | `\varsubsetneq` | 784 | `⊊`（U+228A） | rel | `a\varsubsetneq b` | — | 待验 |
| 33 | `\varsubsetneqq` | 785 | `⫋`（U+2ACB） | rel | `a\varsubsetneqq b` | — | 待验 |
| 34 | `\varsupsetneq` | 786 | `⊋`（U+228B） | rel | `a\varsupsetneq b` | — | 待验 |
| 35 | `\varsupsetneqq` | 787 | `⫌`（U+2ACC） | rel | `a\varsupsetneqq b` | — | 待验 |
| 36 | `\TeX` | 624 | `TeX` | ord | `\TeX` | 不做 `\kern`/`\raisebox` 字距（§5-L1） | 待验 |
| 37 | `\LaTeX` | 644 | `LaTeX` | ord | `\LaTeX` | 同上 | 待验 |
| 38 | `\KaTeX` | 649 | `KaTeX` | ord | `\KaTeX` | 同上 | 待验 |
| 39 | `\iff` | 383 | `\;⟺\;` | rel（含间距） | `a\iff b` | 展开后保存；`\DOTSB` 零宽不复刻（§5-L4） | 待验 |
| 40 | `\impliedby` | 385 | `\;⟸\;` | rel（含间距） | `a\impliedby b` | 同上 | 待验 |
| 41 | `\implies` | 384 | `\;⟹\;` | rel（含间距） | `a\implies b` | 同上 | 待验 |
| 42 | `\argmax` | 913 | 运算符 `arg max` | op（under-over） | `\argmax_{x}` | 名内空格按普通空格宽度，非 KaTeX `\,`（§5-L5） | 待验 |
| 43 | `\argmin` | 912 | `arg min` | op（under-over） | `\argmin_{x}` | 同上 | 待验 |
| 44 | `\injlim` | 765 | `inj lim` | op（under-over） | `\injlim_{i}` | 同上 | 待验 |
| 45 | `\liminf` | 761 | `lim inf` | op（under-over） | `\liminf_{n}` | 同上 | 待验 |
| 46 | `\limsup` | 760 | `lim sup` | op（under-over） | `\limsup_{n}` | 同上 | 待验 |
| 47 | `\projlim` | 766 | `proj lim` | op（under-over） | `\projlim_{i}` | 同上 | 待验 |
| 48 | `\plim` | 914 | `plim` | op（under-over） | `\plim_{n}` | KaTeX 用 `\mathop…\limits`，本包直取 `under-over` 运算符（§5-L6） | 待验 |
| 49 | `\varinjlim` | 769 | `lim` + 下右箭头标记 | op（under-over，带 mark） | `\varinjlim_{i}` | 箭头随基座宽度（§5-L7） | 待验 |
| 50 | `\varliminf` | 768 | `lim` + 下划线标记 | op（under-over，带 mark） | `\varliminf_{n}` | 线宽随基座（§5-L7） | 待验 |
| 51 | `\varlimsup` | 767 | `lim` + 上划线标记 | op（under-over，带 mark） | `\varlimsup_{n}` | 同上 | 待验 |
| 52 | `\varprojlim` | 770 | `lim` + 下左箭头标记 | op（under-over，带 mark） | `\varprojlim_{i}` | 同上 | 待验 |

## 4. 允许 / 禁止路径

**允许**（仅限 `packages/formula-editor/`）：

- `src/kernel/symbols.ts`（M1/M2/M4/M5 数据行，含 `FormulaBigOperator.mark` 可选字段）
- `src/kernel/latex/gullet.ts`（M3 宏行）
- `src/kernel/latex/parse.ts`（M4 表驱动化；`int/sum/prod/lim` 硬编码改查 `getBigOperator`）
- `src/kernel/types.ts`（`FormulaOperatorCommand` 由运算符表推导；如 `mark` 需类型）
- `src/layout/operators.ts`（M5 mark 绘制：上/下划线、下箭头）
- `src/kernel/latex/serialize.ts`（仅当新增运算符命令需回写，默认沿用 `command`）
- `test/p14-html-dotsb.test.ts`（新建）、`test/p14-html-dotsb.dom.test.ts`（新建，浏览器验证）
- `test/symbols.test.ts`、`test/symbols-extended.test.ts`（仅按订正记录 ⑤ 追加 P14 数据行、放宽 glyph 单字符断言；见 §2 订正记录）

**禁止**：其它包与 `apps/`；`AGENTS.md`；既有测试的删改（只准新增）；`docs/` 中除本文件、`specs/EDITOR-008.md` 台账行与 `STATUS.md` 外的任何文件；任何推送或新分支。

## 5. 限制登记（预登记）

- **L1**：徽标与 `\textregistered` 取 MathML/纯文字支，不复刻 KaTeX 的 `\kern`/`\raisebox`/`\textcircled` 排版（字距与圆圈视觉不同）。
- **L2**：双码点关系（9 条）以单符号相邻两码点绘制，无 KaTeX `\mathop` 内嵌调距；间距按整体 `rel` 处理。
- **L3**：`\not` 登记为独立组合符（U+0338），不实现「叠加后一符号」；`\not=` 的 KaTeX 叠加视觉不复刻。
- **L4**：`\DOTSB` 为零宽标记，不复刻；`\dots` 的前瞻表不属本包。
- **L5**：运算符名内空格为普通空格宽度（KaTeX 为 `\,`）；`\operatorname*` 的 display/inline 二分语义在本项目**单一布局模式**下统一按 `under-over` 堆叠（KaTeX 仅 display 堆叠），属布局模式既有差异。
- **L6**：`\plim` 直取 `under-over` 运算符，不复刻 `\mathop{\operatorname{plim}}\limits` 组装链。
- **L7**：`\varinjlim`/`\varprojlim`/`\varlimsup`/`\varliminf` 以**运算符本体装饰**实现（线/箭头随基座宽度绘制），上下限仍挂在同一运算符盒子内、位于装饰同侧；箭头取 `\rightarrow`/`\leftarrow` 字形横向缩放，线取既有 0.06em 粗线。

## 6. 验收与交付

1. **六道门 + 既有门**：全量 vitest、根/包 `tsc` 0、内核浏览器 39、宿主 E2E 26、旧入口 13、AC30 `build:packages` + `verify-kernel-domfree`、旧入口七路径零 diff、lint 0。
2. **专用用例** `test/p14-html-dotsb.test.ts`：52 条逐条「解析 → 节点 `value`/`command` → 序列化往返 → 渲染字形快照（DOM 用例）」。
3. **QA 参照**：qa-fx 自 KaTeX v0.19.1 源独立提取 `ref/expected-html-branch.json`（每条的纯字符支原样值、类别、`macros.ts` 行号），不采信本台账数字。
4. **交付格式**：同一 SHA + 改动清单 + 复现命令 + 已测/未测；STATUS.md 记「待QA」。
5. **不得自签**：实现方不出放行；qa-fx 独立 PASS + professor-fx 明确意见后才推送。

## 7. 顺序与风险

1. spike：多码点符号（M1 前提）与大运算符 mark 绘制（M5 前提）→ 2. M1/M2 38 条符号 → 3. M3 三条宏 → 4. M4 七条运算符 + `parse.ts` 表驱动化 → 5. M5 四条带 mark 运算符 → 6. 用例与六门 → 7. 交 qa。

风险：`\not` 叠加语义（L3）最可能被 QA 判偏差；M4 解析表驱动化可能触达 `\lim` 既有分支，须以全量 vitest 与内核浏览器门兜底；`\var*lim` 的 mark 绘制需与上下限盒对齐（L7）。若 qa 判阻断，按缺陷流程修复或经 professor-fx 裁定改登记为限制。
