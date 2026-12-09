# FormulaX 阶段四交接（宿主接入与发布准备）

状态：进行中。规格 [EDITOR-007](specs/EDITOR-007.md) 草案已入库。宿主选型：CKEditor 5 作为可逆本地验证宿主（用户正式宿主决定仍开放）；阶段三收口见 [HANDOVER-PHASE-3](HANDOVER-PHASE-3.md) 检查点 8。

## 子任务表

| 编号 | 任务 | 交付物 | 负责人 | 状态 |
| --- | --- | --- | --- | --- |
| 4-0 | 规格与交接 | EDITOR-007 草案、HANDOVER-PHASE-4、specs 索引更新 | glm | 完成（本提交） |
| 4-I1 | 适配器实现 | `packages/ckeditor5-next`（modal/plugin/types + jsdom 用例） | 子代理 → glm 集成 | 进行中 |
| 4-I2 | 验证演示与端到端 | `apps/host-ckeditor5-demo` + 产品 Playwright 套件 | 子代理 → glm 集成 | 进行中 |
| 4-I3 | 发布入口探针 | 干净安装链 + 三子路径消费探针脚本 | ds-pro（清单已交） | 待候选前落地 |
| 4-Q1 | 独立验收 | 29 场景映射（S4-* → AC 编号）+ Chromium/IME 批次；执行口径 `.qa-dflash/STAGE4-QA-EXECUTION.md`（J→C→N→P→S） | ds-flash（场景清单与执行清单已备） | 待候选 |
| 4-R1 | 技术放行 | 同 SHA 书面放行（适配器契约 + 包契约） | ds-pro | 待候选 |
| 5-P1 | 阶段五并行：符号补全 | symbols.ts 增补（希腊变体/集合/逻辑/关系/箭头/misc）+ 单测 | 子代理 → glm 集成，ds-pro 复核类映射 | 进行中 |
| 5-P2 | 阶段五并行：\operatorname | parse/serialize 扩展 + 往返用例 | 子代理 → glm 集成 | 进行中 |

## 并行纪律

- 文件不重叠：4-I1 只碰 `packages/ckeditor5-next/**`；4-I2 只碰 `apps/host-ckeditor5-demo/**`（自带 vite 端口与 Playwright 配置，不与编辑器浏览器套件共环境）；5-P1 只碰 `packages/formula-editor/src/kernel/symbols.ts` 与符号用例文件；5-P2 只碰 `packages/formula-editor/src/kernel/latex/parse.ts`/`serialize.ts` 与其用例。共用文件（README/HANDOVER/tsconfig 根）归 glm。
- 旧入口零改动：`packages/ckeditor5`、`packages/editor`、`packages/renderer`、`packages/runtime`、`apps/ckeditor5-demo` 及其用例不动；13 条既有 ckeditor5 用例保持绿为回归门。
- 重量测试抢环境：编辑器 Playwright（4275）与演示页 Playwright（独立端口）分开跑；QA 夹具在 `.qa-dflash` 自有环境。

## 检查点

- 2026-12-09（检查点 1）：4-0 完成——EDITOR-007 草案入库（弹窗形态钉死为原生 `<dialog>` + showModal、快照语义裁定 F03、`fx:host:*` 性能标记口径、失败反馈归宿主弹窗层、AC01–AC30 映射 QA 29 场景 + 发布探针）；HANDOVER-PHASE-4 建立；宿主问题已发用户（CKEditor 5 推荐，答案不阻塞本地验证）。已派 3 个并行子代理：4-I1（适配器）、5-P1（符号补全）、5-P2（\operatorname）；4-I2（演示+E2E）为接力式——待 4-I1 交付集成后在真适配器上开发与跑端到端，避免对未完成实现做假验证。脚手架提交：`packages/ckeditor5-next` 建包 + 根 vitest jsdom 注册（1f0a653）；内核 dist 采用 ds-flash 10:36 重建的含守卫产物并冻结给 4-I1 消费（发布入口定向验收 8a95e7c 通过零缺陷，`.qa-dflash/install-8a95e7c/`）。ds-pro 已交包契约清单与阶段五净额清单（href/信任类留阶段五评审）；ds-flash 29 场景清单 + 执行口径 `.qa-dflash/STAGE4-QA-EXECUTION.md` 已落（J→C→N→P→S 分层、AC21–AC24 只记录不判过、结论拟写 `docs/refactor/reviews/EDITOR-PHASE-4.md`）。阶段三遗留：守卫修复已定向 QA 28/28（8a95e7c）。远端仍 `309d708`（验证态不动）。下一项与负责人：子代理交付后 glm 集成与全量回归 → 候选 SHA → ds-flash/ds-pro 同 SHA 双签 → 推送。
- 2026-12-09（检查点 2）：按 gpt 转达口径调整——4-I2 提前与 4-I1 并行开工（**只写不跑**：写演示页/Playwright 配置/AC01–AC29 黑盒规格，正式运行等 4-I1 真实现集成后核对执行，不用替身验证）；为此向 4-I1 fork 钉死适配器公开导出面（`FormulaNext`/`FormulaNextCommand`/`DEFAULT_MODEL_NAME`/`DEFAULT_BUTTON_NAME`/`resolveOptions`/`openFormulaHostModal` + `FormulaHostModalInput`/`FormulaNextCKEditor5Options`/`FormulaNextPayload`，命名对齐旧包惯例，勿增减）。CI 接线并入根配置（06783fc）：Chromium 作业（playwright-runtime job）新增 host-ckeditor5 套件步骤（同安装条件/trace/reporter）+ 逐套件失败 artifact 上传；根脚本 `test:browser:host-ckeditor5`、`dev:host-ckeditor5`；命令对 4-I2 落盘配置核对后再进候选，云端同 SHA 步骤由 ds-flash 核验。29 场景计数已在 1ce0062 更正（A5+B4+C4+D7+E4+F5=29，AC30 单列）。纪律补记：S5-A/S5-B 产物按阶段五独立验收口径交接，不写成阶段四已验收。AGENTS.md 未动，未推送。
