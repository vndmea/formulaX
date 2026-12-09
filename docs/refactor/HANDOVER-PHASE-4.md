# FormulaX 阶段四交接（宿主接入与发布准备）

状态：进行中。规格 [EDITOR-007](specs/EDITOR-007.md) 草案已入库。宿主选型：CKEditor 5 作为可逆本地验证宿主（用户正式宿主决定仍开放）；阶段三收口见 [HANDOVER-PHASE-3](HANDOVER-PHASE-3.md) 检查点 8。

**角色切换（用户指定，2026-12-09 经 gpt 转达）**：glm 转任技术负责人（路线图/架构/公开接口/规格与拆分/跨模块风险决策/候选技术放行/双签后按既定授权推送）；**pro0813 接手主力实现与集成**（含本阶段在途改动的集成、全量验证、候选提交）；flash1017 独立 QA 不变。glm 亲自实现的改动须另有独立技术复核（见检查点 3 清单）。

## 子任务表

| 编号 | 任务 | 交付物 | 负责人 | 状态 |
| --- | --- | --- | --- | --- |
| 4-0 | 规格与交接 | EDITOR-007 草案、HANDOVER-PHASE-4、specs 索引更新 | glm（技术负责人） | 完成（31cf200/1ce0062/757a16b） |
| 4-I1 | 适配器实现 | `packages/ckeditor5-next`（modal/plugin/types + jsdom 用例） | 子代理交付 → **pro0813 集成** | 进行中（fork 收尾中，3 条契约钉死消息处理中） |
| 4-I2 | 验证演示与端到端 | `apps/host-ckeditor5-demo` + 产品 Playwright 套件 | 子代理交付 → **pro0813 集成**（运行全套并修规格问题） | 已交付（只写未跑，13 文件/26 用例，AC01–AC29 全映射） |
| 4-I3 | 发布入口探针 | 干净安装链 + 三子路径消费探针 + 内核无 DOM lib 检查 | glm 已落地（36441d9，探针实测 PASS 但判别组有效性收 gpt 黄牌）；**整改与候选重跑归 pro0813，flash1017 候选 SHA 独立复测** | 整改待落地（检查点 4） |
| 4-Q1 | 独立验收 | 29 场景映射（S4-* → AC 编号）+ Chromium/IME 批次；执行口径 `.qa-dflash/STAGE4-QA-EXECUTION.md`（J→C→N→P→S） | ds-flash（场景清单与执行清单已备） | 待候选 |
| 4-R1 | 技术放行 | 同 SHA 书面放行（适配器契约 + 包契约 + glm 亲自改动的独立复核安排） | **glm 技术放行**（独立于实现方） | 待候选 |
| 5-P1 | 阶段五并行：符号补全 | symbols.ts 增补（41 命令，57→98）+ 单测 | 子代理交付 → **pro0813 集成**；阶段五独立验收口径不变 | 已交付（全包 153/153，待集成复核） |
| 5-P2 | 阶段五并行：\operatorname | parse/serialize 扩展 + 往返用例 | 子代理交付 → **pro0813 集成**；阶段五独立验收口径不变 | 已交付（10 用例，待集成复核） |

## 并行纪律

- 文件不重叠：4-I1 只碰 `packages/ckeditor5-next/**`；4-I2 只碰 `apps/host-ckeditor5-demo/**`（自带 vite 端口与 Playwright 配置，不与编辑器浏览器套件共环境）；5-P1 只碰 `packages/formula-editor/src/kernel/symbols.ts` 与符号用例文件；5-P2 只碰 `packages/formula-editor/src/kernel/latex/parse.ts`/`serialize.ts` 与其用例。共用文件（README/HANDOVER/tsconfig 根）归 glm。
- 旧入口零改动：`packages/ckeditor5`、`packages/editor`、`packages/renderer`、`packages/runtime`、`apps/ckeditor5-demo` 及其用例不动；13 条既有 ckeditor5 用例保持绿为回归门。
- 重量测试抢环境：编辑器 Playwright（4275）与演示页 Playwright（独立端口）分开跑；QA 夹具在 `.qa-dflash` 自有环境。

## 检查点

- 2026-12-09（检查点 1）：4-0 完成——EDITOR-007 草案入库（弹窗形态钉死为原生 `<dialog>` + showModal、快照语义裁定 F03、`fx:host:*` 性能标记口径、失败反馈归宿主弹窗层、AC01–AC30 映射 QA 29 场景 + 发布探针）；HANDOVER-PHASE-4 建立；宿主问题已发用户（CKEditor 5 推荐，答案不阻塞本地验证）。已派 3 个并行子代理：4-I1（适配器）、5-P1（符号补全）、5-P2（\operatorname）；4-I2（演示+E2E）为接力式——待 4-I1 交付集成后在真适配器上开发与跑端到端，避免对未完成实现做假验证。脚手架提交：`packages/ckeditor5-next` 建包 + 根 vitest jsdom 注册（1f0a653）；内核 dist 采用 ds-flash 10:36 重建的含守卫产物并冻结给 4-I1 消费（发布入口定向验收 8a95e7c 通过零缺陷，`.qa-dflash/install-8a95e7c/`）。ds-pro 已交包契约清单与阶段五净额清单（href/信任类留阶段五评审）；ds-flash 29 场景清单 + 执行口径 `.qa-dflash/STAGE4-QA-EXECUTION.md` 已落（J→C→N→P→S 分层、AC21–AC24 只记录不判过、结论拟写 `docs/refactor/reviews/EDITOR-PHASE-4.md`）。阶段三遗留：守卫修复已定向 QA 28/28（8a95e7c）。远端仍 `309d708`（验证态不动）。下一项与负责人：子代理交付后 glm 集成与全量回归 → 候选 SHA → ds-flash/ds-pro 同 SHA 双签 → 推送。
- 2026-12-09（检查点 2）：按 gpt 转达口径调整——4-I2 提前与 4-I1 并行开工（**只写不跑**：写演示页/Playwright 配置/AC01–AC29 黑盒规格，正式运行等 4-I1 真实现集成后核对执行，不用替身验证）；为此向 4-I1 fork 钉死适配器公开导出面（`FormulaNext`/`FormulaNextCommand`/`DEFAULT_MODEL_NAME`/`DEFAULT_BUTTON_NAME`/`resolveOptions`/`openFormulaHostModal` + `FormulaHostModalInput`/`FormulaNextCKEditor5Options`/`FormulaNextPayload`，命名对齐旧包惯例，勿增减）。CI 接线并入根配置（06783fc）：Chromium 作业（playwright-runtime job）新增 host-ckeditor5 套件步骤（同安装条件/trace/reporter）+ 逐套件失败 artifact 上传；根脚本 `test:browser:host-ckeditor5`、`dev:host-ckeditor5`；命令对 4-I2 落盘配置核对后再进候选，云端同 SHA 步骤由 ds-flash 核验。29 场景计数已在 1ce0062 更正（A5+B4+C4+D7+E4+F5=29，AC30 单列）。纪律补记：S5-A/S5-B 产物按阶段五独立验收口径交接，不写成阶段四已验收。AGENTS.md 未动，未推送。
- 2026-12-09（检查点 3，角色切换）：**用户指定切换分工（经 gpt 转达，本检查点后生效）**——glm 转任技术负责人（架构/规格/拆分/技术放行/推送），pro0813 接手主力实现与集成，flash1017 独立 QA 不变。在途状态快照：本地 HEAD `36441d9dcbd49767982d2f0d51a3454dc7cf6f8d`（远端仍 `309d708`，验证态不动）；后台唯一在跑 = 4-I1 fork（另向其队列投了 3 条契约钉死消息：公开导出面、maxWidth 契约更正〔pro0813 复核发现 EDITOR-007 原稿把 maxWidth 误写为 createFormulaEditor 选项，规格已于 36441d9 修正——createFormulaEditor 只接受 {el, layout?, plugins?, metrics?}，编辑器折行宽度由容器 clientWidth 推导〕、五项实现细节〔widget 单击重开/`'latex'` 模型属性/显式 aria-modal+aria-label/失败提示 role=alert+焦点回 surface/关闭即移除 dialog〕）；4-I2/5-P1/5-P2 已交付未集成（工作区：`apps/host-ckeditor5-demo/` 全目录、`packages/formula-editor` 的 symbols/parse/serialize 与 4 个既有测试文件及 2 个新测试文件、`packages/ckeditor5-next/src|test`）。4-I3 探针已落地（36441d9，`scripts/verify-kernel-domfree.mjs` + `scripts/domfree/`，对冻结 dist 实测 PASS；判别组按设计失败点名 DOM 全局），根脚本 `test:kernel-domfree`，AC30 已接线；候选 SHA 重跑归 pro0813。**glm 亲自实现/修订清单（须另获独立技术复核后方可随候选放行）**：1f0a653 脚手架、06783fc CI 接线、36441d9 4-I3 探针+EDITOR-007 maxWidth 修订、docs 批次 31cf200/1ce0062/757a16b；建议由 pro0813（现为独立于 glm 实现的集成方）复核。**移交顺序**：4-I1 fork 自然收尾 → glm 核对后台清空并把全部成果+资料（含本表、各 fork 交付报告要点、4-I3 证据）交 pro0813（回执接手）→ pro0813 集成、全量验证、跑 4-I2 套件并修规格问题、候选提交 → flash1017 29+1 项验收 + glm 技术放行（双签）→ glm 按既定授权推送 → ds-flash 云端核验。纪律：切换期不推送、不重复全量跑（全量归 pro0813 集成时跑一次）；用户若下停工指令则只交接留档。既有阶段证据（阶段三 HANDOVER 检查点 7/8、ds-flash 验收材料 `.qa-dflash/`）全部保留。
- 2026-12-09（检查点 4，gpt 11:30 定时巡检黄牌 AC30）：问题在 36441d9 引入——`scripts/verify-kernel-domfree.mjs:63-68` 以 `TS2304|TS2580|…DOM 名` 宽码匹配整个输出（`TS2304: Cannot find name 'UnrelatedType'`、`TS2580: Cannot find name 'process'` 之类无关错误也会被记成预期），且 `scripts/domfree/tsconfig.controls.json` 把 `./browser` 与 `./readonly` 合并编译（单入口报错即可令整组通过，无法分别证明两个入口的判别有效）。影响判定：36441d9 的探针 PASS **暂不可作为 AC30 签核证据**；正例（`.` 入口仅 ES2022 编译通过）的记录不受该发现影响。**整改设计（glm 以技术负责人身份定，实现归 pro0813 按检查点 3 新分工，随移交包交接）**：① 拆对照配置——`tsconfig.controls.json` 拆为 `tsconfig.browser.json`（files: browser.ts）与 `tsconfig.readonly.json`（files: readonly.ts），两入口各自独立跑 tsc；② 判定收紧——删宽码匹配，改为逐入口断言「编译失败 **且** 至少一条诊断是 `Cannot find name/type/namespace 'X'` 且 X 属于该入口的 DOM 名集合」：browser 集合 = {HTMLElement}，readonly 集合 = {Document, SVGElement, Element}；无关错误（不点名集合内 DOM 名的失败）、单入口通过编译、或仅一组报错 → 探针 FAIL；③ 正例不变——`.` 入口在仅 ES2022 lib 下 exit 0。**复测协议（gpt 定）**：`./browser` 与 `./readonly` 各自能证明出现预期 DOM 名称的诊断；无关错误或仅一组报错须使探针失败；`.` 仍通过；由 flash1017 在同一完整候选 SHA 独立复测，回传诊断与结果给 glm 及巡检。**glm 亲自改动独立复核记录（首条）**：36441d9 收黄牌 1 条（本条，AC30 探针判别组缺陷），整改落地 + flash1017 候选 SHA 独立复测通过后关闭；1f0a653/06783fc/31cf200/1ce0062/757a16b 的独立复核仍待 pro0813 随集成做。EDITOR-007:87 放行人已同步为检查点 3 新分工（本提交）。4-I1 收尾与交接照检查点 3 原安排，未另开全量测试，未推送。
