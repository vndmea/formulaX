# T5-B2 细化派单：`\Braket` / `\Set` / `\set`（braketHelper）

- 建单：2026-12-14，coder-fx（**已获 P4 有条件冻结，见 §7；待 `T5-B1` 推送后实施**）
- 依据：总拆解 §3bis 第 5 条（范围含 `\set`，不暴露 `\bra@ket`/`\bra@set`）+ KaTeX `macros.ts:925-976` 源码与 §3.2 oracle。
- **硬前置**：`T6` 三签推送、`T5-A`/`T5-B1` 合并推送前，不动本包产品代码（依赖 B1 的 `\middle`）。

## 1. 范围与 KaTeX 语义（源码逐字）

| 宏 | 展开（KaTeX） | 语义 |
| :--- | :--- | :--- |
| `\Braket{arg}` | `\bra@ket{\left\langle}{\,\middle\vert\,}{\,\middle\vert\,}{\right\rangle}` | arg 内**每根**分隔竖线 → 一个 `\,\middle\vert\,`；仅相邻**字面**竖线（`|`+`|`）合并成一个（`||`→1），两个 `\|` 命令各出一个（`\|\|`→2，KaTeX v0.19.1 实测，professor 裁定 B2-03，见 §7.6）；外层 `\left\langle … \right\rangle` |
| `\Set{arg}` | `\bra@set{\left\{\:}{\;\middle\vert\;}{\;\middle\Vert\;}{\:\right\}}` | arg 内**仅首个**：`\|`→`\;\middle\Vert\;`；`\|\|`→`\;\middle\Vert\;`（一次消费两个）；单个 `|`→`\;\middle\vert\;`。其余 `|` 保持普通竖线 |
| `\set{arg}` | `\bra@set{\{\,}{\mid}{}{\,\}}` | 外层**普通花括号**（非 `\left/\right`，`mo stretchy="false"`）；**仅首个** `|`→`\mid`；`\|\|` 不合并；`\|` 不特殊处理 |
| `bra@ket`/`bra@set` | 助手，不可直接调用 | **不对外暴露**（用户写 `\bra@ket` 仍按未知命令） |

oracle 已确认（§3.2）：`\Braket{a{b|c}d}` 中间符落在嵌套组内；`\Braket{a\|b}` 产生一个 middle、`\Braket{a\|\|b}` 产生**两个**（§7.6 订正：前两版此处写成「都只产生一个」，与 KaTeX v0.19.1 实测相反）；`\Set{a|b|c}` 仅首个替换；`\set{a|b}` 为 `\mid` + 普通花括号。实现前补测：`\set{a||b}`、`\Set{a\|\|b}`、嵌套 `\Braket{\Braket{a|b}|c}` 的归属。

## 2. 机制草案（`gullet.ts` 专用助手，不用字符串宏表）

1. **登记**：`PREDEFINED_MACROS` 的 `BuiltinMacroSpec` 增 `helper?: 'braket' | 'set'`（`\Braket`/`\Set` → braket，`\set` → set），`numArgs: 1`，`literal` 仅占位（不参与展开）。
2. **分派**：主循环 `builtin && builtin.builtin` 分支中，`helper` 非空 → 调 `expandBraketHelper(tok, spec, ctx, tokens, i)`。
3. **助手实现**（token 拼接，复用主循环展开）：
   - `readArg(tokens, i + 1)` 取 arg token 流（花括号组已解包；缺参按现有宏口径报错/空参）。
   - 扫描 arg tokens，**任意花括号深度**（KaTeX 宏作用域穿透组）：
     - braket：`|` → `\,\middle\vert\,`；相邻**字面** `||` 合并为一个；命令 token `\|` → 同（两个 `\|` 相邻不合并，各出一个，§7.6）；
     - set：仅首次命中，`||`/`\|` → `\;\middle\Vert\;`，单个 `|` → `\;\middle\vert\;`，此后原样；
     - set（小写）：仅首次 `|` → `\mid`；`\|`/`||` 原样不处理。
   - 拼装 `left + 变换后 arg + right` 的新 token 数组，`tokens.splice(i, consumed, ...newTokens)` 后**不前进索引**，交主循环继续（arg 内其它宏/嵌套 `\Braket` 自然展开）。
   - 位置：left/right 合成 token 用调用点 `tok.pos`；中缀 token 用触发 `|` 的原 token pos；arg 原 token 保位置；`emit` 逐字符钳制已覆盖越界。
   - `one`（仅首个）语义**不需要**作用域宏重定义：本引擎 `|`/`\|` 不是宏，只替换首个、其余保留即等价；嵌套 `\Braket` 各自独立扫描（外层替换不进入内层 arg？以 oracle 为准，差异登记）。
4. **展开顺序**：新 token 进入主循环时，`\left…\right` 是 `NON_EXPANDABLE_COMMANDS`，`\middle` 已登记，`\middle` 节点由 B1 解析；`\,\;` 为 spacing 命令。
5. **序列化**：宏本身不留节点，序列化输出**展开后**文本（`\left\langle a\,\middle\vert\,b\right\rangle`），与 `\R`→`\mathbb{R}` 同口径；派单登记「宏拼写不保真」。
6. **冲突**：现有 `\bra`/`\ket`/`\braket`/`\Bra`/`\Ket` 字符串宏不受影响；`\Braket` 大小写敏感，`\set` 与 `\Set` 分开登记。

## 3. 用例（新增 `test/t5-b2-braket.test.ts` + DOM）

- braket：`\Braket{a|b}`、`\Braket{a|b|c}`（两个 middle）、`\Braket{a\|b}`（一个 middle）、`\Braket{a\|\|b}`（**两个** middle，§7.6）、`\Braket{a{b|c}d}`（嵌套组内 middle）、七种竖线形态枚举（`|`/`||`/`|||`/`\|`/`\||`/`|\|`/`\|\|` → 1/1/2/1/2/2/2，锁 KaTeX 口径）。
- set：`\Set{x|x>0}`、`\Set{a|b|c}`（仅首个 middle，其余普通 `|`）、`\Set{a\|b}`、`\Set{a\|\|b}`（`\Vert`）、`\Set{a{b|c}d}`。
- 小写：`\set{a|b}`（`\mid`，普通花括号，stretchy=false）、`\set{a||b}`（第二个 `|` 普通）、`\set{a\|b}`（`\|` 不特殊）。
- 嵌套/实参：`\Braket{\frac{a|b}{2}}`、`\Braket{\Braket{a|b}|c}`、`\Set{\Set{a|b}|c}`、`\Set{\Braket{a|b}|c}`、`\Braket{\left|x\right| | y}`（内层左右竖线保留、仅外层分隔替换）、缺参报错文案、`\Braket` 在用户宏体内。
- 结构断言：middle 数量/类别（`\vert` vs `\Vert` vs `\mid`）、外层是否 `\left/\right`、序列化往返再解析同构。
- 回归：`\bra`/`\ket`/`\braket`/`\Bra`/`\Ket` 既有用例零改动；B1 `\middle` 用例全过。

## 4. 允许 / 禁止路径

- 允许：`src/kernel/latex/gullet.ts`（PREDEFINED 表与专用助手）、`src/kernel/symbols.ts`（**仅新增** `symbolEntry('mid', '∣', 'rel')`，professor 2026-12-15 裁定放行，见 §7.3）、`test/` 新增与本包用例（含已随登记项调整条目的 `test/symbols.test.ts`、`test/symbols-extended.test.ts`）、`docs/refactor/` 本文档/总派单/`EDITOR-008.md`/`STATUS.md`。
- 禁止：解析/布局层改动（B1 已完成）、其它包与 `apps/`、`AGENTS.md`、任何未三签推送；不得改既有 5 个 bra/ket 宏的展开体；`symbols.ts` 除 `mid` 一行外不得有任何改动。

## 5. 验收门

六门全绿 + 本包用例 + KaTeX oracle 结构对照；交付同 SHA + 文件哈希 + 复现命令 + 已测/未测；STATUS 记「待QA」。

## 6. 限制与待冻结决策

1. 嵌套 `\Braket` 的外层替换是否穿透内层 arg（KaTeX 宏作用域行为）——实现前 oracle，按真值实现或登记差异。
2. `\Braket` 实参非花括号单 token（`\Braket a`）按 KaTeX `consumeArg` 口径接受单 token；实现沿用 `readArg` 语义。
3. `\bra@ket`/`\bra@set` 不暴露：用户直接输入 `\bra@ket{…}` / `\bra@set{…}` 当场报 **`invalid-character`**（`@` 在实参内是普通字符）。本包用两条固定用例精确断言该类型（`\bra@ket{a|b}`、`\bra@set{a|b}`），不再接受 `unsupported-command` 的宽断言（professor 2026-12-15 裁定，见 §7.3）。
4. 序列化不保宏拼写（与既有 `\R` 口径一致），EDITOR-008 登记。
5. 别名：`\let\BB=\Braket` 可用（定义复制带 helper，顶层与嵌套都生效）；**实参内声明** `\Set{\let\BB=\Braket \BB{a|b}|c}` 也支持（§7.6），属本引擎扩展——KaTeX v0.19.1 对该形态报 `Undefined control sequence: \BB`。作用域按扫描期活动命名空间，**不随实参花括号隔离**（`\Braket{\let\BB=x}` 之后 `\BB` 仍可见，与 TeX 局部性不同），登记为限制。`\def\BB{\Braket}`/`\newcommand{\BB}{\Braket}` 这类宏体别名在顶层即报 `unsupported-command`，属展开层 `emitExpandedToken` 只递归 0 参用户宏的既有边界，本包不改（§7.5 第 3 条）。

## 7. P4 冻结记录与纠偏（2026-12-14 17:20，professor-fx）

**结论：有条件冻结**（在 `T5-B1` 推送后实施）。对照 KaTeX `macros.ts:925-976` 须补 2 处扫描守卫：

1. **嵌套 Braket 守卫**：`expandBraketHelper` 扫描 `arg` 遇嵌套 `\Braket`/`\Set`/`\set` 时，用 `readArg` **跳过其整个实参并原样保留**；防止外层 `one=true` 先耗尽首个 `|` 后，`\Set{\Set{a|b}|c}` / `\Set{\Braket{a|b}|c}` 的内层替换算错。
2. **定界符命令守卫**：扫描遇 `\left`/`\right`/`\middle`/16 条 `\big*` 时，跳过紧随的 1 个非空白定界符实参（如 `\Braket{\left|x\right|}` 的 `|` 不被误替换）。

同时确认：单 token 实参沿用 `readArg`、不暴露 `\bra@ket`/`\bra@set`、序列化不保宏拼写；实现前补跑上述嵌套与定界符 oracle（含 `\Set{\Set{a|b}|c}`、`\Set{\Braket{a|b}|c}`、`\Braket{\left|x\right|}`）并回写本派单。

### 7.1 实现前 oracle 结果（2026-12-14 17:50，coder-fx，KaTeX v0.19.1 dist）

| 表达式 | KaTeX 结果 |
| :--- | :--- |
| `\Set{\Set{a\|b}\|c}` | OK；内层 `\Set` 保留自己的 middle，外层**跳过内层实参**后把外层 `\|` 变 middle（验证守卫 (a) 必要） |
| `\Set{\Braket{a\|b}\|c}` | OK；同上，内层 `\Braket` 的 middle 与外层 middle 各一 |
| `\Braket{\left\|x\right\|}` | **KaTeX ERR** `Got function '\mskip' with no arguments as argument to '\left'`；**FormulaX（按守卫 (b)）正常渲染**：内层 `\left|…\right|` 保留为左右定界符、不生成 `\middle`；**有意差异已登记**（§7.2） |
| `\Braket{\frac{a\|b}{2}}` | OK；middle 在 `\frac` 分子内（替换穿透 `\frac` 实参） |
| `\Set{a\|\|b}`（两个 `\|` 命令） | OK；首个 `\|` → `\;\middle\Vert\;`，第二个 `\|` 保持普通 `∥` |
| `\set{a||b}`（两个普通竖线） | 首个 `|` → `\mid`，第二个 `|` 原样普通 `∣` |
| `\set{a\|b}`（单个 `\|`） | `\|` 原样保留（普通 `∥`），不替换 |
| `\Braket{a\|\|b}` | OK；两个 `\|` 各出一个 middle，共**两个**（原表「合并为单个」错误，§7.6 订正；KaTeX `midMacro(true)` 不合并） |

**据此修正**：
- 守卫 (a) 必须实现（嵌套宏先跳过整段实参），否则外层 `one=true` 会误吞内层首个 `|`。
- 守卫 (b) 的 `\left|…\right|` 在 KaTeX 本身报错；经 professor §7.2 裁定，FormulaX **按守卫正常渲染**并登记为有意差异，不复制该错误。
- `\set` 的 `\|\|` 不合并（middleDouble 为空），与 `\Set` 区分。

### 7.2 professor 裁定（2026-12-14 18:05，回执 `32f03b4f`）

**B2 守卫 (b)：同意并登记有意差异。** `\Braket{\left|x\right|}` 应正常渲染，内层两根字面竖线保留为左右定界符，**不生成 `\middle`**；验收建议用 `\Braket{\left|x\right| | y}`——只有外层分隔竖线被替换为 `\middle`，内层 `\left|x\right|` 原样保留。此差异（KaTeX ERR / FormulaX 接受）在 EDITOR-008 与 QA 对照矩阵登记。

### 7.3 `\set` 的 `\mid` 缺口裁定（2026-12-15，professor-fx，回执 `58d5bfa4`）

**结论：选方案 1。** 引擎此前只有 `nshortmid`，`\mid` 报 `unsupported-command`，而 `\set` 的展开目标是 `\mid`。裁定内容：

1. **放行 `packages/formula-editor/src/kernel/symbols.ts`**，**仅新增** `symbolEntry('mid', '∣', 'rel')`（U+2223）；`\mid` 按关系符处理、**不可伸缩**（不是定界符表项，`\vert` 仍只在 `delimiters.ts` 里作可伸缩 ord）。
2. **小写 `\set` 沿冻结规格**：仅首个字面 `|` 换 `\mid`，`||` 不合并、`\|` 不处理，外层为**普通花括号**（非 `\left/\right`）。
3. **验收必覆盖**：直接输入 `\mid`；`\set` 展开后的保存重开；普通花括号（不可伸缩）；首个分隔符规则。
4. **§6 第 3 条改为**：两个私有助手直接输入固定报 `invalid-character`，用两条固定用例精确断言该类型（不接受 `unsupported-command`）。
5. 沿用现有词法，不新增解析机制。

### 7.4 补跑 oracle（2026-12-15，coder-fx，KaTeX v0.19.1 dist，MathML 支）

| 表达式 | KaTeX MathML 结构 |
| :--- | :--- |
| `\set{a|b|c}` | `{`(stretchy=false) 细空 `a` **`<mo>∣</mo>`** `b` **`<mi mathvariant="normal">∣</mi>`** `c` 细空 `}` → 首个是**关系符**、其后是普通 ord |
| `\set{a\|\|b}` | `a` `<mo>∣</mo>` `<mi mathvariant="normal">∣</mi>` `b` → 首个关系符，第二个单独普通竖线（`\|\|` 未合并为双竖） |
| `\set{a\|b}` | `a` `<mi mathvariant="normal">∥</mi>` `b` → `\|` 原样、**不**替换 |
| `\set{\set{a|b}\|c}` | `{{a∣b}∣c}`，内外两处都是 `<mo>∣</mo>`（守卫 (a) 下外层只消费自己剩下的首个 `|`） |
| `\Set{a\|\|b}` | 首个 `\|\|` → 单个 `<mo fence lspace="0.05em" rspace="0.05em">∥</mo>`；其后的 `\|` → `<mi ∥>` 普通 |
| `a\mid b` | `<mo>∣</mo>`（关系符，与 `a\|b` 的 `<mi ∥>` 相对照） |

结论：本引擎「首个换 `\mid`（rel）、其余保留字面 `|`（ord）」与 KaTeX 一致；两侧间距由关系符类自动给出，与 `\Set` 的 `\middle` 显式 `\,`/`\;` 不同源，无需额外拼 spacing。

### 7.5 预审修复（2026-12-15，professor-fx 预审 `40cb4e60`，coder-fx）

三条均在候选 `227e985` 上先复现、修后复测：

1. **`\left` 后多个空白**。复现：`\Braket{\left  |x\right| | y}`（两个空格）报 `invalid-character`@15「expected a delimiter after \left」——守卫 (b) 只越过一个空白 token，第二个空格被当作定界符，真正的 `|` 被改写成 `\,`。修复：逐个跳过并**保留全部**空白，再原样保留紧随的定界符 token（与 `parse.ts` `readDelimiterToken` 的 `skipWhitespace` 同口径）。覆盖两个空格、制表符、换行三种。
   - oracle 事实（补测）：KaTeX v0.19.1 对 `\Braket{\left|x\right|}` 即使**无空格**也报错——braket 实现把 `|` 重定义为展开成 `\mskip` 的宏，`\left` 取不到定界符。故守卫 (b) 仍是 §7.2 登记的有意差异（KaTeX ERR / FormulaX 接受），本修复只让该差异在空白形态下也成立。
2. **嵌套展开绕过计数**。复现：1 个外层 + 1000 个嵌套 `\Set`（共 1001 次展开）仍成功；嵌套分支直调 `emitHelper`，未走 `guardExpansion`。修复：嵌套分支先 `guardExpansion(tok.pos, ctx)` 再展开，与顶层共用 `ctx.expansions`。验收：1 外层 + 999 嵌套（=1000）成功；改 1000 嵌套（=1001）报 `macro-expansion-limit`。
3. **`\let` 别名**。复现：`\let\BB=\Braket \Set{\BB{a|b}|c}` 原输出 `\left\{\:\left\langle a\;\middle\vert\;b\right\rangle|c\:\right\}`——外层 `\Set` 抢走内层首个 `|` 改成 `\;`，自己的 `|` 反而不改。修复：嵌套识别不用硬编码名单，改按活动宏定义查 `ctx.ns.get(name).helper`（`\let` 复制定义时带 helper）。修后与 KaTeX 一致：`\left\{\:\left\langle a\,\middle\vert\,b\right\rangle\;\middle\vert\;c\:\right\}`。oracle：`\let`/`\def`/`\newcommand` 三种别名形态在 KaTeX 结果相同。
   - 限制（既有，非本包引入）：把 helper 写进宏体的写法（`\def\BB{\Braket}`、`\newcommand{\BB}{\Braket}`）在**顶层**即报 `unsupported-command`@体内 `\Braket`——`emitExpandedToken` 只递归 0 参用户宏，不展开内置函数宏。属展开层既有边界，本包不改（见 §6 第 5 条）。
4. **注释口径**：`symbols.ts` 的 `mid` 注释区分源码字符 `|`（U+007C）与展开后的渲染字形 ∣（U+2223）；`gullet.ts` 私有助手注释统一为 `invalid-character`。

### 7.6 B2-03 口径订正与实参内 `\let`（2026-12-15，QA 复核 `eeea07b` + professor 裁定 `80b19baf`）

**B2-03（口径错误，非代码手滑）**：`\Braket{a\|\|b}` 我们原先给 1 个 middle，KaTeX v0.19.1 实测为 **2 个** `<mo fence lspace=0.05em>`。源码依据 `katex.js:15475-15522`：`midMacro(false)` 的前瞻只在「当前 token 是**字面** `|` 且下一个 token 文本也是 `|`」时合并；`\|` 走 `midMacro(true)` 直接返回 middleDouble，**不参与合并**。而 `\Braket` 的 middle 与 middleDouble 展开体同为 `{\,\middle\vert\,}`，故两个 `\|` 各出一个。

- 七种竖线形态实测（KaTeX `<mo>` 计数）与修后本引擎逐一对齐：`|` 1、`||` 1、`|||` 2、`\|` 1、`\||` 2、`|\|` 2、`\|\|` 2。
- 修复：`scanBraketArg` 的 braket 分支合并条件由「`|` 配 `|`、`\|` 配 `\|`」收窄为「仅 `|` + 紧邻字面 `|`」；`\Set`/`\set` 的 `one=true` 逻辑一行未动（其 `\|\|` 合并已与 KaTeX 一致）。
- 订正范围：本派单 §1（表与 oracle 句）、§2 第 3 条、§3 用例、§7.1 表；`test/t5-b2-braket.test.ts` 原第 101 行断言（`\|\|` → 1）改为七形态枚举表。

**实参内 `\let`**：预审后续要求复核 `\Set{\let\BB=\Braket \BB{a|b}|c}`。实测**复现且比推导更严重**——不是「内外各处理自己的竖线」，而是整式报 `invalid-character`@13「expected a delimiter after \left」：扫描先把 RHS 的 `\Braket` 当嵌套 helper 展开，把它后面那个无关的 `\BB` 当作单 token 实参吃掉，主循环随后 `handleLet` 读到的别名体成了被改写的 `\left`，`\BB{a|b}` 展开后 `\left` 背后跟着 `{` 即报错。

- 修复：`scanBraketArg` 遇 `\let` 时先按既有 `handleLet` 就地执行（声明 token 不进入输出），别名随即对后续 token 生效；`\let` 不计数、作用域沿用扫描期活动命名空间，与顶层规则一致。
- 修后输出与 professor 预期一致：`\Set{…}` → `\left\{\:\left\langle a\,\middle\vert\,b\right\rangle\;\middle\vert\;c\:\right\}`；`\Braket{\let\BB=\Set …}` → `\left\langle\left\{\:a\;\middle\vert\;b\:\right\}\,\middle\vert\,c\right\rangle`（内外各一根，共 2）。
- KaTeX 对照：该形态在 KaTeX **报错**（`Undefined control sequence: \BB`，`\let` 在宏实参内不生效），故本修复是登记扩展、不宣称「与 KaTeX 一致」。`\futurelet` 未一并处理（同类缺陷，随 `\def`/`\newcommand` 长尾项）。
