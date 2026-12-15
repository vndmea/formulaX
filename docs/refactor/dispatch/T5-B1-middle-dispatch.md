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

### 7.3 professor 补充裁定（2026-12-15，高度与作用域）

**裁定 A（采纳）：`\frac`/矩阵类与嵌套定界符的既定透传边界保持不变。** 分数、矩阵内的 `\middle` **不跟随外层拉伸**，沿用当前自然字号与间距规则。

**依据（professor 实测，收口 coder 的误读）**：KaTeX `delimsizing.ts:212-260,318-331` 只替换本层直接 `isMiddle` 盒；`buildCommon.ts:553-572` 的 `pstrut` 是**基线定位支柱**，不是字形高度。用 `\rule{0pt}{6em}` 撑高外层后实测：顶层 `\middle|` 与左右均 **11.4em**；分数/矩阵内 `\middle|` 实际 **1.2em**（`isMiddle` 仍在，`pstrut` 3.2em 与 `\big|` 相同），`height+depth` 与 SVG `height` 一致。故 coder 由 `pstrut` 3.2em 得出「KaTeX 跟随外层」的结论作废。

**登记差异**：KaTeX 内层竖线固定 size 1（按项目度量口径 ≈ `1.2em`），本项目取自然字号 `1em`；不追求逐像素对齐，作为已登记差异交 QA，不按缺陷处理。

**撤回**：① 「KaTeX 内层 `\middle` 跟随外层拉伸」；② 由退化样例（分子/单元格内只有 `\middle`、无相邻原子）推出的「上下文间距 0em」通用断言——该样例无法证明相邻原子的实际间隙。组 body 级 0.05em（MathML `lspace/rspace`）继续有效。

**作用域要求（实现）**：边界盒缓存必须限定在**单次顶层 `layoutFormula` 调用**内，不得跨 `measureText` 回调重入共享模块状态（同一 doc 不同字号会取错盒）；采集时遇到可复用边界即可停止下钻；保留深嵌套度量计数守护（不计墙钟）。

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

## 10. 实现记录（2026-12-15，coder-fx；候选见 STATUS 绑定，未推送、未自签）

### 10.1 交付坐标

| 项 | 值 |
| :--- | :--- |
| 纠偏提交 | `7d8dcc4`（§9 表按 §7 校正）、`1a56b8f`（§3 两处按 §7.3 校正，docs-only） |
| 实现提交 | `59a791b`（9 文件 +648/−24：产品 7 文件、测试 2 文件） |
| 修复提交 | `b155f29`（复用表限定单次 `layoutFormula`；2 文件 +43/−5）、`2195e85`（剪贴板悬空 `\middle` 包裹；2 文件 +133/−4）、`a71d875`（挂角标 `\middle` 的 0.05em 间距；2 文件 +49/−1） |
| 产品树 | `a71d875:packages` = `43037c8233fd7216e249496c80719e3d9df515f8`（docs 回写提交不改 `packages/`，验收绑此树） |
| 待推范围 | `2ad22218..HEAD` 共 9 笔（`7d8dcc4`、`1a56b8f`、`59a791b`、`b155f29`、`2195e85`、`58b3b10`、`a71d875`、`a4244ae`、本条 docs 订正），以 `git rev-list --count 2ad22218..HEAD` 实测为准；产品改动止于 `a71d875`，其后两条均 docs-only |

文件哈希（SHA-256 前 16 位，绑 `a71d875`）：`kernel/types.ts` `62DFAE3CD8C0ADC6` · `kernel/nodes.ts` `E8C5E2B064EA92B4` · `kernel/session.ts` `3AC4DB9D03673CE5` · `kernel/latex/parse.ts` `1B5BE9037285EB4D` · `kernel/latex/serialize.ts` `70FB26A75D6D55AE` · `layout/layout.ts` `9A8796C6185CAAFF` · `layout/spacing.ts` `FCD2118D2BD5262C` · `view/draw.ts` `88B025DB5DA56BC4` · `test/t5-b1-middle.test.ts` `BB96DE98CEBBC5F3` · `test/t5-b1-middle.dom.test.ts` `3613E68EC960A6F2`。

### 10.2 实现要点（与 §7/§7.3 冻结逐条对应）

1. **节点**：`FormulaMiddleNode { type:'middle'; id; delimiter }`（`types.ts`），并入 `FormulaNode` 联合；`nodes.ts` 工厂与穷举处补齐。
2. **解析**：`leftRightDepth` 在 `readDelimiterToken('\\left', true)` **之后** `+=1`，`\right` 读完实参 `-=1`（`try/finally`，异常不回滚泄漏）；`middle` 在深度 0 报 `unexpected-close`，位置取 `\middle` 的 `\` 起点，文案 `\middle without preceding \left`；深度计数穿透 `\frac`/矩阵/花括号组（§7.1 实测合法）。
3. **序列化**：`case 'middle': '\\middle' + node.delimiter`，保持导入拼写（`\vert` 不折叠为 `|`）；控制字后接字母的分隔空格沿用 `CONTROL_WORD_END` 规则。
4. **布局两遍**：`delimiters` 组若 `node.stretchy && rowContainsMiddle(body)`，取 `middleTarget = first.height + fontSize*0.2`，第二遍只给本组 body 传 `middleHeight`；`middleTarget` 直接用于 `height` 与左右字形，**不用**第二遍 `body.height` 重算。无中缀、非伸缩组走原单遍路径（既有零几何 diff）。
5. **透传边界**：`isMiddleBoundary`（`frac|matrix|multiline|substack|delimiters`）同时驱动 `rowContainsMiddle`/`nodeContainsMiddle` 的搜集与 `innerMiddleHeight` 的透传，两处口径不会漂移。按 §7.3 裁定 A，这些上下文内的 `\middle` 取自然字号、不跟随外层拉伸。
6. **中缀字形**：`glyph===''`（`\middle.`）→ 零宽、无 `text`、不拉伸、不加空隙；其余走 `measureDelimiterGlyph(glyph, fontSize, middleHeight, metrics)`，`box.text` 由 `draw.ts` 文本白名单（新增 `middle`）绘制。
7. **行内间距**：`layoutRow` 在 `middleHeight !== undefined`（= 本组第二遍）时对含可见 `\middle` 的相邻对给 `MIDDLE_GAP_EM = 0.05`，显式 `spacing` 原子在场时由既有守卫让位；不扩 `MathClass` 表（`spacing.ts` 的 `middle` 归 `ord`）。按 §7.3 撤回了「`\frac`/矩阵内上下文间距 0em」的通用说法（退化样例无法证明），该处不设间距断言。挂角标的 `\middle`（`\middle|^{2}`/`\middle|_2`）由 `scriptsBaseIsVisibleMiddle` 识别为可见中缀边缘（见第 12 条）。
8. **性能（在途预审缺陷，已修）**：第二遍原本逐层重入内层组两遍布局，最深层工作量 ≈2^深度。现在第二遍前用 `collectBoundaryBoxes(first)` 建立 `nodeId → 第一遍实测盒` 的复用表，`layoutNode` 对边界节点直接返回浅拷贝（`x/y` 归零交给新父行），`try/finally` 保存恢复上一层表；采集遇到边界节点即记录并停止下钻。边界子树按冻结口径一律不接 `middleHeight`，复用与重算几何逐位相同。
9. **作用域隔离（§7.3 要求，`b155f29`）**：`layoutFormula` 入口保存并清空复用表、出口 `finally` 恢复，保证 `metrics.measureText` 回调里重入布局（同一文档不同字号、或另一份文档）时内层从空表开始，不会按相同 `nodeId` 取到外层字号的盒。回归 `scopes the boundary reuse table to a single layoutFormula call`：第二遍度量 `\middle` 字形时以 16 号字重入，断言内层 `\frac` 盒与同字号独立布局逐值相同；去掉入口清空后该用例实测取到外层 32 号字盒（84.2 vs 42.6），确认断言有效。
10. **有界性证据（不计墙钟）**：计数 `measureText` 调用，深度 2/4/6/8/10/12 → **8/14/20/26/32/38**（每层 +3，线性）；修前同用例 d8/d4 = **16.7**（≈2⁴）。用例 `keeps the measurement count bounded on deep nesting (no 2^depth)`。
11. **剪贴板（在途预审缺陷，已修，`2195e85`）**：`copySelection` 原本把选区行片段当根序列化，选中 `\left(a\middle|b\right)` 里的 `a\middle|b` 复制得到裸命令，同一编辑器粘贴即被 `parseLatex` 顶层规则拒绝。现在仅当**片段内**存在没有自带伸缩定界符包裹的 `\middle` 时，用空定界符 `\left. … \right.` 包住整段（`\left.` 为与 `\middle.` 同表的空字形项）。归属口径与解析一致：词法上最近的 `\left` 即归属，`\frac`/矩阵/花括号组不切断归属，因此只在片段自带的伸缩定界符处停止下钻；完整定界符组与不含中缀的复制输出不变。裸命令诊断保持严格（`unexpected-close` @ `\middle` 起点），粘贴失败仍是原子操作。
12. **挂角标中缀的间距（qa 复验缺陷，已修，`a71d875`）**：`\middle|^{2}`/`\middle|_2` 的角标把中缀包进 `scripts` 节点，行缝判定拿到的邻居是 `scripts` 而非 middle，两侧 0.05em 整体丢失（qa 探针 32 px 下两侧 1.6 px → 0）。现在 `middleGapEm` 经过 `isVisibleMiddleEdge`：裸 middle 或「底行恰为单个可见 middle」的 `scripts` 均算中缀边缘；`\middle.` 的空底、显式 `spacing` 让位、以及只在组第二遍生效（`\frac`/矩阵等边界不加）三条既有口径全部不变。**四条**新回归均用「同式 `\middle.` 版本」比宽差：上标、下标各一条（差额 = 中缀字形宽 + 两侧各 0.05em）；显式 `\,` 一条（只保留对侧 0.05em）；`\frac` 内一条（差额 = 纯字形宽）；撤掉修复实测差额少 3.2 px / 1.6 px，与 qa 探针一致。

### 10.3 新增用例

- `test/t5-b1-middle.test.ts`（33 例）：往返 9 组（含 `\middle\vert` 控制字拼写、嵌套归属、花括号组、`\frac`/矩阵内合法、`\middle|^2`、`\noexpand\middle`）、拒绝 5 组（裸用 @1、`\right` 之后、未闭合、非法实参、坏 `\left` 不泄漏深度）、布局 12 组（拉伸字号、中线居中、存量括号组、`\middle.` 零宽、0.05em 两侧、挂角标中缀的上标/下标两侧 0.05em、显式 `spacing` 让位、`\frac` 内无 0.05em、`\frac`/矩阵内自然高度、花括号组与角标拉伸、嵌套归属 38.4/44.8、无中缀 90.6）、性能与作用域 2 组（深嵌套度量计数有界、复用表单次调用隔离）、剪贴板 4 组（悬空中缀包裹后同编辑器粘贴→保存→重开逐字一致、`\frac` 分子内悬空同样包裹、完整组与无中缀不包裹、裸命令诊断仍严格且粘贴失败原子）、定界符表 2 组。
- `test/t5-b1-middle.dom.test.ts`（6 例）：字形绘制、`\middle\Vert`、`\middle.` 无 `<text>`、高体同字号、控制字拼写、角标。
- 旧断言修改：无。

### 10.4 门禁实测（绑 `a71d875` 产品树 `43037c82…`）

`npm run typecheck` 0 · `npm run lint` 0 · `npm test` **61 文件 / 963 用例**（基线 59/924，+2 文件/+39 用例）· `npm run build:packages` Done · `npm run test:kernel-domfree` PASS（dot 入口 DOM-free）· `npm run test:browser:formula-editor` **39 passed** · `npm run test:browser:runtime` **13 passed** · `npm run test:browser:host-ckeditor5` **26 passed** · 旧入口七路径（`packages/ckeditor5`、`packages/ckeditor5-next`、`packages/editor`、`packages/renderer`、`packages/runtime`、`apps/ckeditor5-demo`、`apps/host-ckeditor5-demo`）× 基线 `d9ab7b2`/`216f98c`/`e09b195` = **21/21 零 numstat**。

### 10.5 已知差异与已裁事项

1. **已裁（§7.3 裁定 A）**：`\frac`/矩阵类与嵌套定界符内的 `\middle` 不跟随外层拉伸，取自然字号与现行间距规则。**登记差异**：KaTeX 内层竖线为固定 size 1（按项目度量口径 ≈`1.2em`），本项目取自然字号 `1em`；不追求逐像素对齐，交 QA 作为已知差异、不按缺陷处理。作废：coder 曾据 `pstrut 3.2em` 推断「KaTeX 内层跟随外层」（`pstrut` 是基线支柱）；由退化样例推出的「上下文间距 0em」通用断言同样撤回。
2. **`\middle.`** 按 §7.2 裁定为空定界符（零宽、无 `<text>`、无 0.05em），与 KaTeX HTML 支路 `makeNullDelimiter` 一致；MathML 支路的可见点不作为视觉口径。
3. **0.05em** 取值来自 KaTeX `mo` 的 `lspace/rspace` 属性（§7.1 MathML 实测），仅用于组 body 级相邻原子；qa 探针在 32 px 下量得裸中缀两侧各 **1.6 px**（=0.05em），修复后挂角标形态与之一致。
4. `\middle` 挂在角标（`\middle|^2`/`\middle|_2`）按 `canAttachScript` 默认放行，两侧 0.05em 已由 `a71d875` 补齐并各有上标、下标一条回归。角标与显式 `spacing` 同时在两侧的叠加形态已由 qa 独立探针覆盖（模型与真实浏览器实测 0 叠加，显式间距全额保留），本条原「未覆盖」状态收口。
5. 环境体（`\begin{align}` 等）内的 `\middle` 合法性未单独 oracle；深度计数天然穿透，布局口径同 `\frac`/矩阵边界。
6. **`\middle` 在脚本/`\color`/`\sum` 角标内**沿用 `middleHeight` 透传（非边界节点），按本层目标高度拉伸；挂角标时的行缝间距已测，但未单独 oracle 对齐 KaTeX 的 size 阶梯。
7. **剪贴板包裹的语义代价（登记，非缺陷）**：悬空 `\middle` 片段被 `\left. … \right.` 包裹后，粘贴回来会多出一层空定界符组——中缀归属与拉伸由该内层组承担，外层组的拉伸目标不再包含它，几何可能略窄于复制前。替代做法（保留选区层面的隐式上下文）会让剪贴板文本脱离编辑器后不可解析，故取显式包裹；跨编辑器粘贴优先。

### 10.6 独立 QA 签核（`a4244ae`）

qa-fx 报告：`.qa-dflash/acceptance-a4244ae/QA-VERDICT.md`，证据校验 `SHA256SUMS.txt` 34 项 `sha256sum -c` 通过。

| 项 | 实测 |
| :--- | :--- |
| 候选 | `a4244ae05446efbf36083b88ca5f51f5fbc9a7a7`，树 `8493d0338006f62a675b87009d00bbd32a0d3f38`，产品树 `43037c8233fd7216e249496c80719e3d9df515f8`（= `a71d875:packages`） |
| 六门 | typecheck 0 · lint 0 · vitest **61 文件 / 963 用例** · build Done · domfree PASS · 浏览器 **39 / 13 / 26** |
| 旧入口 | 七路径 × 3 基线 = **21/21 零 numstat** |
| 独立模型探针 | **29/29**（不可变副本 `git archive a4244ae`） |
| 独立真实浏览器探针 | **1/1**：direct / sup / sub 父行两侧均 **1.6 px / 1.6 px**；`\middle.` 0/0；两侧显式 `\,` 不叠加 |
| KaTeX oracle | v0.19.1 MathML：direct/sup/sub 均 `lspace=rspace=0.05em` |
| 上轮阻断 | `B1-GAP-01`（挂角标中缀两侧 0）由 `a71d875` 修复，已闭环 |
| 结论 | **PASS**，0 阻断；附 1 项文档计数订正建议 |

本轮 docs 订正只回写上述两处计数/状态（第 12 条的「四条」、§10.5 第 4 条的覆盖状态）并补本节，`packages/` 逐字节不变，故六门与探针结论对产品树继续有效。推送仍待 professor-fx 明确 GO。
