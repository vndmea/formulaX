# T6 派单：P14/P15 非阻断打磨小提交

- 建单：2026-12-14，coder-fx
- 依据：用户 2026-12-14 15:55 批准（professor-fx 转达，`STATUS.md` §1 T6）；P14 QA（`.qa-dflash/acceptance-c87d942/QA-VERDICT.md` §6/§7）与 P15 QA（`.qa-dflash/acceptance-826a85a/QA-VERDICT.md` §8）非阻断建议。
- 纪律：独立小提交成链；不混入 T5；不自签；自测全绿交 `qa-fx` 独立验收，三签后推送。

## 1. 范围（逐条台账）

| # | 来源 | 内容 | 落点 | 验收 |
| :--- | :--- | :--- | :--- | :--- |
| 1 | P14 QA N1 | `symbols.test.ts` 的多码点断言收紧：单码点或 P14 允许多码点集合（冒号关系族 + `\TeX`/`\LaTeX`/`\KaTeX`），避免未来多字符字形静默通过 | `test/symbols.test.ts` | 新增允许表断言；既有 136 条符号仍全过 |
| 2 | P14 QA N2 | `\minuso` 注释溯源行号 `macros.ts:831` → `828` | `src/kernel/symbols.ts`（仅注释） | 无功能变化 |
| 3 | P14 代码审查 N5 | `layout/operators.ts` `sub-sup` 分支补绘 `spec.mark`（`\var*lim\nolimits` 的线/箭头不再丢失），并补用例 | `src/layout/operators.ts`、`test/p14-html-dotsb.dom.test.ts` | 新增 `\varinjlim\nolimits`（箭头）/`\varlimsup\nolimits`（线）用例；无 mark 时不改变既有几何 |
| 4 | P15 QA N1 | 组类型栈防御性校验：`}` 遇栈顶 `env`、`\end` 遇栈顶 `brace` 时报 `unexpected-close`（栈空仍交解析层，保持既有诊断） | `src/kernel/latex/gullet.ts` | 全量用例无回归；若诊断位置变化且无对应回归用例则回退并登记现状 |
| 5 | P15 QA N2 | 判据守护测试：遍历 `ACCENTS`/`OVERUNDER_COMMANDS`/`FONT_COMMANDS`/`TEXT_COMMANDS`/`SPACING_COMMANDS`/`BIG_OPERATORS`/`FUNCTION_ATOMS` 与显式函数名单，断言 `\noexpand\<cmd>` 均零宽消费 | `test/p15-tex-primitives.test.ts` | 新增守护用例；漏登记即失败 |
| 6 | P15 QA N3 | L6 列全尺寸定界符（实存 **16** 条，行为不变）：裸 `\big`/`\Big`/`\bigg`/`\Bigg`、左 `\bigl`/`\Bigl`/`\biggl`/`\Biggl`、右 `\bigr`/`\Bigr`/`\biggr`/`\Biggr`、中缀 `\bigm`/`\Bigm`/`\biggm`/`\Biggm`（`delimiters.ts:132-145` 全表） | `src/kernel/latex/gullet.ts` 注释、派单 §5 L6 | 文档口径一致 |
| 7 | professor | `gullet.ts` 内建宏 `pos` 钳制：`tok.pos + b.pos` 不越 `ctx.end`（两处） | `src/kernel/latex/gullet.ts` | 既有 `posMap` 断言不变；新增越界用例（如长内建宏体紧跟 EOF） |
| 8 | professor | 测试标题反斜杠转义：`describe('…`}`/`\end`…')` 中 `\end`/`\begingroup` 改为 `\\end`/`\\begingroup` | `test/p15-tex-primitives.test.ts` | 标题文案正确 |
| 9 | professor | 台账翻「已验收（5-Q15 二轮 PASS，绑 `826a85a`）」 | `specs/EDITOR-008.md` 5-P15 行、本派单所在 P15 派单 §3 | 状态列一致 |

## 2. 允许 / 禁止路径

**允许**（均限 `packages/formula-editor/` 与 `docs/refactor/`）：
- `src/kernel/latex/gullet.ts`、`src/kernel/symbols.ts`（仅注释）、`src/layout/operators.ts`
- `test/symbols.test.ts`、`test/p15-tex-primitives.test.ts`、`test/p14-html-dotsb.dom.test.ts`
- `docs/refactor/specs/EDITOR-008.md`、`docs/refactor/dispatch/P15-tex-primitives-dispatch.md`、本文件、`docs/refactor/STATUS.md`（共享区）

**禁止**：其它包与 `apps/`；`AGENTS.md`；T5 产品代码；任何推送或新分支（推送须三签后）。

## 3. 验收门（与既有六门一致）

1. 全量 `vitest`（应 ≥ 基线 57 文件/813 用例，只增不减）。
2. 根/包 `tsc --noEmit` 0；`eslint .` 0。
3. `build:packages` 0；`test:kernel-domfree` PASS。
4. 内核浏览器 39、旧入口 13、宿主 E2E 26。
5. 旧入口七路径对 `d9ab7b2`/`216f98c`/`e09b195` 零 diff。
6. 交付：同一 SHA + 文件哈希 + 复现命令 + 已测/未测；STATUS 记「待QA」。

## 4. 限制与取舍

- N5 只在 `spec.mark` 存在时改变几何；无 mark 的 `sub-sup` 路径逐字节保持。
- N1 防御性校验只在栈非空且栈顶类型明确冲突时触发；栈空/未知仍交解析层，避免改变既有错误位置。
- 本包不改展开架构、不改序列化、不新增命令。

## 5. 顺序

1. P14 N2（注释）→ 2. P14 N1（测试）→ 3. P15 N3/L6（注释）→ 4. N1 防御性校验 → 5. `pos` 钳制 → 6. N2 守护测试 → 7. N5 布局补绘+用例 → 8. 测试标题转义 → 9. 台账翻状态 → 10. 六门 → 交 qa。

## 6. QA 验收后订正（2026-12-14 17:10，推送前收口，均为文档口径）

1. **`it.each` 实测条数**：交付说明与初版台账写 **72**，qa 独立实测 **88**；本派单与 STATUS 以 **88** 为准（72 为误记，产品与用例未变）。
2. **L6 尺寸定界符枚举**：补齐裸 `\big` 族与中缀 `\bigm` 族，共 **16** 条（`delimiters.ts:132-145` 全表）；`gullet.ts` 实现注释按 l/r 8 条列举，行为覆盖全表，不改产品（避免破坏 qa 绑定产品树 `f497c27`）。
3. 以上不影响 qa 已验证的 `f497c27` 产品树与六门结论；T6 推送前仅落文档。
