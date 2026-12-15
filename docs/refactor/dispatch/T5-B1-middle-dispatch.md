# T5-B1 细化派单：`\middle`（左中右定界符）

- 建单：2026-12-14，coder-fx（**已获 P4 有条件冻结，见 §7；待 `T5-A` 推送后实施**）
- 依据：总拆解 `docs/refactor/dispatch/T5-known-limits-dispatch.md` §3bis 第 4 条（`unexpected-close` 口径）+ §3.1/§3.2 oracle。
- **硬前置**：`T6` 三签推送 + `T5-A` 合并推送前，不动本包产品代码；B1 依赖 A1 的空定界符机制。

## 1. 范围

| 项 | 内容 | 目标行为（KaTeX v0.19.1 已测） |
| :--- | :--- | :--- |
| B1-1 | `\left( a \middle\| b \right)` | 接受；中缀定界符与左右同高同伸缩 |
| B1-2 | `\left\{ x \middle\Vert y \right\}` | 接受；`\middle` 实参支持全部可伸缩定界符（含 `.`） |
| B1-3 | 裸 `a \middle\| b` | `unexpected-close`，文案对齐 KaTeX `\middle without preceding \left` |
| B1-4 | 嵌套：`\left( \left[ a \middle\| b \right] \middle/ c \right)` | `\middle` 归属**最近**未闭合 `\left`；跨花括号组仍归属外层 `\left`（`\left( a{b\middle\|c}d \right)` 合法） |
| B1-5 | `\noexpand\middle` | 原样放行（`NON_EXPANDABLE_COMMANDS` 已含 `middle`，补测试） |

## 2. 机制草案

1. **节点**（`types.ts` + `nodes.ts` 联合类型）：新增
   `{ type: 'middle', id, delimiter: FormulaDelimiter }`。
   序列化（`serialize.ts`）：`'\\middle' + node.delimiter`（原拼写，不反推 glyph）。
   序列化补 `case` 后，`serializeNode` 的穷举 `never` 检查会强制其它模块补分支。
2. **解析**（`parse.ts`）：
   - 解析器闭包内加 `let leftRightDepth = 0`；
   - `case 'left'`：`readDelimiterToken('\\left', true)` **读完之后** `leftRightDepth += 1`（缺参不增深度），`\right` 实参读完 `leftRightDepth -= 1`（用 `try/finally`，异常路径不泄漏）；以 §7.3 冻结口径为准，本节草案的「读前」表述作废；
   - 新增 `case 'middle'`：`leftRightDepth === 0` 时 `throw new ParseError('unexpected-close', start, '\\middle without preceding \\left')`；否则 `{ type:'middle', delimiter: readDelimiterToken('\\middle', true) }`。
   - 深度计数天然穿透花括号/`\frac` 实参/环境体（同一闭包）；`\middle` 在环境内、`\frac` 实参内的合法性以 KaTeX 实测为准，差异登记（见 §6）。
3. **实参集合**：`\middle` 与 `\left`/`\right` 同集（B1 依赖 `T5-A` 的 `<>/.`），`\middle.` 空字形沿用 A1 机制；`readDelimiterToken` 复用，不另建表。
4. **布局**（`layout.ts`）：
   - `layoutNode` 增加可选参 `middleHeight?: number`，`layoutRow`/递归实参一并透传（默认 `undefined`）。
   - `middle` 节点布局：`getDelimiter(delimiter)`；`glyph === ''` → 零宽盒（同 A1，无 `text`、无 mark）；否则 `measureDelimiterGlyph(glyph, fontSize, middleHeight, metrics)`，几何与 `delimiterSize` 同口径（字高中线对基线居半，`box.text = glyph`）。
   - `delimiters` 分支：先按现状布局 `body`；若 `containsMiddle(node.body)`（搜集止于 `\frac`/矩阵/嵌套 `delimiters`），取 `targetHeight = node.stretchy ? body.height + fontSize * 0.2 : undefined` **重排 body 一次**（`middleHeight = targetHeight`）；`targetHeight` 直接用于 open/close/middle 与最终 `height`，**不得**用第二遍 `body.height` 重算（第二遍不递归重排同一层，避免循环）。
   - 中缀与左右同高：`targetHeight` 与左右一致；`glyphHeight = max(open, close, middle)`；`box.height` 用三者最大值，`center` 对三者统一。
   - 行内间距：`\middle` 两侧各 0.05em（KaTeX `lspace/rspace="0.05em"`）。在 `layoutRow` 的相邻间距计算中按节点类型 `middle` 特判（不扩 `MathClass` 表），并与 `spacing.ts` 的类判定解耦。
5. **渲染**：`box.text` 路径已支持字形（同 `delimiterSize`），`draw.ts` 无需新角色；若用 marks 则复用 `delimiter-open` 形态但**不新增 role**（默认取 `box.text` 方案）。
6. **诊断**：类型 `unexpected-close`，位置为 `\middle` 命令起始；不新增 `FormulaDiagnosticType`。

## 3. 用例（新增 `test/t5-b1-middle.test.ts` + DOM）

- 解析/序列化往返：`\left( a \middle| b \right)`、`\left\{ x \middle\Vert y \right\}`、`\left. a \middle/ b \right.`、嵌套归属、`\left( a{b\middle|c}d \right)`。
- 拒绝：裸 `a\middle| b` → `unexpected-close` @6 文案含 `without preceding`；`\middle` 在 `\right` 之后 → 拒绝；未闭合 `\left( a \middle|` → `unclosed-group`。
- 布局：中缀字形高度 ≥ 内容高度；`\middle.` 零宽无 DOM `<text>`；`\left( x \middle| \frac{a}{b} \right)` 后 open/close/middle 同高。
- `\noexpand\middle` 原样保留（扩展现有 `\noexpand` guard 用例）。
- 回归：`T5-A` 全部用例、P11 拒绝 144 例、既有 `\left…\right` 几何零 diff（`\left` 无 `\middle` 时 layout 第一遍路径不变）。

## 4. 允许 / 禁止路径

- 允许：`src/kernel/types.ts`、`src/kernel/nodes.ts`、`src/kernel/latex/parse.ts`、`src/kernel/latex/serialize.ts`、`src/layout/layout.ts`、`src/layout/spacing.ts`（仅如需行内特判）、`test/` 新增与本包用例、`docs/refactor/` 本文档/总派单/`EDITOR-008.md`/`STATUS.md`。
- 禁止：`gullet.ts`（B2 助手）、其它包与 `apps/`、`AGENTS.md`、任何未三签推送；不得改动非 `\middle` 的既有几何。

## 5. 验收门

六门全绿 + 本包用例 + KaTeX oracle 对照（结构与高度）；交付同 SHA + 文件哈希 + 复现命令 + 已测/未测；STATUS 记「待QA」。

## 6. 限制与待冻结决策

1. **环境/实参内 `\middle`**：`\left(\begin{matrix}\middle|\end{matrix}\right)`、`\left(\frac{\middle|}{2}\right)` 的 KaTeX 真值未测；实现前补 oracle，合法则放行、非法则在进入 `\begin`/`\frac` 实参时重置深度（或解析后校验）并登记。
2. **中缀间距**：0.05em 特判是否引入 `spacing.ts` 新类，还是 `layoutRow` 局部特判（建议后者，减小波及）。
3. **`\middle` 后可跟 `\big*` 等命令**：KaTeX 只接受单定界符实参；跟命令按 `readDelimiterToken` 现有规则拒绝，文案沿用。
4. **行内原子节点契约**：`FormulaDelimitersNode.body` 保持 `FormulaRow` 不变，`middle` 作为 body 内普通原子，不新增字段（professor §3bis 第 4 条）。

## 7. P4 冻结记录与纠偏（2026-12-14 17:20，professor-fx）

**结论：有条件冻结**（在 `T5-A` 推送后实施）。必须落实 4 点：

1. **透传边界**：`containsMiddle` 与 `middleHeight` 透传**止于**嵌套 `delimiters`（及 `matrix`/`frac`）；两遍重排直接复用第一遍算出的 `targetHeight`，**不得**对重排后的 `body.height` 二次加 `0.2 * fontSize`（防膨胀漂移）。
2. **重排位置**：两遍重排置于 `layout.ts:412` `isLegacyParenDelimiter` 分支**之前**，确保 `\left( a \middle| b \right)` 的存量括号路径同样拉伸；无 `\middle` 的路径保持零改动。
3. **深度计数位置**：`leftRightDepth += 1` 放在 `readDelimiterToken('\\left', true)` **之后**（对齐 KaTeX `delimsizing.ts:190-197`），避免 `\left` 缺参时深度泄漏。
4. **中缀间距**：同意 `layoutRow` 局部 0.05em 特判；须**让位于 `spacing` 守卫**（防 `\,\middle\vert\,` 与自动间距叠加），且 `\middle.` 不加空隙；实现前补跑环境体/`\frac` 实参及 `\middle|^2` 的 oracle 并回写本派单。

### 7.1 实现前 oracle 结果（2026-12-14 17:50，coder-fx，KaTeX v0.19.1 dist）

| 表达式 | KaTeX 结果 |
| :--- | :--- |
| `\left( a\middle\| b\right)` | OK；middle = `mo fence lspace/rspace 0.05em`，字形 `\|` |
| `\left\{ x\middle\Vert y\right\}` | OK；middle 字形 `∥` |
| `\left(\frac{\middle\|}{2}\right)` | **合法**；middle 在 `\frac` 分子内，`lspace/rspace 0em`（上下文间距为 0） |
| `\left(\begin{matrix}\middle\|\\1\end{matrix}\right)` | **合法**；middle 在矩阵单元格内，`lspace/rspace 0em` |
| `\left( a\middle\|^2 b\right)` | OK；`^2` 挂在 middle 上（`msup` 底为 middle） |
| `\left( a\middle. b\right)` | **MathML 支路**渲染可见 `.`（`mo fence lspace/rspace 0.05em`）；**HTML 支路**（`makeNullDelimiter`）输出 `<span class="nulldelimiter"></span>`，无字形、无间距（见 §7.2 裁定） |
| `\left( a{b\middle\|c}d\right)` | OK；middle 在嵌套花括号组内，归属外层 `\left` |
| 裸 `a\middle\| b` | ERR `\middle without preceding \left at position 9` |

**据此修正**：
- `\middle` 在 `\frac`/矩阵实参内合法（不重置深度），间距按 0em 处理，登记与 body 级 0.05em 的差异。
- `\middle.` 按**空定界符**实现（见 §7.2 professor 裁定）：无可见字形、不参与拉伸、不叠加 0.05em；序列化保留 `\middle.`。
- `\middle` 可挂角标（`\middle|^2`）：若本引擎 `middle` 原子默认不可挂，需在 `canAttachScript` 放行 middle（或登记差异，实现前定）。
- 裸用诊断位置 = `\middle` 的 `\` 起点（KaTeX 报 9，随输入而定）。
- 本表 MathML 输出来自 KaTeX `output:'mathml'`；FormulaX 视觉口径取 HTML 支路（`makeNullDelimiter`），与上表 MathML 的 `.` 差异已由 §7.2 裁定收口。

### 7.2 professor 裁定（2026-12-14 18:05，回执 `32f03b4f`）

**B1 `\middle.`：保留空定界符语义**——无可见字形、不参与拉伸、不叠加两侧各 `0.05em` 自动间距，序列化保留 `\middle.` 拼写。依据：KaTeX v0.19.1 HTML 支路走 `makeNullDelimiter`（实测 `\left( a\middle. b\right)` → `<span class="nulldelimiter"></span>`），MathML 支路的可见点与 0.05em 不作为视觉口径。`\middle|` 等非空字形仍按 0.05em 与左右同高拉伸。

### 9. 实现前代码定位（2026-12-14 18:45，coder-fx 预研；仅文档，未动产品代码）

逐包实现时按下列锚点改，`T5-A` 推送后即可开工。行号以 `e359e53` 为准，实现时以实际内容为准。

**2026-12-15 10:0x 按 §7 冻结口径校正本表**（professor P4 GO 附言）：① 深度 `+=1` 改为「读完合法左定界符之后」，`\left` 缺参不增深度；② 第一遍算出的 `targetHeight` 同时用于左右与中缀，**不得**用第二遍 `body.height` 重算或再加 `0.2*fontSize`；③ 解析深度可穿透 `\frac`/矩阵，但 `containsMiddle` 搜集与 `middleHeight` 透传**止于** `\frac`/矩阵/嵌套 `delimiters`；④ 无中缀时保持原单遍路径。

| 环节 | 文件:行 | 现状 | 本包改动 |
| :--- | :--- | :--- | :--- |
| 节点类型 | `src/kernel/types.ts:76`（`FormulaDelimiterSizeNode` 模板）、`:334`（`FormulaNode` 联合） | 无 `middle` | 新增 `FormulaMiddleNode { type:'middle'; id; delimiter: FormulaDelimiter }`；并入联合（穷举处会编译报错，逐一补） |
| 工厂/序列化 | `src/kernel/nodes.ts:66`（`delimiters` case）、`createNodeId` | — | 序列化加 `case 'middle'`：`'\\middle' + node.delimiter`（原拼写，不反推 glyph） |
| 解析 | `src/kernel/latex/parse.ts:202`（`case 'left'`）、`:205`/`:209`（`readDelimiterToken`）、`:211`（`case 'right'`）、`:359`（`readDelimiterToken`） | 无 `middle`、无深度计数 | 闭包加 `let leftRightDepth = 0`；`\left` **读完合法定界符之后** `+=1`（`\left` 缺参不增深度，对齐 §7.3），`\right` 在其定界符读取后 `-=1`（`try/finally` 保证异常回滚）；新增 `case 'middle'`：`leftRightDepth===0` → `ParseError('unexpected-close', start, '\\middle without preceding \\left')`，否则造 `middle` 节点。深度计数**穿透** `\frac`/矩阵/嵌套组（合法），仅"外组伸缩高度传递与 `containsMiddle` 搜集"止于这些边界（见下行） |
| 布局签名 | `src/layout/layout.ts:146`（`layoutNode` 5 参） | 无 `middleHeight` | 加可选参 `middleHeight?: number`；仅向**同一 delimiters 组内的 body 递归**透传；**传递止于** `\frac` 实参、矩阵单元格、嵌套 `delimiters`（其内部 `middle` 取 `middleHeight=undefined` → 自然高度、类间距 0em，见 §7.1） |
| 布局·定界符组 | `src/layout/layout.ts:~405`（`case 'delimiters'`）、`:412`（`isLegacyParenDelimiter` 存量分支）、`:511` | 单遍布局 | 先按现状排 `body`；`containsMiddle(body)`（**搜集止于** `\frac`/矩阵/嵌套 `delimiters`，不穿透）时取 `targetHeight = node.stretchy ? body.height + fontSize*0.2 : undefined`，**重排 body 一次**（只给本组 body 传 `middleHeight=targetHeight`）；`targetHeight` **直接用作** open/close/middle 字形高度与最终 `height`，**不得**用第二遍 `body.height` 重算或再叠加 `0.2*fontSize`；**第二遍不再触发重排**（防循环）。`glyphHeight = max(open, close, middle)`（三者同取 `targetHeight` 时即该值） |
| 布局·中缀 | 新增 `case 'middle'` | — | `getDelimiter`；`glyph===''`（`\middle.`）→ 零宽盒、无 `text`/`mark`、不进 0.05em；否则 `measureDelimiterGlyph(glyph, fontSize, middleHeight, metrics)`，`box.text=glyph`，与 `delimiterSize` 同口径 |
| 行内间距 | `src/layout/layout.ts:116-130`（`layoutRow` 间距段）、`src/layout/spacing.ts:102/124`（左/右缘类）、`:150`（`interAtomGapEm`） | 按类间距 | 相邻含 `middle` 时**特判各 0.05em**（不扩 `MathClass` 表）；**显式 spacing 原子在场时让位**（沿用 `previous/current.type==='spacing'` 早退，`\middle.` 不叠加 0.05em） |
| 间距穷举 | `src/layout/spacing.ts:50`（`mathClassOfNode` 穷举 switch） | — | 加 `middle` 分支：`'ord'`（默认类，不参与类间距；实际间距由上一行特判给） |
| 绘制 | `src/view/draw.ts:77`（文本白名单 `symbol\|function\|delimiterSize`） | 白名单 | **必加 `middle`**，否则 `box.text` 字形不绘制（`\middle\|` 会空）；`box.text!==undefined` 守卫已在 `e359e53` 就位，`\middle.` 自然不出空 `<text>` |
| 诊断 | `src/kernel/types.ts:402`（`FormulaDiagnosticType`） | 有 `unexpected-close` | 复用，不新增类型 |

**实现口径提醒**（源自 §7/§7.1/§7.2）：
1. `\middle.` = 空定界符：无字形、不拉伸、**不加 0.05em**；序列化保留 `\middle.`。
2. 非空 `\middle|` 与左右同高、各 0.05em。
3. `\middle` 在 `\frac`/矩阵实参/花括号组内**合法**（同一闭包深度计数天然穿透），但其高度**不跟外层组拉伸**（`middleHeight` 不透传、`containsMiddle` 不搜集），上下文类间距 0em。
4. `\middle|^2` 可挂角标：`canAttachScript`（`nodes.ts:147`）`default: return true`，新 `middle` 类型天然落 default，**无需放行**（`parse.ts:130` 会照常并入 `scripts`），与 KaTeX 一致。
5. 存量 `\left…\right`（无 `\middle`）必须**零几何 diff**：`containsMiddle` 为假时走原单遍路径，不得改变既有输出。
