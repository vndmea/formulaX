# T5-C1 细化派单：宏体内零参内建宏不展开（F1）

- 建单：2026-12-14，coder-fx（待 professor-fx 冻结；**先 spike 后实现，可单独 NO-GO**）
- 依据：总拆解 `docs/refactor/dispatch/T5-known-limits-dispatch.md` §3bis 第 6 条 + §3.1 oracle（`\def\x{\R}\x` KaTeX 展开为 `\mathbb{R}`）。
- **硬前置**：`T6` 三签推送、`T5-A`/`T5-B1`/`T5-B2` 合并推送前不动本包产品代码。

## 1. 现状与目标

- 现状：`expandZeroArg`（`gullet.ts:849-854`）逐 token 调 `emitExpandedToken`；后者只递归 **0 参用户宏**（`!nested.builtin`），预定义宏 token 原样 `emit` → `\def\x{\R}\x` 得 `\R` 文本 → `unsupported-command`。
- 目标：用户宏体内（含嵌套）的 **0 参内建宏**在调用期按调用点重定位展开：`\def\x{\R}\x` → `\mathbb{R}`；`\def\x{\larr}\x` → 箭头。
- 不扩张：带参内建宏（`\bra`/`\ket`/`\Braket` 等）在用户宏体内仍不展开（登记为后续限制）。

## 2. Spike（先做，结论回写本文件；可 NO-GO）

### 2.1 预跑 Oracle（2026-12-14 17:15，KaTeX v0.19.1 dist，`output:'mathml'`）

| 表达式 | KaTeX 结果 |
| :--- | :--- |
| `\def\x{\R}\x` | `𝕽`（`mi mathvariant="double-struck"`） |
| `\def\x{\larr}\x` | `←` |
| `\def\x{\R\R}\x` | `𝕽𝕽` |
| `\def\x{\y}\def\y{\R}\x` | `𝕽`（调用期按定义顺序展开） |
| `\edef\x{\R}\x` | `𝕽`（定义期展开） |
| `\def\x{\noexpand\R}\x` | **空 mrow**（`\noexpand` 抑制后零宽消费） |
| `\def\a{\b}\def\b{\R}\a` | `𝕽`（嵌套用户宏链） |
| `\def\x{\x}\x` | ERR `Too many expansions: infinite loop or need to increase maxExpand setting` |
| `\def\x{\bra{a}}\x` | 正常展开（带参内建宏 KaTeX 也展开；**本包不扩**，登记） |

结论：零参内建宏在用户宏体内按**调用期**展开可行，无需架构改动；`\noexpand` 抑制语义与 P15 顶层口径一致（消费后零宽）。带参内建宏登记为后续限制（L7 候选）。

### 2.2 待验证项与 NO-GO 判据

1. **语义**：`\def\x{\R}\x`、`\def\x{\larr}\x`、`\def\x{\R\R}\x`、`\def\x{\y}\def\y{\R}\x`（定义顺序）、`\edef\x{\R}\x`（定义期是否展开）、`\def\x{\noexpand\R}\x`（抑制是否保留）——KaTeX dist 逐条取真值。
2. **重定位**：内建宏体 token 的 `pos` 相对字面量，须按**调用点**重定位并钳制（`Math.min(guardPos + b.pos, ctx.end)`）；核对 `posMap` 长度 ≤ 源长、诊断位置不越界。
3. **守卫**：`\def\x{\x}\x` 仍 `macro-expansion-limit`（不得死循环）；内建宏链（若存在）计数入 `ctx.expansions`。
4. **NO-GO 判据**：若 `\edef` 定义期语义或 `\noexpand` 交互无法与 KaTeX 对齐且需改主循环架构，则退回「登记为长期限制（L7）」，不实现。

## 3. 机制草案（spike 通过后）

1. `emitExpandedToken`（`gullet.ts:1002-1011`）扩为：
   - `nested && !nested.builtin && nested.numArgs === 0` → 现状路径；
   - `nested && nested.builtin && nested.numArgs === 0` → 新 `expandBuiltinZeroArgAt(t, nested, guardPos, ctx)`：`guardExpansion(guardPos)`，逐 body token `emitExpandedToken(bt, …, ctx)` 并 `emit(min(guardPos + bt.pos, ctx.end))`；递归覆盖内建链。
2. 其余 token 分支保持 `emit(t.raw, t.pos, ctx)`。
3. 不重写主循环、不改 `Namespace`、不改 `MacroDef` 结构；`builtin` 带参分支不动。
4. 若 spike 发现 `\edef` 需区分定义期：定义期沿用「不展开内建」现状，调用期展开（以 oracle 真值为准）。

## 4. 用例（新增 `test/t5-c1-f1.test.ts`）

- 正例：`\def\x{\R}\x` → `\mathbb{R}`；`\def\x{\larr}\x`；`\def\x{\R\R}\x`；`\def\x{\y}\def\y{\R}\x`；嵌套用户宏 `\def\a{\b}\def\b{\R}\a`。
- 位置：`posMap` 全部 ≤ 源长；错误诊断位置在调用点附近（逐条登记）。
- 守卫：`\def\x{\x}\x` → `macro-expansion-limit`；`\def\x{\R}\def\x{\x}\x` 不挂死。
- 负例/限制：`\def\x{\bra{a}}\x` 仍不展开（带参内建，登记）；`\def\x{\noexpand\R}\x` 按 spike 真值断言。
- 回归：全量宏用例（P14/P15/T5-A/B）零回归；`\noexpand` 守护 88 条不变。

## 5. 允许 / 禁止路径

- 允许：`src/kernel/latex/gullet.ts`（仅 `emitExpandedToken` + 新助手）、`test/` 新增与本包用例、`docs/refactor/` 本文档/总派单/`EDITOR-008.md`/`STATUS.md`。
- 禁止：解析/布局/序列化层、其它包与 `apps/`、`AGENTS.md`、任何未三签推送；不得改既有用户宏与 5 个 bra/ket 宏语义。

## 6. 验收门

六门全绿 + 本包用例 + KaTeX oracle 对照 + `posMap` 越界探针；交付同 SHA + 文件哈希 + 复现命令 + 已测/未测；STATUS 记「待QA」。

## 7. 限制（若实现）

- 带参内建宏在用户宏体内仍不展开（新增 L7 候选，EDITOR-008 登记）。
- `\edef`/`\xdef` 定义期的内建宏展开按 spike 真值决定；若与现状冲突则维持现状并登记。
