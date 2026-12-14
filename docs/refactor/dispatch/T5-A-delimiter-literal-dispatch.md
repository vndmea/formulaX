# T5-A 细化派单：界符与字面量（A1+A2+A3/A4 登记）

- 建单：2026-12-14，coder-fx（待 professor-fx 冻结后实现）
- 依据：总拆解 `docs/refactor/dispatch/T5-known-limits-dispatch.md`（`dae3027`/`a31baa7`）+ professor P4 有条件冻结（总派单 §3bis）。
- **硬前置**：T6（`f497c27`）通过 QA 且三签推送前，不动本包产品代码。

## 1. 范围

| 项 | 内容 | 目标行为（KaTeX oracle 已验证） |
| :--- | :--- | :--- |
| A1 | `.` 作定界符实参：`\left.`/`\right.`/`\big.`/`\Big.` 等 | 接受；该侧**无字形**、零宽，但保盒与伸缩/尺寸语义 |
| A2 | 独立字面 `/` `.` | `ord`，可解析/序列化/布局；`<`/`>`（rel）与 `\|`（ord 命令）**已支持**，仅补回归 |
| A2b | `<` `>` `/` 作 `\left`/`\right`/`\big*` 实参 | `<`→`⟨`（U+27E8）、`>`→`⟩`（U+27E9）渲染，`/`→`/`；序列化**保留** `<`/`>`/`/` 原拼写 |
| A3/A4 | 登记（无代码） | `\lBrace`/`\rBrace`/`\llbracket`/`\rrbracket` 维持单码点（= MathML 分支）；8 条非 sizeable 维持拒绝（KaTeX 同拒，`invalid-character` 不变） |

## 2. 机制草案

1. **类型扩宽** `delimiters.ts`：`FormulaDelimiter` 增 `'<' | '>' | '/' | '.'`；`LITERAL_DELIMITERS` 增 4 条：
   - `{ command: '<', glyph: '⟨', mathClass: 'open', sizeable: true }`
   - `{ command: '>', glyph: '⟩', mathClass: 'close', sizeable: true }`
   - `{ command: '/', glyph: '/', mathClass: 'ord', sizeable: true }`
   - `{ command: '.', glyph: '', mathClass: 'ord', sizeable: true }`（空字形 = null delimiter）
2. **实参读取** `parse.ts:readDelimiterToken`：字面集合由 `()[]|` 扩为 `()[]|<>/.`；`requireSizeable` 对 4 条均通过。
3. **独立字面**：字面解析集合补 `/` `.`（`ord`）；`<`/`>` 保持 `rel`；`\|` 保持命令 `ord`。
4. **布局**：定界符/尺寸定界符节点在 `glyph === ''` 时**不产生字形盒**（或产零宽盒），跳过 `measureText('')` 相关路径，避免空文本度量；不改变非空字形几何。
5. **序列化**：沿用节点 `delimiter` 拼写（`<`/`>`/`/`/`.` 原样），不从 glyph 反推。
6. **诊断**：`\left\llbracket` 等继续 `invalid-character`（P11 144 例拒绝口径不变）。

## 3. 用例（新增）

- 解析/序列化往返：`\left. x \right|`、`\left( x \right.`、`\left< x \right>`、`\left/ y \right/`、`\big. x`、`\Big< x \Big>`。
- DOM：`\left.` 侧无 `text` 节点、另一侧有字形；`\left<` 出现 `⟨`、`\right>` 出现 `⟩`；`\big.` 无字形；尺寸档高度符合既有 `\big*` 口径。
- 字面：`a/b`、`a.b` 解析为 ord 且可序列化；`a<b`、`a\|b` 回归；`a/b^2`、`a.b^2` 的 `^2` 挂到右邻原子（与 KaTeX 一致）。
- 拒绝回归：`\left\llbracket`、`\left\lBrace`、`\left\ulcorner` 仍 `invalid-character`；P11 既有 144 例拒绝用例全过。
- `canAttachScript`：补 `a/^2`、`a.^2` oracle 对照（实现时先跑，结果记入本派单回写）。

## 4. 允许 / 禁止路径

- 允许：`src/kernel/delimiters.ts`、`src/kernel/latex/parse.ts`（仅定界符实参与字面集合）、`src/kernel/latex/serialize.ts`（如需）、`src/kernel/types.ts`/`nodes.ts`（如需扩联合类型）、`src/layout/` 定界符相关、`test/delimiters-p11*.ts`、`test/symbols*.ts`、新增 `test/t5-a-*.test.ts`；`docs/refactor/` 本文件、总派单、`EDITOR-008.md` 限制行、`STATUS.md`。
- 禁止：`gullet.ts`（`\middle` 归 B1）、其它包与 `apps/`、`AGENTS.md`、任何未三签推送。

## 5. 验收门

六门全绿（vitest、根/包 tsc、eslint、build、domfree、浏览器 39/13/26、七路径零 diff）+ 本包用例 + oracle 对照；交付同 SHA + 文件哈希 + 复现命令 + 已测/未测；STATUS 记「待QA」。

## 6. 限制（登记）

- 不做复合字形（A3 方案①）；不改非 sizeable 表（A4）；`\middle`/`\Braket`/`\Set`/F1 归后续包。
- 空定界符不参与脚本挂载/配对语义（仅左右侧占位）。
