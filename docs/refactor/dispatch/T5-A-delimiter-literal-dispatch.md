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

## 7. P4 冻结记录与实现期注意点（2026-12-14，professor-fx）

**结论：`T5-A` 细化派单（`fa82550`）正式冻结**；机制 1–6 全部同意；硬前置不变（T6 推送前不动产品代码）。

实现期注意点（必须落实并补测）：
1. **`layout.ts:442-459`（`delimiters` 分支）**：`openEntry.glyph === ''` 或 `closeEntry.glyph === ''` 时，除跳过 `measureDelimiterGlyph` 外，**不向 `box.marks` push 该侧 mark**，确保 DOM 无空 `<text>`；补测 `\left. x \right.` 双空几何不 NaN/不塌陷。
2. **`layout.ts:462-478`（`delimiterSize` 分支）**：`\big.` 时 `delimiter.glyph === ''` **不设 `box.text = ''`（留 `undefined`）**，保留尺寸盒高度且 DOM 无空 `<text>`。
3. **`isFormulaCharacter`（`nodes.ts:140`）** 补 `/` `.` 会同步开放交互键入（`commands.ts:63`），顺带覆盖 `3.14`/`a/b` 的键入与 `ord` 间距用例。
4. `canAttachScript`：实现前补跑 `a/^2`、`a.^2` oracle 并回写；不得破坏既有 `missing-base` 回归。

### 7.1 实现期 oracle 补充（2026-12-14 17:00，coder-fx）

| 表达式 | KaTeX 结果 | 本引擎计划 |
| :--- | :--- | :--- |
| `a/^2` | `^2` 挂在 `/`（`msup` 底数为 `/`） | 给键入的 `/` 打 `literal` 标记（复用 `createTypedSymbol` 的 `\|` 口径），使 `canAttachScript` 为真，**仅新增字符**，不影响既有 |
| `a.^2` | `^2` 挂在 `.` | 同上 |
| `a<^2` | `^2` 挂在 `<` | **保持既有** `missing-base`（裸关系符不可挂角标），作为已登记口径差异，不在本包改动 |
| `\big. x^2` | `\big.` 独立空盒，`^2` 挂 `x` | 与机制 2 一致 |

结论：`/` `.` 用带 `literal` 的键入符号（既满足键入，也与 KaTeX 角标一致）；`<`/`>`/`+`/`=` 等既有裸字符的 `missing-base` 行为保持不变并登记差异。

## 8. 实现记录（2026-12-14 17:25，coder-fx，绑 `6b9863e`）

- 实现提交 `6b9863e`（父 `7062b86`，7 文件 +311/−15）：`kernel/delimiters.ts`（类型 + 4 条 `LITERAL_DELIMITERS`）、`kernel/nodes.ts`（`createTypedSymbol` 支持 `/` `.`、`isFormulaCharacter` 扩集）、`kernel/latex/parse.ts`（解析字面与 `readDelimiterToken` 集）、`layout/layout.ts`（空字形不产 mark/`box.text`，`\big.` 保尺寸盒高）、`test/delimiters-p11.test.ts`（`\left.` 从拒绝用例改为合法断言）、新增 `test/t5-a-delimiter-literal.test.ts`（13）与 `.dom.test.ts`（5）。
- 落实冻结注意点：① `glyph === ''` 不 push 对应 mark；② `delimiterSize` 空字形不设 `box.text`；③ `isFormulaCharacter` 开放 `/` `.`（`3.14`/`a/b` 键入）；④ `a/^2`/`a.^2` 可挂角标、`a<^2` 保持 `missing-base`（登记差异）。
- 自测门禁全绿：vitest **59 文件 924 用例**（基线 57/906）、根/包 `tsc` 0、`eslint .` 0、`build:packages` + `test:kernel-domfree` PASS、内核浏览器 **39**、旧入口 **13**、宿主 E2E **26**、旧入口七路径 × `d9ab7b2`/`216f98c`/`e09b195` 零 diff。
- 文件 SHA-256 前 16 位：`delimiters.ts` `89451D08E968EB43` · `nodes.ts` `9F3DEE3975C8B182` · `parse.ts` `DF84E19E266356F6` · `layout.ts` `538DD3CE2C31986B` · `t5-a-delimiter-literal.test.ts` `68F8D3507E372573` · `.dom.test.ts` `D3AA43BADD1B6B8B` · `delimiters-p11.test.ts` `2C0215C33764FE41`。产品树 `6b9863e:packages` = `c70b3dc9d152107ca397c771b8de718311c0a679`。
- **待 qa 独立验收；未推送；不自签。**

### 8.1 QA 首轮 D1 修复（2026-12-14，qa 失败(1) → `e359e53`）

- qa 首轮唯一阻断 **D1**：`\big.`/`\Big.`/`\bigg.`/`\Bigg.` 仍产出 1 个空 `<text>`（`draw.ts:85` 按 kind 无条件建 `<text>`）。
- 修复 `e359e53`：`draw.ts` 文字原子分支加 `box.text !== undefined` 守卫；新增 DOM 断言遍历 4 条尺寸命令，断言 `<text>` 序列严格为 `['x']`（无空节点）。仅改 `draw.ts` + 测试。
- 复跑门禁：vitest **59 文件 924 用例**、根/包 tsc 0、eslint 0、build+domfree PASS、浏览器 **39/13/26**、七路径×3 零 diff。
- 新哈希：`view/draw.ts` `6A83956448B4495C` · `t5-a-delimiter-literal.dom.test.ts` `90FB388E8758CAB8`；产品树 `e359e53:packages` = `51b6a220cb0734390d4125d221ad77a31548c154`。
- 登记差异（professor 已指示）：`\big.` 等空字形保留**尺寸盒高度**（1.2/1.8/2.4/3.0em），KaTeX HTML 实测为 0em——本引擎按冻结注意点②保盒，登记为有意差异。
