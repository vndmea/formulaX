# T5 派单（总拆解草案）：已知语法限制项收口

- 建单：2026-12-14，coder-fx（草案，待 professor-fx P4 规格冻结）
- 依据：用户 2026-12-14 15:55 批准解锁（`STATUS.md` §1 T5）；限制来源 `EDITOR-008.md` 5-P11/5-P12/5-P13 行与 §57。
- 纪律：本文件是**总拆解**；每子包实现前另出细化派单（先派单后实现）。T6 推送前不动产品代码。逐包 qa 独立验收 + 三签推送，不自签。

## 1. 范围与分组

| 子包 | 条目 | 风险 | 依赖 |
| :--- | :--- | :--- | :--- |
| **A 界符与字面量** | A1 `\left.`/`\right.` 空定界符；A2 字面 `\|` `<` `>` `/` `.`；A3 4 条宏括号单码点（`\lBrace`/`\rBrace`/`\llbracket`/`\rrbracket`）；A4 8 条非 sizeable 宏界符 | 低–中 | 无 |
| **B `\middle` 与 Braket 族** | B1 `\middle`（`\left…\middle…\right`）；B2 `\Braket`/`\Set` | 中–高（AST/布局） | B1 ← B2；建议 A1 先合并以减少空定界符重复工作 |
| **C 展开架构** | C1 用户宏体内零参内建宏不展开（F1） | 高（gullet 主循环/守卫/posMap） | 独立；最后做，可单独 NO-GO |

## 2. 逐项草案（含 KaTeX 真值来源）

### A1 空定界符 `\left.` / `\right.`
- 现状：`readDelimiterToken` 只认字面 `()[]|` 与定界符表命令，`.` 被拒（`invalid-character`）。
- KaTeX：`nullDelimiter` 概念，`\left.`/`\right.` 合法且该侧不绘字形，仅保留伸缩盒与间距。
- 机制草案：语法层接受 `.` 作为「空定界符」；`FormulaDelimiter` 增加 `'.'` 或独立 `null` 标记；布局层跳过该侧字形但保留 body 的伸缩度量；序列化保留 `\left.`/`\right.` 原拼写。
- 验收：`\left. x \right|`、`\left( x \right.` 往返；DOM 断言空侧无字形节点、另一侧伸缩正常；与 KaTeX 渲染结构对照。

### A2 字面 `\|` `<` `>` `/` `.`
- 现状：`isFormulaCharacter`/字面集合未含（`EDITOR-008` §56 `!` 同类登记）。
- KaTeX：`<` `>` `/` `.` 为 ord 字面；`\|` 是 **命令**（Vert，U+2016？以 KaTeX 为准），不是字面。
- **待定真值（S0 用 KaTeX oracle 实测）**：`\|` 的类别/字形（命令 vs 字面）；四个字面的类别（ord）与序列化拼写。
- 机制草案：字面集合增补 `<` `>` `/` `.`；`\|` 按 KaTeX 命令表补齐（若已在定界符表则统一字形与 ord 类别）；标点后间距按 ord 处理。
- 验收：`a<b`、`a/b`、`a.b`、`\|x\|` 解析/序列化/DOM 字形。

### A3 4 条宏括号单码点
- 现状：`\lBrace`→U+2983、`\rBrace`→U+2984、`\llbracket`→U+27E6、`\rrbracket`→U+27E7（单码点）。
- KaTeX 真值（`macros.ts:797-812`）：HTML 侧为**双字形复合**——`\llbracket` = `\mathopen{[\mkern-3.2mu[}}`，`\lBrace` = `\mathopen{\{\mkern-3.2mu[}}`（右为镜相对）；MathML 侧才用单码点 `\char`U+27E6`。
- 开放决策（请 professor 冻结）：
  - 方案 ①（推荐，成本低）：维持单码点字形，登记为**已接受偏差**（渲染近似，序列化正确）；
  - 方案 ②：实现复合字形（两个字形 + 负 kern），需布局层支持「复合定界符」节点，改动与用例量较大。
- 若取①，则本项从 T5 移出为「登记不改」；若取②，单独成子包 A3'。

### A4 8 条非 sizeable 宏界符
- 现状（`delimiters.ts`）：`lBrace`/`rBrace`/`llbracket`/`rrbracket`/`llcorner`/`lrcorner`/`ulcorner`/`urcorner` 均 `sizeable: false`。
- KaTeX 真值待核（S0 oracle）：
  - `\ulcorner`/`\urcorner`/`\llcorner`/`\lrcorner` 在 `symbols.ts:305-308` 以符号登记（是否可作 `\left` 定界符须实测）；
  - `\llbracket`/`\rrbracket`/`\lBrace`/`\rBrace` 是宏（`macros.ts:797-812`），KaTeX 中很可能**不可**作 `\left` 实参——若如此，本引擎现状正确，仅需登记。
- 机制草案：按 oracle 结果二分：可 sizeable 的改为 true 并补 `\big*`/`\left` 用例；不可的保持 false 并在 EDITOR-008 注明「与 KaTeX 同不可用」。禁止为凑数改表。
- 验收：`\left\ulcorner x \right\urcorner`（若 KaTeX 支持）；`\left\llbracket`（若 KaTeX 拒绝则本引擎同拒绝，诊断类型对齐）。

### B1 `\middle`
- 现状：parse 无 `\middle` 分支；`\left…\right` 节点只有 open/close/body。
- KaTeX：`\middle` 仅在 `\left…\right` 内合法（`functions/genfrac`/`delims` 相关），生成与左右同伸缩的中缀定界符；裸 `\middle` 报错。
- 机制草案：`delimiters` 节点 body 由「行」改为「行 + 中缀定界符槽」序列（或 body 内允许 middle 子节点）；布局按左右定界符同一高度口径绘制中缀；序列化保留 `\middle`；裸 `\middle` → `unexpected-close`/专用诊断（以 KaTeX 为准）。
- 验收：`\left( a \middle| b \right)`、`\left\{ x \middle\Vert y \right\}`、裸 `\middle` 报错、嵌套 `\left` 内 `\middle` 归属正确。

### B2 `\Braket` / `\Set`
- KaTeX（`macros.ts:971-974`）：两者为宏，展开体使用 `\middle`：
  - `\Braket` = `\bra@ket{\left\langle}{\,\middle\vert\,}{\,\middle\vert\,}{\right\rangle}`；
  - `\Set` = `\bra@set{\left\{\:}{\;\middle\vert\;}{\;\middle\Vert\;}{\:\right\}}`。
- 机制草案：B1 落地后按 KaTeX 源逐字登记宏（含 `\bra@ket`/`\bra@set` 助手与 `\set` 小写变体是否一并纳入，请 professor 裁定范围）。
- 验收：`\Braket{a|b}`、`\Braket{a|b|c}`、`\Set{x|x>0}`；与 KaTeX oracle 结构对照；断言 `\middle` 数量与类别。

### C1 宏体内零参内建宏不展开（F1）
- 现状：`expandZeroArg`→`emitExpandedToken` 只递归 0 参**用户**宏；预定义宏体原样落文本 → `unsupported-command`（`\def\x{\R}\x`）。
- 机制草案（高风险）：`emitExpandedToken` 对预定义宏也做一次重定位展开；须防递归环（守卫）、保持 posMap 语义（内建宏体位置相对字面量 → 调用点重定位）、不得改变既有用户宏展开行为。
- 备选：登记为长期限制、不修（若 professor 判定收益低）。
- 验收：`\def\x{\R}\x` → `\mathbb{R}`；`\def\x{\larr}\x`；`\def\x{\x}\x` 守卫报错而非死循环；全量宏用例零回归。

## 3. S0 前置：KaTeX oracle 实测清单

在动代码前，用 KaTeX v0.19.1 dist 逐项取真值并回写本文件：

1. `\left\ulcorner x\right\urcorner`、`\left\llbracket x\right\rrbracket`、`\left\lBrace x\right\rBrace` 是否接受（报错则记录错误文案）。
2. `\left. x\right|` 结构与空侧表现。
3. `\middle`：合法位置、裸用错误文案、与 `\left/\right` 嵌套归属。
4. 字面 `<` `>` `/` `.` `\|` 的类别、字形与序列化拼写。
5. `\Braket`/`\Set` 展开后结构（middle 数量、类别）。
6. F1：`\def\x{\R}\x` 在 KaTeX 的结果（作为 C1 目标）。

## 4. 子包派单顺序（建议）

1. **T5-A1/A2/A4**（界符与字面量，低风险，先落地）
2. **T5-B1**（`\middle`）→ **T5-B2**（`\Braket`/`\Set`）
3. **T5-A3** 决策落地（方案①登记或②复合字形）
4. **T5-C1**（F1，最后评估；可单独 NO-GO）

每包独立提交、独立 qa、独立三签推送；不与 T6 混包。

## 5. 验收门（每包）

- 六门全绿（vitest、根/包 tsc、eslint、build、domfree、浏览器 39/13/26、七路径零 diff）。
- 本包用例 + KaTeX oracle 对照夹具；序列化往返；诊断类型/位置逐条登记。
- 交付同 SHA + 文件哈希 + 复现命令 + 已测/未测；STATUS 记「待QA」。

## 6. 允许 / 禁止路径

- 允许：`packages/formula-editor/` 内与本包相关的 kernel/layout/test 文件；`docs/refactor/` 本派单、`EDITOR-008.md` 限制行、`STATUS.md`。
- 禁止：其它包与 `apps/`；`AGENTS.md`；T6 已交付文件（除非本包明确涉及且经冻结）；任何未经三签的推送。

## 7. 待 professor 冻结的决策点

1. A3 取方案 ①（登记偏差）还是 ②（复合字形）？
2. A4 以 oracle 为准二分，是否同意「KaTeX 不支持则保持非 sizeable + 登记」的口径？
3. B2 范围是否含 `\set` 与 `\bra@ket`/`\bra@set` 助手？
4. C1 是否保留在 T5 内（作为最后一包），还是登记为长期限制？
5. 子包顺序与是否允许 A1/A2 合并为一个提交。
