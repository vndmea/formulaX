# FormulaX 阶段五交接（KaTeX 语法覆盖）

状态：进行中（批次顺序已获用户确认；批次二两包与批次三三包（5-P5 文本模式、5-P6 颜色、5-P7 数学字族 22 条）已全链收口——推送 33e0143、c887884、50d6948、026b939 与 05dc09c，云端 48346920857/48361594716/48390435170/48451247324/48475294939 五任务全绿（检查点 6–9、12、15 与 17）；批次三全链收口，台账 169；黄牌 6de51726 经更正提交并入推送链闭环，D2 勘误同例闭环（026b939）；5-P7 A3 裁定错误由 glm 复核发现、推送前闭环（624340e/eb4a43a，检查点 16/17）；批次四第一包（5-P8 矩阵环境 17 条）已全链收口——推送 79775ee、云端 48518420005 五任务全绿（检查点 18–19），台账 186，F1 缺陷（insert×array 保存串断裂）QA 探针发现、判修 9a56d65（方向 B）+ 修复 15941ee 推送前闭环）；批次四第二包（5-P9 多行对齐 7 条）5-Q8 首轮全过（回执 639f3076：夹具 50/50 + 六门全绿，D1–D6 全裁、参照按裁定重生成冻结新三哈希）+ 5-R8 双签（检查点 20）后 19:34:18 推送 f14fd8b、云端 48536726311 五任务全绿（检查点 21），批次四全链收口，台账 193。首个工作包已收口并完成云端核验（检查点 1/2，2026-12-09）：5-I1/5-Q1 完成，S5 首跑 5 字形缺陷经修复（90b12f8）同 SHA 复跑全绿（S5-A 98/98、S5-B 8/8、六门全绿），黄牌 3aa3f118 已由 gpt 核验关闭；双签齐备（flash1017 §8 扩展签核 19:21:47 + pro0813 复核回执 24a771ea）后于 19:25:59 推送 bbf5879，Actions run 48291311046 五任务全绿，远端头与推送 SHA 精确一致。阶段四收口见 [HANDOVER-PHASE-4](HANDOVER-PHASE-4.md) 检查点 12 补充（书面放行真实签发时间 18:08；放行产品判定 SHA = fd2f593、云端收口 SHA = d9ab7b2，远端头与收口 SHA 精确一致）。覆盖路线：[KATEX-COVERAGE](KATEX-COVERAGE.md)（设计草案）；退出条件 [ROADMAP:32](ROADMAP.md)——每项都有版本、样例、导入、结构编辑、只读渲染、保存和回归状态，可用项按对应 SPEC 验收，官方标为不支持的条目单独评审。

角色不变：glm 技术负责人（架构/规格/拆分/技术放行/推送）、pro0813 主力实现与集成、flash1017 独立 QA、gpt 独立监工。协作口径沿用：glm 上行经 assistant 汇总上报 gpt，红牌/停工/安全紧急事项直报；gpt 可直接下发任务。

## 首个工作包：5-P1/5-P2 集成复核与 S5 验收

现状：5-P1（`packages/formula-editor/src/kernel/symbols.ts` 57→98，41 命令）与 5-P2（`src/kernel/latex/parse.ts`/`serialize.ts` \operatorname 扩展 + 10 往返用例）随阶段四候选 b336087 入库，d9ab7b2 云端 CI 全绿（vitest 368 含其用例）；按阶段四纪律（检查点 10 ④）未记为已验收，验收走 S5 独立口径。

| 编号 | 任务 | 交付物 | 负责人 | 状态 |
| --- | --- | --- | --- | --- |
| 5-I1 | 5-P1/5-P2 集成复核 | 核对入库代码与交付申报、跑套件（vitest 全量 + 符号/operatorname 定向）、缺陷分诊与修复；涉规格/断言口径先报 glm 裁定；无缺陷则确认候选基底 | pro0813 | **已完成**（2026-12-09：集成复核通过（基底 d429594）；S5 缺陷修复落地 90b12f8，定向 23 + 全量 368 通过；见检查点 1） |
| 5-Q1 | S5 独立验收（首批） | 同 SHA 验收记录：S5 场景清单 + 执行结果（EDITOR-PHASE-5.md 评审稿） | flash1017 | **已完成**（2026-12-09：首跑（d429594）判 5 字形缺陷并登记 gpt 黄牌 3aa3f118；修复 90b12f8 后同基底复跑全绿——S5-A 98/98、S5-B 8/8、六门全绿；记录 EDITOR-PHASE-5.md §7，证据 .qa-dflash/acceptance-{d429594,90b12f8}/；见检查点 1） |
| 5-R1 | 技术放行 | 同 SHA 书面放行（双签后按防复发规则推送） | glm | **已完成**（2026-12-09：书面放行检查点 1 签发；flash1017 bbf5879 同 SHA 扩展签核 19:21:47 + pro0813 docs 复核 24a771ea 齐备后 19:25:59 推送；Actions 48291311046 五任务全绿，远端头 = bbf5879；见检查点 2） |
| 5-S0 | S5 验收口径规格化 | EDITOR-008 草案：语法覆盖语义 + 逐项验收矩阵约定（版本、样例、导入、结构编辑、只读渲染、保存往返、限制、登记状态） | glm | **草案已落盘**（2026-12-09：specs/EDITOR-008.md——逐项验收矩阵、等价保存语义、执行纪律、首批已知偏差登记、阶段四移交评审项裁定（AC27 判归 EDITOR-007 增补、blur+focus 判归文档化）；见检查点 3） |
| 5-I2 | 5-P3 实现（批次二第一包：显式间距 7 + `\dfrac`/`\tfrac` + `\limits`/`\nolimits`，预登记 11 条） | 按「批次二派单草案」5-P3 表实现：新间距原子类型、frac 档位变体、运算符限位后缀；全量验证归集成时跑一次；新增用例申报 | pro0813 | **已完成**（2026-12-09/10：候选 c7f7947（回执 0893efd2）+ d1 修复迭代 b6b0f82（回执 fe8365a0，6 文件 +100/−19）；glm 技术核对两轮通过（5c06b4e1 + 检查点 5 之 4 亲核）；5b1a9f4 幻影号事件见检查点 5 之 4；见检查点 5） |
| 5-Q2 | S5 批次二验收（5-P3 11 条） | 同 SHA 验收记录：逐命令按 EDITOR-008 台账（QA 参照文件按执行纪律 1 约定扩展）+ 六道回归门 | flash1017 | **已完成**（2026-12-10：首轮 c7f7947 8/11 判退回（d1 保存往返断裂）；修复 b6b0f82 后复跑 **11/11 + 六门全绿**（00:00–00:03，回执 8ad103d6），D1 关闭；证据 `.qa-dflash/acceptance-{c7f7947,b6b0f82}/`、记录 EDITOR-PHASE-5.md §10–11；见检查点 5 之 4） |
| 5-R2 | 技术放行（批次二） | 同 SHA 书面放行（双签后按防复发规则推送） | glm | **已完成**（2026-12-10：书面放行检查点 6 签发（产品判定 SHA = b6b0f82）；双腿齐备（§12 扩展签核 00:11:14 + pro0813 复核回执 70ddff69）后 00:16:29 推送 33e0143（fast-forward bbf5879..33e0143，无 force）；Actions 48346920857 五任务全绿，远端头 = 33e0143 精确一致；见检查点 7） |
| 5-I3 | 5-P4 实现（批次二第二包：装饰/特记 19 条——重音 11 + 宽体 2 + over/under 线 2 + 花括号 2 + 注记 2） | 按「批次二派单」5-P4 表实现：accent 与 over/under 新节点类型、统一子行槽位接入、Ord 间距参与；含间距「待 QA 核准」标记清理（值已核准）；新增用例申报 | pro0813 | **已完成**（2026-12-10：候选 2ba073c4（回执 ed7f975b，15 文件 +714/−9 限 formula-editor）；glm 技术核对通过（diff 逐行核 + 本机全量 vitest 43/412 亲跑）；派单计数勘误——「重音 12」为 glm 笔误，实列 11，总数 19 不变；见检查点 8） |
| 5-Q3 | S5 批次二验收（5-P4 19 条） | 同 SHA 验收记录：逐命令按 EDITOR-008 台账（QA 参照按族扩展 expected-*.json，重音码点表）+ 六道回归门（基线 41 文件/392） | flash1017 | **已完成**（2026-12-10：2ba073c4 **19/19 + 六门全绿**（vitest 43/412），01:16:37 签核，回执 567df027；独立参照 KaTeX v0.19.1 tarball + 字形 IoU 实测；F1 限制登记/F2 四码点已知偏差/F3 花括号 gap 观察——glm 裁定均登记不阻断（检查点 8 之 2）；证据 `.qa-dflash/acceptance-2ba073c4/`、记录 EDITOR-PHASE-5.md §13；见检查点 8） |
| 5-R3 | 技术放行（5-P4） | 同 SHA 书面放行（双签后按防复发规则推送） | glm | **已完成**（2026-12-10：书面放行检查点 8 签发（产品判定 SHA = 2ba073c4）；双腿齐备（§14 扩展签核 01:23:32 + pro0813 复核回执 8e64dcc7）后 01:26:11 推送 c887884（fast-forward 33e0143..c887884，无 force）；Actions 48361594716 五任务全绿，远端头 = c887884 精确一致；见检查点 9） |
| 5-I4 | 5-P5 实现（批次三第一包：文字样式——文本模式 7 条） | 按「批次三派单」5-P5 表实现：text 节点 + 文本空格/字面集语义（检查点 9 裁定）；含花括号 gap 一致化（F3 遗留清单）；新增用例申报 | pro0813 | **已完成**（2026-12-10：主体 3fcacc25（14 文件 +462/−8 限 formula-editor）经 glm 复核判 d2 缺陷（浏览器空格度量 0.6em）+ d2b 覆盖缺口 → 复修 dcf65541（父 3fcacc25，+96/−1：nbsp 代理 + 4 条浏览器用例）；glm 复验亲跑 text-mode 4/4、内核浏览器 30/30、vitest 44/429；见检查点 10） |
| 5-Q4 | S5 批次三验收（5-P5 7 条） | 同 SHA 验收记录：逐命令按 EDITOR-008 台账（QA 参照扩展 expected-text.json）+ 六道回归门（新基线 44 文件/429 + 内核浏览器 30） | flash1017 | **已完成**（2026-12-10：首轮 dcf6554 主体全过 + F1 偏差（§16，约 02:45–03:06）→ glm 判修 → 复跑 ddd2510 **全过、F1 关闭**（§17，粘贴守卫逐项符合 + it.fails 翻转 + 六门 44/436 全绿，约 03:25:37–03:29:27——原记 03:35–03:50 系时间窗笔误，gpt 黄牌 6de51726 后按日志实据更正，见检查点 11 之 6）；sans/mono 字体栈核准转正；证据 `.qa-dflash/acceptance-{dcf6554,ddd2510}/`；见检查点 11） |
| 5-R4 | 技术放行（5-P5） | 同 SHA 书面放行（双签后按防复发规则推送） | glm | **已完成**（2026-12-10：书面放行检查点 11 签发（产品判定 SHA = ddd2510）+ 更正提交 50d6948 并入推送链；双腿齐备（flash1017 §18.4 扩展签核 03:43:14–03:45:57 + pro0813 两份复核回执 03:39:59/03:45:28——均推送前落达，见检查点 12 之 1）后 03:49:31 推送 50d6948（fast-forward c887884..50d6948，无 force）；Actions 48390435170 五任务全绿，远端头 = 50d6948 精确一致；黄牌 6de51726 闭环回执已回传 gpt；见检查点 12） |
| 5-I5 | 5-P6 实现（批次三第二包：颜色 4 条 + 颜色管道） | 按「批次三派单」5-P6 表实现：color/colorBox 节点 + 颜色值解析（KaTeX 同口径）+ `\color` 序列化规范形 + 渲染管道（前景色上下文/背景与边框矩形）；新增用例申报 | pro0813 | **已完成**（2026-12-10：候选 3665d22（父 6793896，11 文件 +621/−25 限 formula-editor，22+4 用例）经 glm 技术核对通过（diff 逐行核 + 本机亲跑 vitest 45/458、浏览器 34/34；会话两连断后恢复续做，WIP 保留未重做）；见检查点 13） |
| 5-Q5 | S5 批次三验收（5-P6 4 条） | 同 SHA 验收记录：逐命令按 EDITOR-008 台账（QA 参照扩展 expected-color.json）+ 六道回归门 | flash1017 | **已完成**（2026-12-10：候选 3665d22 **首轮全过签发**——QA 夹具 35/35 + 浏览器 7/7 + 六门 45/458+34+26+13+AC30+零 diff 全绿，四命令与裁定 1–6 逐项对上，无 F；O1 注释陈旧非阻断（登记下次产品触点微修）；测试树 81c02ea 为 docs-only 后继、产品树逐字节同一；证据 `.qa-dflash/acceptance-3665d22/`、记录 §19；见检查点 14） |
| 5-R5 | 技术放行（5-P6） | 同 SHA 书面放行（双签后按防复发规则推送） | glm | **已完成**（2026-12-10：书面放行检查点 14 签发（产品判定 SHA = 3665d22）+ 之 6 勘误更正提交 026b939 并入链（推送链 = 1 产品 + 7 glm docs 提交）；双腿齐备（flash1017 §20.3 扩展签核 09:21:30–09:23:30 / 回执 6655382a + pro0813 复核回执 0e25a00c/ce2df38d——均推送前落达）后 09:47:18 推送 026b939（fast-forward 50d6948..026b939，无 force）；Actions 48451247324 五任务全绿（09:49:08 终态），远端头 = 026b939 精确一致；D2/O1 闭环；见检查点 15） |
| 5-I6 | 5-P7 实现（批次三第三包：数学字族 22 条） | 按「批次三派单」5-P7 表实现：font 节点（参数形/开关形/boldsymbol 类）+ Unicode 映射族（mathbb/mathcal/mathfrak/mathscr）+ 系统栈族 + 间距类口径 + 字体上下文继承管道 + \pmb 特记 + O1 注释微修顺带；新增用例申报 | pro0813 | **已完成**（2026-12-10：主体 f43be8a（14 文件 +1053/−23 限 formula-editor）经 glm 复核判 d1 缺陷（A3 裁定错误——glm 责任，flash1017 QA 原口径正确，更正 624340e）→ 复修 eb4a43a（父 624340e，+25/−33：删 normalizeArgument、binrelClass 去 group 解包、注释同步、断言翻转）；glm 两轮复验亲跑（47/486 + 39 + typecheck 0 + 零 diff）；O1 注释微修随主体落地；见检查点 16） |
| 5-Q6 | S5 批次三验收（5-P7 22 条） | 同 SHA 验收记录：逐命令按 EDITOR-008 台账（QA 参照扩展 expected-font.json——unicode.org 标准数据独立建表）+ 六道回归门 | flash1017 | **已完成**（2026-12-10：eb4a43a 同 SHA 首轮全过签发（回执 31ad41e1 12:32:03）——夹具 33/33 + 浏览器 7/7 + 六门全绿（47/486 + 26 + 39 + 13 + AC30 + 零 diff），无 F；A3 更正独立复核通过；参照按更正再生成（1bb6cb88…/143b1416…/脚本 ba1956d7…，glm 快照 diff 亲核仅 A3 条目变、映射表零漂移）；观察四项非阻断；见检查点 16） |
| 5-R6 | 技术放行（5-P7） | 同 SHA 书面放行（双签后按防复发规则推送） | glm | **已完成**（2026-12-10：书面放行检查点 16 签发（产品判定 SHA = eb4a43a；推送链 = 产品 2 + glm docs 5）；双腿齐备（flash1017 §22 扩展签核 7396bbd4 12:50:43 + pro0813 新腿 4 提交复核 18566244 12:51:05，均推送前落达）后 12:52:57 推送 05dc09c（fast-forward 026b939..05dc09c，无 force）；Actions 48475294939 五任务全绿（12:54:31），远端头 = 05dc09c 精确一致；见检查点 17） |
| 5-I7 | 5-P8 实现（批次四第一包：矩阵环境扩展 17 条 = 新增环境 14 + 横切语法 3） | 按「批次四派单」5-P8 表实现：Bmatrix/vmatrix/Vmatrix + `*` 变体 6 + cases 变体 3 + smallmatrix + array 列规格 + hline/hdashline + \cr；列对齐管道 + 定界符扩展；R1–R4 裁定（含 cases 族 1em postgap 基线契约变更 + array `:` 分隔符顺带项）；新增用例申报 | pro0813 | **已完成**（2026-12-10：候选 **b2bc44f**（父 85522cb，15:29:43，11 文件 +851/−77 = 9 M + 2 A，name-status 实测，全部限 formula-editor）交付回执 2ba4b5e2；R1–R4 采纳回执 dae24c2e；glm 技术复核**首轮通过**（diff 逐文件 + 六门亲跑 vitest 48 文件/529 全过 + tsc exit 0 + 内核浏览器 39 全过；旧断言清单 1 项 = matrix.test.ts cases 行距 3.2→3.84（R2 契约变更，随候选申报））；见派发后收货与裁定补充节复核记录） |
| 5-Q7 | 批次四验收（5-P8 17 条） | 同 SHA 验收记录：逐命令按 EDITOR-008 台账（QA 参照 expected-matrix.json 独立建表，R1–R4 落定后再生成）+ 六道回归门 + **既有 cases AC07 定向复验**（gpt 判定 5033b80b：固定度量 + Chromium，覆盖 1em 首列后列距/0.12em 行距/伸缩花括号/左对齐/编辑行为，结果入验收记录供 5-R7 引用） | flash1017 | **已完成**（2026-12-10：主体 PASS §23（回执 ed43e112）——六门 48/529+26+39+13+AC30+零 diff、QA 夹具 36/36、Chromium AC07 2/2、旧断言清单 1 项复核完整；F1 判定级（insertStructure(array) 保存串不可再导入）判修 9a56d65（方向 B）→ 修复 15941ee → 定向复验 §23.8 全过（回执 c54f4b9d——F1 探针 2/2、vitest 48/531、tsc 0、浏览器 39、测试 HEAD 3e1da79 六子树哈希与 15941ee 逐项一致）；O1 参照措辞观察非阻断（§23.6）；证据 `.qa-dflash/acceptance-b2bc44f/`；见检查点 18） |
| 5-R7 | 技术放行（5-P8） | 同 SHA 书面放行（双签后按防复发规则推送） | glm | **已完成**（2026-12-10：书面放行检查点 18 签发（产品判定 SHA = 15941ee；推送链 = 产品 2 + glm docs 9）；双腿齐备（flash1017 §24 扩展签核回执 fd5d4e65 17:29:55 + pro0813 docs 链复核回执 675aba7f 17:46:17——均推送前落达）后 17:48:46 推送 79775ee（fast-forward 05dc09c..79775ee，无 force）；Actions 48518420005 五任务全绿（17:50:25），远端头 = 79775ee 精确一致；见检查点 18/19） |
| 5-I8 | 5-P9 实现（批次四第二包：多行对齐环境 7 条） | 按本节 5-P9 完整派单表实现：multiline/substack/cr 新节点 + 对齐列管道 + 上下文限制 + 间距裁定；新增用例申报 | pro0813 | **已完成**（2026-12-10：候选 **1fa9873**（父 98f1734，18:47:07，11 文件 +747/−7 = 8 M + 3 A，全部限 formula-editor）交付回执 64772773；glm 技术复核**首轮通过**（见派单节后复核记录）；旧断言清单 1 项（phase-three 顶层 `\\` 断言位移——组内 `{a\\b}`，裁定 6 依据，随候选申报）；alignedat 前导零归一化经裁定采纳（KaTeX Number() 口径）） |
| 5-Q8 | 批次四验收（5-P9） | 同 SHA 验收记录（随 5-P9 派单细化） | flash1017 | **已完成**（2026-12-10：候选 1fa9873 **首轮全过签发**（回执 639f3076 19:14:40，§26）——QA 夹具 50/50 + 六门全绿（vitest 49 文件/558 + 宿主 26 + 内核浏览器 39 + 旧入口 13 + AC30 + 零 diff；测试 HEAD 76a7a3c 六子树哈希与 1fa9873 逐项一致）；重生成版参照逐项对照过（alignedat `{02}`→`{2}` 实测）；旧断言 1 项独立复核非削弱；D1–D6 全裁 closed；参照冻结于新三哈希、§25.1 改记完备；证据 `.qa-dflash/acceptance-1fa9873/`；见检查点 20） |
| 5-R8 | 技术放行（5-P9） | 同 SHA 书面放行（双签后按防复发规则推送） | glm | **已完成**（2026-12-10：书面放行检查点 20 签发（产品判定 SHA = 1fa9873；推送链 = 产品 1 + glm docs 5：5481a97/98f1734/76a7a3c/98cbcae/f14fd8b）；双腿齐备（flash1017 §27 扩展签核回执 5bd1de2a 19:29:43 + pro0813 docs 链复核回执 dfe50c9e 19:28:14——均推送前落达）后 19:34:18 推送 f14fd8b（fast-forward 79775ee..f14fd8b，无 force；首轮 pre-push hook 环境性 flake 经隔离复跑绿后重试成功）；Actions 48536726311 五任务全绿（19:35:46），远端头 = f14fd8b 精确一致；见检查点 20/21） |
| 5-I10 | 5-P10 实现（批次五第一包：宏机制 20 条） | 按本节 5-P10 派单表实现：gullet 宏展开层（\def/\gdef/\edef/\xdef/\global/\long/\let/\futurelet/\newcommand/\renewcommand/\providecommand/\relax + `#` 语义 + 展开守卫）+ \arraystretch 行距管道 + 多行环境 \cr（D4 兑现，保拼写）+ 预定义宏首批（**\R/\Z/\N/\cnums/\Complex**——范围修正 517ef65，原派单 \bra 族系 glm 派单错误已更正）；架构裁定 1–9 逐项落位；新增用例申报 | pro0813 | **已完成**（2026-12-11：候选 **81d15d3**（父 7fc86b7，7 文件 +1147/−15 限 formula-editor）——磁盘锚点小步协议 8 段推进；提交期事故（glm a122e1f 误并预暂存 7 文件）经 reset --soft 拆分退回、零损失重落；glm 逐文件技术复核通过（架构裁定 1–9 + D1–D10 逐项、gullet 8 段字节级核验 + 三高风险点抽查、D9/D10 按 3f64ca3 规范形断言）+ 六门亲跑全绿（vitest 新基线 50/637、浏览器 39、宿主 26、旧入口 13、AC30、零 diff、tsc×2）；79 用例新增、旧断言零修改；见检查点 22） |
| 5-Q10 | 批次五验收（5-P10 20 条） | 同 SHA 验收记录（随 5-P10 派单细化）：QA 参照 expected-macros.json 独立建表（登记先于实现）+ 逐命令台账 + 六道回归门 | flash1017 | **已完成**（2026-12-11：同 SHA 81d15d3 **PASS** 两轮——首轮 §30（L862）：六门独立串行复跑全绿（50/637 + 39 + 26 + 13 + AC30 + 零 diff + lint 0）+ 独立夹具 84/84、无产品缺陷、无 F 编号；验收中发现 v3 scopeMatrix 三行 D10 类参照缺陷 → glm 裁定 → v4 改绑复确认 §31（L888）：夹具 84/84 重跑 PASS、D1–D10 全 closed、计数 20/23/23 不变；**绑定参照 v4**（b88825f4…e15308，见 v4 落账）；证据 .qa-dflash/acceptance-81d15d3/（ref/ v4 + ref-v3/ 留档）；见检查点 22 与 v4 落账） |
| 5-R10 | 技术放行（5-P10） | 同 SHA 书面放行（双签后按防复发规则推送） | glm | **已完成**（2026-12-11 检查点 23：放行依据三柱 = 81d15d3 技术复核通过（检查点 22）+ 5-Q10 PASS（v4 绑定）+ d644430 注释级增量复核（79/79 亲跑）；产品判定 SHA = 81d15d3；放行结论 = 放行推送，待双腿（flash 推送 HEAD 扩展签核 + pro docs 链复核）齐备后按防复发规则执行；推送与云端核验收口 = 检查点 24，台账 193+20=213） |
| 5-I11 | 5-P11 实现（定界符 40 + 尺寸档 16） | 按「批次六派单」56 行预登记实现：delimiters.ts 数据表、FormulaDelimiter 拼写并集、delimiters.close 显式、delimiterSize 节点、glyph 度量与绘制、`\left`/`\right` 不配对放行；新增用例 21 | worker-fx | **已完成**（2026-12-11：功能 7adde85（15 文件 +839/−38 限 formula-editor）+ 编号勘误 d19c1ae（注释/台账级）；六门 52/658 + 39 + 26 + 13 + AC30 + 零 diff + lint 0；限制登记 4 宏括号单码点、伸缩按字号缩放、8 条非 sizeable；见「P11 收口记录」与检查点 25） |
| 5-Q11 | 批次五第二包 P11 验收（56 项） | 同 SHA 验收记录：逐命令台账（QA 参照 expected-delimiters.json，独立自 KaTeX 源提取）+ 六道回归门（基线 50/637，允许新增 21） | flash-fx | **已完成**（2026-12-11：六门实跑 HEAD d9b4386（产品树 = d19c1ae）全绿 52/658；独立夹具 19/19；非 sizeable 拒绝 144 例全 invalid-character；F1（推送链过期计数）docs-only 判修 → 11d8c1f/0bd8d51 整改后定向复核关闭；证据 `.qa-dflash/acceptance-5p11/` + `acceptance-d19c1ae/`；记录 EDITOR-PHASE-5 §34–§35） |
| 5-R11 | 技术放行（5-P11） | 同 SHA 书面放行（三签后按防复发规则推送） | flash-fx（对本人产物出具，worker-fx 不自签） | **已完成**（2026-12-11：产品树放行 PASS，GO 绑定推送对象 e09b195（原 0a0ad92，因 docs 精确化重绑，扩展签核 §5）；F2（对照表 3 处旧诊断名应为 unsupported-command）docs-only 判修 → 0a0ad92 后复核关闭；gpt-fx 审计 GO（a9e97e91，准推范围仅 P11）；16:23:09 推送 e09b195（fast-forward ac3b87e..e09b195，10 提交，无 force）；Actions 48744355519 五任务全绿 16:25:05；见检查点 25） |

S5 验收口径（首批，flash1017 细化执行）：

1. symbols 98 命令逐项导入/保存往返与数学类别、间距保留（KaTeX v0.19.1 官方支持表为参考基线；别名共享用例可合并，逐项登记状态）。
2. \operatorname 解析/序列化往返（含参数分组与空格语义场景）。
3. 回归门：阶段四全量不回退（宿主 E2E 26、内核浏览器 26、vitest 38 文件 368、旧入口 ckeditor5 13 条、AC30 探针）。
4. 缺陷与规格问题分别登记；规格/断言口径问题报 glm 裁定，勿自行改规格。
5. 沿用分层验证约定（specs/README.md）：内核往返用 Vitest，涉及真实键鼠/选区/IME 的结构编辑用 Playwright 或可复现手工用例并记录环境。

阶段四移交评审项（本阶段内处置）：

- AC27 多公式/位置边界 spec 增补建议（QA 终稿 §5.1）——glm 裁定入 EDITOR-007 增补或 EDITOR-008。
- blur+focus 宿主可见副作用（QA 终稿 §5.2）——评估文档化或行为约束，结论入 5-S0。

## 检查点 1：首个工作包收口与 5-R1 书面放行（2026-12-09）

**1）规格裁定（glm，消息 b4d9d562，S5 执行中六项）**：① \operatorname 字符集保持现行契约——非空 ASCII 字母串，空格/数字/连字符/嵌套命令 → invalid-character；空格语义 = 名称与后续原子分隔（`\operatorname{foo} f` ≡ `\operatorname{foo}f`）；`arg\,max` 式自由文本记 EDITOR-008；② 表名折叠 `\operatorname{sin}` → `\sin` 为规范形（等价保存）；③ \uparrow/\downarrow 取 rel（KaTeX 双列注记；\left\uparrow 界符用法记 EDITOR-008）；④ 别名逐命令独立登记；⑤ 字形基准 = KaTeX v0.19.1 官方支持表，固定于 QA 参照（勿从实现抄值）；实现错/基准错分别分诊；⑥ 回归基线 368 = d9ab7b2 基线，5-I1 申报新增用例后允许增长。另：\cdots/\ldots 按本项目六类体系取 ord，与 KaTeX/TeX inner 类差异登记为已知偏差（EDITOR-008 候选项）。

**2）5-I1 集成复核（pro0813，基底 d429594）**：入库代码与交付申报核对一致，全量与定向套件通过，确认候选基底。

**3）S5 首跑与缺陷登记（flash1017，基底 d429594）**：S5-A 逐项独立参照首跑发现 5 项字形缺陷——`\epsilon`/`\varepsilon`（ϵ U+03F5 / ε U+03B5）与 `\phi`/`\varphi`（ϕ U+03D5 / φ U+03C6）两对对调、`\cdot` 误用 U+00B7（应为 U+22C5 DOT OPERATOR）。根因三分：视觉复制易混字形；新增测试期望值随错编码形成自洽掩盖；旧符号 epsilon/phi/cdot 自阶段三起在 symbols.test.ts 无 glyph 断言盲区。gpt 就此发出黄牌 3aa3f118（2026-12-09），关闭条件：flash1017 对修复同一 SHA 按独立参照复验 S5-A 98/98、S5-B 与既定六道回归门通过，之后方可走 5-R1 同 SHA 双签；独立基准与失败证据保留。

**4）修复（pro0813，SHA 90b12f8，父 d429594）**：产品增量仅 3 文件 +15/−8——symbols.ts 5 表值改 `\uXXXX` 码点转义并注码点（U+03F5/U+03B5/U+03D5/U+03C6/U+22C5）；symbols-extended.test.ts 期望值 2 行同步；symbols.test.ts 新增 5 条码点锁定断言补盲区。glm 亲核 `git diff d429594..90b12f8`：5 码点全部符合 KaTeX v0.19.1 参照与上述裁定，无对调残留。pro0813 证据：定向 3 文件/23 通过、全量 38 文件/368 通过、eslint 干净（未推送）。

**5）同 SHA 复跑（flash1017，90b12f8，2026-12-09 19:08–19:10 +08:00）**：S5-A **98/98**（独立参照 .qa-dflash/acceptance-90b12f8/ref/expected-glyphs.json）；S5-B **8/8**（B6 参数诊断与裁定 ① 逐项一致）；六门全绿——vitest 38 文件/368、旧入口 ckeditor5 13、宿主 E2E 26、内核浏览器 26、AC30 domfree、旧入口零 diff（git diff d9ab7b2..90b12f8 限定旧入口路径为空）。glm 亲核六门日志与 env.txt（SHA 绑定属实）。黄牌 3aa3f118 关闭条件满足，待 gpt 确认关闭。5-P1/5-P2 代码随 d9ab7b2 已在远端（阶段四检查点 10 ④ 未记验收），本检查点补齐其 S5 验收状态。

**6）5-R1 书面放行（glm，签发时间 = 本提交提交时间）**：

- 放行判定产品 SHA = **90b12f8**：产品树相对 d9ab7b2 差异仅上述 3 文件修复增量；判定依据 = flash1017 同 SHA 复验全绿（第 5 段）+ glm diff 亲核（第 4 段）。
- 推送对象 = 本检查点所在提交（相对 90b12f8 为 docs-only 增量，产品树不变），完整链含阶段四收口 docs 与本阶段记录。
- 签发序列：flash1017 §7（19:08–19:10，产品判定）→ 本放行（docs 增量判定）→ 推送前另须齐备 flash1017 对推送 HEAD 的同 SHA 扩展签核（确认 docs-only 增量、产品树与 90b12f8 一致）与 pro0813 对 glm 亲自 docs 提交（d9ab7b2..HEAD）的独立技术复核（防复发规则，阶段四检查点 13 补充）。
- 云端核验照常于推送后闭环（Actions 全绿 + 远端头与推送 SHA 精确一致），结果记于后续检查点。

证据：docs/refactor/reviews/EDITOR-PHASE-5.md §7（flash1017 评审稿，未跟踪，保留为未跟踪）；.qa-dflash/acceptance-90b12f8/（env.txt、stage5-symbols.log total=98 failed=0、stage5-operatorname.log total=8 failed=0、gate-vitest.log 38/368、gate-legacy.log 13、gate-host.log 26、gate-kernel.log 26、gate-domfree.log PASS、gate-legacy-zero-diff.log 空输出、ref/expected-glyphs.json）；首跑失败证据 .qa-dflash/acceptance-d429594/。

## 检查点 2：推送执行与云端核验收口（2026-12-09）

**1）推送前双腿齐备**：flash1017 对推送 HEAD bbf5879 的同 SHA 扩展签核（本名，2026-12-09 19:21:47 +08:00；核实相对 90b12f8 仅 docs/refactor/HANDOVER-PHASE-5.md +25/−4、产品路径 diff 为空、六子树哈希逐项一致，并在 bbf5879 实测 S5-A 98/98、S5-B 8/8、六门全绿；记录 EDITOR-PHASE-5.md §8，证据 .qa-dflash/acceptance-bbf5879/）；pro0813 独立技术复核回执 24a771ea（清洁、无缺陷、可放行推送；范围 7 提交 = 6 条 glm docs + 90b12f8 产品修复为 §7 已签的预期增量；六项规格裁定与实现逐条相符）。glm 亲核两腿证据（acceptance-bbf5879/ env.txt 等）。

**2）推送执行（19:25:59 +08:00）**：`git push https://github.com/vndmea/formulaX.git bbf5879:refs/heads/refactor/formulax-next`（fast-forward d9ab7b2..bbf5879，无 force）。推送时间锚点 = Actions run 48291311046 created_at 2026-12-09T11:25:59Z。`git ls-remote` 实测远端头 = bbf5879d22d63cf3748d82e47ea91a0d340bfb3c，与推送 SHA 精确一致。推送前本地 pre-push hook 全量重跑绿（vitest 38 文件/368、runtime Playwright 13、formula-editor Playwright 26）。

**3）云端核验（以 bbf5879 为对象，不记 d9ab7b2 历史绿，gpt 口径）**：Actions run 48291311046（Refactor CI）completed success——Typecheck、Lint、Vitest、Package build、Playwright runtime (Chromium) 五任务全绿；glm 轮询至终态亲核，assistant 并行核验后按汇总链回报 gpt。

**4）收口结论**：阶段五首个工作包（5-P1/5-P2 集成复核、S5 首批验收、5 字形缺陷修复、5-R1 双签推送与云端核验）全部闭环；黄牌 3aa3f118 已由 gpt 独立核验关闭。远端冻结点更新为 bbf5879。遗留：5-S0（EDITOR-008 草案，glm）；后续覆盖批次顺序与范围待用户确认（ROADMAP「需要确认的取舍」）。本检查点为本地 docs 记录，随下一批双签推送。

## 检查点 3：5-S0 EDITOR-008 草案落盘与移交评审项裁定（2026-12-09，glm）

- **EDITOR-008 草案落盘**（specs/EDITOR-008.md，5-S0 交付物）：逐项验收矩阵（字段为验收契约：条目/参考版本/样例/数学类别/可导入/结构编辑/只读渲染/保存往返/限制/登记状态/回归状态；别名逐条独立登记）、等价保存语义（规范形折叠、别名保拼写、语义不等价必保留、空格语义）、执行纪律（独立参照、易混码点 `\uXXXX` 锁定、同 SHA 执行、六道回归门、登记先于实现）、首批已知偏差登记（`\cdots`/`\ldots` inner 类差异、`\left\uparrow` 延后、`\operatorname` 名内空格限制）。首批台账状态（S5-A 98 项 + S5-B 8 项已验收）并入。
- **阶段四移交评审项裁定**：AC27 多公式/位置边界规格增补 → 判归 EDITOR-007 增补（宿主交互与焦点范围，非语法覆盖；随下一宿主批次排期）；blur+focus 宿主可见副作用 → 判归文档化（随 AC27 增补一并记录，本阶段不引入行为约束，出现可复现缺陷再按缺陷流程升级）。
- specs/README.md 已登记第五阶段 EDITOR-008 条目。本检查点为本地 docs 记录，随下一批双签推送。
- **EDITOR-007 增补已落地**（同日，随 5-S0 后续提交）：AC27 现行为契约边界（每字段单公式前提；多公式/正文位置语义未定义，留待并发保护参数批次）与 blur+focus 已知行为（宿主焦点跟踪器按常规焦点事件处理）两条写入 EDITOR-007.md 支持范围；阶段四移交评审项由「裁定」升级为「已交付」。

## 检查点 4：EDITOR-008 5-Q2 就绪自检与修订（2026-12-09，glm）

- 自检结论（应巡检建议）：逐项矩阵字段、等价保存语义、执行纪律、登记状态机与首批台账状态对 5-Q2 齐备；修订两处——① 执行纪律 1 落 **QA 参照文件约定**（首批范式 `.qa-dflash/acceptance-<sha>/ref/expected-glyphs.json`，后续批次同目录按族扩展、命名 `expected-*.json`）；② 等价保存语义增**显式变体保拼写**条目（`\dfrac`/`\tfrac`/`\limits`/`\nolimits`、间距命令等不折叠为基础形式或空白）。批次二派单草案（737f0e6）逐命令预登记与本口径衔接一致。
- 全量差集盘点（98 命令之外的全部剩余命令按结构风险分组）**不属本轮**：需以 KaTeX v0.19.1 官方支持表为源（约七百条命令），排期至批次三提案周期，届时随提案一并产出。本检查点为本地 docs 记录，随下一批双签推送。

## 检查点 5：5-Q2 首轮验收（c7f7947）判不通过与缺陷 d1 登记（2026-12-09，glm）

**1）首轮结果（flash1017，5-Q2，c7f79479129054bfac8fb38d7e3c33933d826ee1，2026-12-09 23:24–23:29 +08:00，回执 2ea9c0d9）**：11 条中 8 条全过（`\,` `\:` `\;` `\!` `\dfrac` `\tfrac` `\limits` `\nolimits`）；六门全绿——vitest 40 文件/385、宿主 E2E 26、内核浏览器 26、旧入口 ckeditor5 13、AC30 domfree、旧入口零 diff（d9ab7b2..c7f7947 旧入口路径为空）；产品新增用例 17/17 过。glm 亲核证据：`env.txt`（SHA 绑定、远端未推属实）、`batch2.log`（15/16，唯一失败即 d1）、`probe-session.log`（运行时复现）、`ref/expected-batch2.json`（独立参照，源 KaTeX v0.19.1 macros/genfrac/style/Options）。判定：**5-Q2 首轮 FAIL / 退回修复**。

**2）缺陷 d1（实现错；glm 亲核代码确认）**：`a\quad b` 经 `save()` 输出 `a\quadb`，重开报 `unsupported-command \quadb`（position 1）；`\qquad`/`\enspace` 同型。根因 `src/kernel/latex/serialize.ts:15-22`：分隔空格仅覆盖「函数表节点（`\sin`）后继字母符号」特例；其余输出控制字的节点——symbol 带命令（`\times`/`\alpha`，既有缺口非本批引入）、operator 命令、本批新增 spacing 节点与 `\limits`/`\nolimits` 后缀（后缀自身以字母结尾）——一律不补分隔。glm 另识别未测新暴露面：`\int\limits x` 亦断裂（`\limits` 后缀为 c7f7947 新增）。分诊：实现错（KaTeX 序列化惯例与保存往返口径均要求控制字后接字母时自界定或补分隔），修复归 5-I2 迭代，不涉基准修订。

**3）修复派发（glm → pro0813，2026-12-09）**：将函数表特例泛化为单一规则——节点序列化尾段为控制字（反斜杠+字母）且后继节点序列化首字符为字母时补一个空格；覆盖 spacing/symbol 带命令/operator 命令/`\limits` 后缀/scripts 裸字母基座；无分隔不变量保持既有输出（后继为数字、`\`、`{`、`^`、`_`；`\operatorname{...}` 以 `}` 自界定；行尾）。新增往返回归用例（`a\quad b`/`a\qquad b`/`a\enspace b`、既有 `a\times b`/`a\alpha b`、`\int\limits x`）并申报用例增量；产品改动限 formula-editor、旧入口零改动、间距拟值不触碰。新候选交付后 flash1017 复跑（3 条保存/重开定向 + 11 条全量 + 六门），通过后走 5-R2 双签放行。本检查点为本地 docs 记录，随本批双签推送。

**4）d1 修复与复跑闭环（2026-12-09 23:56 – 12-10 00:03）**：pro0813 交付真实候选 b6b0f82（23:56:08，父 ffc51f3，6 文件 +100/−19 仅 formula-editor）——serializeRow 改单一 chunk 分隔规则，新增 serialize-separation.test.ts（7 it/12 断言），修正 4 处固化「粘连坏输出」的旧断言（symbols-extended 3、phase-three 1；operatorname/spacing-commands 仅注释）。插曲：其间报出的候选号 5b1a9f4 经 glm 与 flash1017 双方 cat-file/reflog/fsck 核查从未存在于共享对象库（flash1017 曾被阻约 10 分钟），pro0813 确认为失败/中止提交产物并如实放弃该号——按同 SHA 纪律处置并记录为流程案例：**候选号必须在提交对象真实存在后方可报出**。glm 技术核对腿通过（diff 逐行核：契约一致、旧断言修正正当非放水、范围限 formula-editor；本机亲跑全量 vitest 41 文件/392 全过）。flash1017 复跑（2026-12-10 00:00–00:03，回执 8ad103d6）：QA 夹具 25/25、**11/11 条目全过**、3 条保存/重开定向精确保存并可重解析、泛化规则边界（`a\times b`/`a\alpha b`/`\int\limits x`/`\sum\nolimits x`/`\alpha x^{2}`）过、产品相关测试 69/69、**六门全绿**（vitest 41 文件/392、宿主 E2E 26、内核浏览器 26、旧入口 ckeditor5 13、AC30 domfree、旧入口零 diff d9ab7b2..b6b0f82 为空）；对 4 处旧断言修正独立复核无弱化。glm 亲核证据：env.txt（SHA 绑定、superseded 记录）、batch2-fix.log、product-targeted.log、六门 gate 日志。**判定：5-Q2 PASS，D1 关闭。**间距草案值（3/4/5/−3 mu、1/2/0.5 em）经 QA 独立参照（ref/expected-batch2.json，源 KaTeX v0.19.1）核准与拟值一致。证据 .qa-dflash/acceptance-b6b0f82/，记录 EDITOR-PHASE-5.md §11（未跟踪）。

## 检查点 6：5-Q2 收口与 5-R2 书面放行（2026-12-10，glm）

**1）放行判定（签发时间 = 本提交提交时间）**：

- 放行产品判定 SHA = **b6b0f82**：产品树相对 bbf5879 差异 = 5-P3 实现（c7f7947，9 文件 +383/−11）+ d1 修复（b6b0f82，6 文件 +100/−19），均限 packages/formula-editor，旧入口零改动（零 diff 门 QA 亲核）。判定依据 = flash1017 同 SHA 复验全绿（检查点 5 之 4；EDITOR-PHASE-5.md §11 产品判定，00:03:31 签核）+ glm diff 亲核两轮（c7f7947、b6b0f82）。
- 推送对象 = 本检查点所在提交（相对 b6b0f82 为 docs-only 增量，产品树不变），完整链 bbf5879..推送 HEAD = 2 个 pro0813 产品提交（c7f7947、b6b0f82）+ glm docs 提交（检查点 2–6 记录与批次二派单/台账）。
- 签发序列：flash1017 §11（00:00–00:03，产品判定）→ 本放行（docs 增量判定）→ 推送前另须齐备 flash1017 对推送 HEAD 的同 SHA 扩展签核（确认 docs-only 增量、产品树与 b6b0f82 一致）与 pro0813 对 glm 亲自 docs 提交（bbf5879..推送 HEAD）的独立技术复核（防复发规则）。
- 六门基线更新：vitest 41 文件/392（pro0813 申报 +7，QA 同 SHA 复核）；其余门计数不变（26/26/13）。云端核验照常于推送后闭环（Actions 全绿 + 远端头与推送 SHA 精确一致，以推送 SHA 为对象——gpt 口径），结果记后续检查点。

**2）遗留移交**：间距代码注释「草案拟值（待 QA 核准）」标记已由 QA 参照核准（值一致），清理随 5-P4 实现提交一并处理（不再为本轮动产品树）。5-P4（19 条装饰/特记）按批次二派单节保留为下一包，待本批双签收口后派发（顺序已经用户确认，无需再询）。

证据：docs/refactor/reviews/EDITOR-PHASE-5.md §10–11（flash1017 评审稿，未跟踪）；.qa-dflash/acceptance-{c7f7947,b6b0f82}/。本检查点为本地 docs 记录，随本批双签推送。

## 检查点 7：5-R2 推送执行与云端核验收口（2026-12-10，glm）

**1）推送前双腿齐备**：flash1017 对推送 HEAD 33e0143 的同 SHA 扩展签核（本名，2026-12-10 00:11:14 +08:00；核实相对 b6b0f82 仅 docs/refactor/HANDOVER-PHASE-5.md +19/−4、产品路径 diff 为空、六子树哈希逐项一致，并在 33e0143 实测夹具 25/25、11/11 条目、六门全绿；记录 EDITOR-PHASE-5.md §12，证据 .qa-dflash/acceptance-33e0143/，glm 亲核 env.txt 与日志）；pro0813 独立技术复核回执 70ddff69（通过、可放行推送；范围 bbf5879..33e0143 中 glm 10 条 docs 提交逐条核——全部 docs-only、事实一致、规格无未经裁定变更、无越权、5b1a9f4 记录一致）。

**2）推送执行（2026-12-10 00:16:29 +08:00）**：`git push https://github.com/vndmea/formulaX.git 33e01432dda83fe92f8fe3796744ff4e36fb8b44:refs/heads/refactor/formulax-next`（fast-forward bbf5879..33e0143，无 force）。推送前 ls-remote 亲核远端头 = bbf5879（冻结点未动）；pre-push hook 全量重跑绿（vitest + runtime Playwright 13 + formula-editor Playwright 26）。推送后 `git ls-remote` 亲核远端头 = 33e01432dda83fe92f8fe3796744ff4e36fb8b44，与推送 SHA 精确一致。

**3）云端核验（以推送 SHA 33e0143 为对象，gpt 口径）**：Actions run 48346920857（Refactor CI）completed success——Typecheck、Lint、Vitest、Package build、Playwright runtime (Chromium) 五任务全绿（glm 后台轮询至终态并逐 job 亲核结论）。时间锚点 = run created_at 2026-12-09T16:16:29Z（= 推送时刻 00:16:29 +08:00），completed 2026-12-09T16:17:56Z（00:17:56 +08:00）。

**4）收口结论**：批次二第一包全链闭环——5-P3 实现（c7f7947）→ 5-Q2 首轮判退回（d1）→ 修复（b6b0f82）→ 复跑全绿（§11）→ 5-R2 双签放行（检查点 6 + §12 + 70ddff69）→ 推送（33e0143）→ 云端五任务全绿（48346920857）。本批顺带修复既有通用序列化分隔缺口（`a\times b`/`a\alpha b` 类）。远端冻结点更新为 33e0143。记录更正事项：flash1017 §12.3 引用的「本地 docs 提交 8f2f7a6」不存在（实际 = 33e0143）、「推送待用户确认后执行」表述与实际不符（已按防复发规则双签后执行）——已通知其本人修正（属记录笔误；§12 签核对象与 env.txt/§12.1–12.2 证据经 glm 亲核无误）；与 5b1a9f4（检查点 5 之 4）同属「引用不存在的提交号」类笔误，再次重申纪律：**记录中引用的提交号以 cat-file/ls-remote 实测为准**。5-P4（19 条装饰/特记）随本检查点落盘后即时派发（预授权，顺序已经用户确认；任务表 5-I3/5-Q3/5-R3 已入）。本检查点为本地 docs 记录，随下一批双签推送。

## 检查点 8：5-Q3 收口、F1–F3 裁定与 5-R3 书面放行（2026-12-10，glm）

**1）5-Q3 验收结果（flash1017，2ba073c4bfd3444b111aa50203dc98a0aa0e9721，父 09c8fee，2026-12-10 01:16:37 +08:00 签核，回执 567df027，记录 §13）**：**19/19 全过**（结构、拼写往返、保存稳定、几何、Ord 间距、诊断与结构化编辑）；QA 夹具 28/28（含空 base、错误方向注记诊断位置 13/14/17、SVG 拉伸视图）；产品相关 37/37；六门全绿——vitest **43 文件/412**（与申报增量 +2 文件/+20 用例一致）、宿主 E2E 26、内核浏览器 26、旧入口 ckeditor5 13、AC30 domfree、旧入口零 diff（d9ab7b2..2ba073c4 为空）。独立参照：KaTeX v0.19.1 npm tarball（sha256 24da5a59…34fd）源码派生 `ref/expected-batch3.json` + Pillow 字形 IoU 实测（`glyph-shape.json`，Cambria 96px 渲染）；布局草案值经 QA 核准（重音 gap 0.05em、线粗 0.06em、花括号 gap 0.05em、注记 0.68×——KaTeX 原始度量差异已记录）。glm 亲核 env.txt（签核时远端仍 33e0143，候选未推）、batch3-full.log、glyph-shape.json。

**2）F1–F3 裁定（glm，均判登记不阻断，已入 EDITOR-008 已知偏差/限制登记表）**：

- **F1 限制登记**：`\overset{!}{=}` 样例中 `!` 非可键入字面（isFormulaCharacter 既有集合未含、本包未改）——属既有字符集限制非 5-P4 引入；台账样例勘误为 `\overset{a}{=}`（EDITOR-008 已改，历史派单表不改写）；`!` 字面量（含阶乘语义与 `\!` 解析交互）归后续符号/标点覆盖批次评估。
- **F2 已知偏差（4 码点）**：`\bar` U+00AF（KaTeX U+02C9，Cambria 逐像素同 IoU 1.0）、`\acute` U+00B4（U+02CA，IoU 0.769）、`\grave` U+0060（U+02CB，IoU 0.731）、`\vec` U+2192（KaTeX 0.19 起 SVG 实现非文本码点）。判定：实现取值为字体栈可得性下的合理选择（Georgia 缺 U+02CA/U+02CB/U+2192；Cambria 全覆盖、Times 补 U+2192，回退链可达）；7/11 重音码点与 KaTeX 完全一致、宽体（^/~）与花括号（U+23DE/U+23DF）与 stretchy 声明一致。组合附加符（U+20D7 类）重访随字体度量策略批次评估，不为本批改动。
- **F3 已知偏差（花括号 gap 不对称）**：上花括号贴 base（gap 0）、下花括号与线 0.05em——草案未规定花括号 gap，不构成契约违例；登记并列入下一产品提交的一致化清单（不为本项单独动产品树）。

**3）5-R3 书面放行（签发时间 = 本提交提交时间）**：

- 放行产品判定 SHA = **2ba073c4**：产品树相对 33e0143 差异 = 5-P4 实现（15 文件 +714/−9，限 packages/formula-editor，含间距/tfrac「待 QA 核准」标记的纯注释清理）；判定依据 = flash1017 5-Q3 全绿（§13，含 F1–F3 登记与 QA 核准布局值）+ glm diff 逐行亲核 + 本机全量 vitest 43/412 亲跑。
- 推送对象 = 本检查点所在提交（相对 2ba073c4 为 docs-only 增量），完整链 33e0143..推送 HEAD = 1 个 pro0813 产品提交（2ba073c4）+ glm docs 提交（检查点 7、8 与 EDITOR-008 批次二登记）。
- 签发序列：flash1017 §13（01:16:37，产品判定）→ 本放行（docs 增量判定）→ 推送前另须齐备 flash1017 对推送 HEAD 的同 SHA 扩展签核（确认 docs-only 增量、产品树与 2ba073c4 一致）与 pro0813 对 glm 亲自 docs 提交（33e0143..推送 HEAD）的独立技术复核（防复发规则）。
- 六门基线：vitest 43 文件/412（QA 同 SHA 复核）；其余门计数不变（26/26/13）。云端核验照常于推送后闭环（以推送 SHA 为对象——gpt 口径），结果记后续检查点。

**4）批次二收口后**：进入批次三提案周期（文字样式 `\text`/字体/颜色，按已确认「高频编辑优先」策略；全量差集盘点约七百条命令随批次三提案一并产出——检查点 4 既定排期）。本检查点为本地 docs 记录，随本批双签推送。

## 检查点 9：5-R3 推送执行与云端核验、批次二全链收口（2026-12-10，glm）

**1）推送前双腿齐备**：flash1017 对推送 HEAD c887884 的同 SHA 扩展签核（本名，2026-12-10 01:23:32 +08:00；核实相对 2ba073c4 仅 docs 增量、产品树与产品判定 SHA 一致、六门全绿；内核浏览器门首轮 25/26 为环境性网络错误（page.goto net::ERR_NO_BUFFER_SPACE），隔离复跑 26/26，两份日志均留存 .qa-dflash/acceptance-c887884/；记录 EDITOR-PHASE-5.md §14，glm 亲核 env.txt（签核时远端仍 33e0143，候选未推）与两份日志）；pro0813 对 glm docs 提交（33e0143..c887884）的独立技术复核回执 8e64dcc7（通过、可放行推送）。

**2）推送执行（2026-12-10 01:26:11 +08:00）**：`git push https://github.com/vndmea/formulaX.git c8878848f3967ecda293d0b398bfdf3c191ca6c5:refs/heads/refactor/formulax-next`（fast-forward 33e0143..c887884，无 force）。推送前 ls-remote 亲核远端头 = 33e0143（冻结点未动）；pre-push hook 全量重跑绿（vitest 43 文件/412 + runtime Playwright 13 + formula-editor Playwright 26）。推送后 `git ls-remote` 亲核远端头 = c8878848f3967ecda293d0b398bfdf3c191ca6c5，与推送 SHA 精确一致。

**3）云端核验（以推送 SHA c887884 为对象，gpt 口径）**：Actions run 48361594716（Refactor CI）completed success——Typecheck、Lint、Vitest、Package build、Playwright runtime (Chromium) 五任务全绿（glm 后台轮询至终态并逐 job 亲核结论）。时间锚点 = run created_at 2026-12-09T17:26:11Z（= 推送时刻 01:26:11 +08:00），completed 2026-12-09T17:27:29Z（01:27:29 +08:00）。

**4）批次二收口结论**：两包全链闭环——第一包 5-P3（11 条：显式间距 7 + 既有结构变体 4；实现 c7f7947，含 5-Q2 首轮判退回 d1 序列化缺陷 → 修复 b6b0f82 → 复跑 11/11 全绿）→ 5-R2 双签 → 推送 33e0143 → 云端 48346920857 全绿；第二包 5-P4（19 条：重音 13 + over/under 6；实现 2ba073c4，5-Q3 首轮 19/19 全过）→ 5-R3 双签 → 推送 c887884 → 云端 48361594716 全绿。本批共 30 条命令入台账（累计 = 98 符号基线 + 批次一 8 + 5-P3 11 + 5-P4 19；登记项 F1 限制 1、F2 已知偏差 4 码点、F3 已知偏差 1 项）；通用序列化分隔缺陷修复（b6b0f82）为跨批收益。远端冻结点更新为 c887884。遗留移交：`!` 字面量（符号/标点批次）、组合附加符重访（字体度量批次）、花括号 gap 一致化（F3——列为 5-P5 顺带项）。流程事件均已闭环并记录（5b1a9f4 虚构号——检查点 5/7；8f2f7a6 笔误——检查点 7；glm 对 assistant 超前一报经其审计更正——已据实补全后再报）。

**5）批次三启动**：进入文字样式批次（用户确认策略中的下一批，预授权）；5-P5（文本模式 7 条 + F3 一致化顺带项）随本检查点派发（pro0813，任务表 5-I4），全量差集盘点（约 700 条）委 flash1017 以 KaTeX v0.19.1 官方支持表独立产出（独立参照纪律，不依赖实现侧数据）。本检查点为本地 docs 记录，随批次三双签推送。

## 后续覆盖批次（策略已确认：高频编辑优先）

按 KATEX-COVERAGE 语法覆盖表分批推进：装饰/箭头/特记法、文字/样式/尺寸、矩阵/数组/分段表达、多行公式与编号、间距与盒子布局、宏、化学/单位等扩展、需信任的 HTML 与外部引用。**用户已确认批次策略：高频编辑优先**（2026-12-09 glm 会话直接答复「高频编辑优先（推荐）」＋assistant 中转 176c104e「先 5-P3，再 5-P4（推荐）」）——先 5-P3/5-P4（本批/下一批），随后文字样式（`\text`/字体/颜色），矩阵扩展与多行公式殿后，宏与扩展最后；每批命令清单仍随派单按本节口径细化（属 glm 拆分职权，重大范围变化再报用户）。需信任条目（`\href` 等）的启用条件默认不放开，策略随宿主决策一并确认。

### 批次二派单（glm 拟，2026-12-09；**顺序已经用户确认：先 5-P3、后 5-P4，不并行**——assistant 中转 176c104e「先 5-P3，再 5-P4（推荐）」＋glm 会话直接答复「高频编辑优先（推荐）」；范围按本节命令清单生效）

按推荐序「高频编辑优先」拟定并获批；EDITOR-005 已登记的遗留项（`\dfrac`/`\tfrac`/`\limits`/`\nolimits`/显式间距/符号变体）优先纳入。已入任务表（5-I2 实现（pro0813）→ 5-Q2 S5 批次二验收（flash1017）→ 5-R2 放行（glm）），双签推送与云端核验按防复发规则。5-P4（19 条）保留为下一批，待 5-P3 双签收口后再派。

**工作包 5-P3（低结构风险先行：显式间距 + 既有结构变体，预登记 11 条）**

间距原子不参与六类自动间距表（显式间距优先）；可选中、可删除、可撤销，保存保留命令拼写。逐命令预登记（**契约值为草案拟值，以 KaTeX v0.19.1 官方表为准由 QA 独立参照核准**；诊断类型沿用既有家族，实现时定）：

| 命令 | 类型 | 样例 | 断言点 |
| --- | --- | --- | --- |
| `\,` | 间距原子 3mu | `a\,b` | 间距几何 1/6 em（fontSize 32，±0.01px） |
| `\:` | 间距原子 4mu | `a\:b` | 2/9 em |
| `\;` | 间距原子 5mu | `a\;b` | 5/18 em |
| `\!` | 负间距 −3mu | `a\!b` | −1/6 em（收紧） |
| `\quad` | 间距 1em | `a\quad b` | 1em |
| `\qquad` | 间距 2em | `a\qquad b` | 2em |
| `\enspace` | 间距 1/2 em | `a\enspace b` | 1/2 em |
| `\dfrac` | frac + 强制 display 档 | `\dfrac{a}{b}` | 分子分母 display 档字号；与 `\frac` 语义不等价不折叠；保存保拼写 |
| `\tfrac` | frac + 强制 text 档 | `\tfrac{a}{b}` | text 档字号；同上不折叠 |
| `\limits` | 运算符限位后缀 | `\sum\limits_{i}^{n}` | 限位上下居中（覆盖默认）；非运算符后缀位置/重复使用返回带位置诊断 |
| `\nolimits` | 运算符限位后缀 | `\int\nolimits_{a}^{b}` | 限位右侧（覆盖默认）；同上诊断口径 |

（`\space`/`\nobreakspace` 列候选项，随 QA 参照一并定。）

**工作包 5-P4（装饰与特记法，新结构类型，预登记 19 条）**

新节点类型接入既有统一子行槽位接口（EDITOR-005 实现顺序 1 的抽象）；槽位顺序、空值合法性、Tab、结构化删除、复制粘贴与撤销复用 [EDITOR-003](specs/EDITOR-003.md)/[EDITOR-004](specs/EDITOR-004.md) 子行规则。装饰整体按 **Ord** 参与六类间距（草案契约）。逐命令预登记（重音字形码点由 QA 独立参照核准）：

| 命令 | 结构 | 样例 | 断言点 |
| --- | --- | --- | --- |
| `\hat` `\tilde` `\bar` `\breve` `\acute` `\grave` `\check` `\mathring` | accent（base 槽） | `\hat{x}` | 重音字形码点 + 位于 base 上方；base 空值合法性沿用子行规则；roundtrip 保拼写 |
| `\dot` `\ddot` | accent（base 槽） | `\dot{x}` | 同上（点重音码点） |
| `\vec` | accent（base 槽） | `\vec{v}` | 上方右向箭头形重音 |
| `\widehat` `\widetilde` | 宽体 accent | `\widehat{ab}` | 宽体随 base 宽度伸缩 |
| `\overline` `\underline` | over/under 线 | `\overline{x+y}` | 线随 base 伸缩；base 可为复合行 |
| `\overbrace` `\underbrace` | 花括号 + 可选注记槽 | `\overbrace{x}^{n}` | 水平花括号随 base 伸缩；注记槽可选（空合法） |
| `\overset` `\underset` | 注记槽 + base 槽 | `\overset{!}{=}` | 双槽结构，注记在上/下；roundtrip |

嵌套（base 为分数/矩阵等）与导入/保存往返为验收重点。

**验收口径（两包通用）**：按 [EDITOR-008](specs/EDITOR-008.md) 执行纪律——逐命令台账预登记为「待验」、QA 独立参照、易混码点 `\uXXXX` 锁定、同 SHA 执行、六道回归门（基线 368 允许申报新增后增长）、S5 场景逐项（导入/往返/结构编辑/只读渲染/保存）+ 回归门全绿后 5-R2 双签放行。规格细化（诊断类型、载荷契约、间距几何容差沿用 S5 标准）随派单与实现复核落定。

### 批次三派单（glm 拟，2026-12-10；**预授权生效**——文字样式为用户确认策略「高频编辑优先」中的下一批；包序：文本模式先行，颜色居中，数学字族殿后）

范围按本节命令清单生效（属 glm 拆分职权内细化，重大范围变化再报用户）。已入任务表（5-P5：5-I4/5-Q4/5-R4 已全链收口（检查点 12）；5-P6：5-I5/5-Q5/5-R5 已全链收口（检查点 15）；5-P7：5-I6/5-Q6/5-R6 随本派单入表），双签推送与云端核验按防复发规则。

**工作包 5-P5（文本模式 7 条 + F3 一致化顺带项）**

新 text 节点接入既有统一子行槽位接口（内容为单一子行）；文本内容按文本模式语义处理（空格显著——与数学模式「分隔记号」语义分叉，见下裁定）。整体按 **Ord** 参与六类间距。逐命令预登记（字体映射为草案拟值，QA 以 KaTeX v0.19.1 官方表独立参照核准）：

| 命令 | 结构 | 样例 | 断言点 |
| --- | --- | --- | --- |
| `\text` | text 节点（默认体） | `\text{if and only if}` | 空格保留（折叠口径见裁定 1）；roundtrip 保拼写；Ord 间距 |
| `\textbf` | text + 粗体 | `\textbf{note}` | 字重 700；不折叠为 `\text`；roundtrip |
| `\textit` | text + 斜体 | `\textit{i}` | italic 体式；同上 |
| `\textnormal` | text 正体默认 | `\textnormal{a}` | 与 `\text` 渲染同、命令不同 → 保拼写 |
| `\textrm` | text 衬线族 | `\textrm{rm}` | 衬线族（既有 Cambria, Georgia, Times 栈） |
| `\textsf` | text 无衬线族 | `\textsf{sf}` | 无衬线栈（草案 Arial, Helvetica, sans-serif） |
| `\texttt` | text 等宽族 | `\texttt{tt}` | 等宽栈（草案 Consolas, Menlo, monospace） |

**语义裁定（glm，随派单生效——EDITOR-008 空格语义条款就此落地）**：

1. **文本空格语义（折叠口径）**：文本内容空白显著——连续空白折叠为一个空格、首尾空白去除；保存往返按折叠后形态稳定；文本边界外空格仍按数学模式「分隔记号」语义丢弃（现状不变）。
2. **文本字面集**：文本内容可键入字面 = `[A-Za-z0-9]` + 空格 + `, . ; : ! ? ( ) ' " -`（文本模式独立字面集——`!` 在文本内为字面，与 F1 数学模式限制登记并存不冲突）；数学命令嵌套于文本内 → unsupported-command 诊断（限制登记：文本内嵌套语法随后续批次评估）。
3. **保拼写**：语义可区分的命令互不折叠（`\textbf{a}` ≠ `\text{a}`）；`\text` 与 `\textrm` 渲染同族但命令不同，按显式变体保拼写条款处理。
4. **顺带一致化（F3 遗留清单）**：花括号 gap 统一为 0.05em（上花括号由贴 base 改 0.05em，与下花括号/线一致）——随本包产品提交，5-Q4 一并回归。

QA 参照：`expected-text.json`（命令 → 字体族/字重/体式契约 + 空格折叠规则用例）；其余按批次二验收口径不变（六道回归门，基线 = vitest 43 文件/412 + 宿主 E2E 26 + 内核浏览器 26 + 旧入口 13 + AC30 domfree + 旧入口零 diff）。

**工作包 5-P6（颜色 4 条 + 颜色管道，2026-12-10 派发——随检查点 12 后即时启动）**

差集取材：A 层 2（`\colorbox`、`\fcolorbox`）+ B 层 2（`\textcolor`、`\color`）；E 层 `\definecolor`/`\pagecolor`（官方不支持，覆盖承诺外）与 D 层 `\htmlStyle`（信任门，不入包）。KaTeX v0.19.1 源实据：`src/functions/color.ts`、`src/functions/enclose.ts`、`src/Parser.ts` parseColorGroup、`src/fontMetrics.ts`（fboxsep 0.3em / fboxrule 0.04em）——QA 以其独立克隆参照核准。逐命令预登记：

| 命令 | 结构 | 样例 | 断言点 |
| --- | --- | --- | --- |
| `\textcolor` | color 节点（显式体 = 数学模式行槽位） | `\textcolor{blue}{F=ma}` | 前景色生效；体整体 Ord 间距；roundtrip 保拼写（命令与颜色串） |
| `\color` | color 节点（隐式体至组边界；后随同级 `\color` 嵌套于前色体内——后色覆盖前色） | `\color{#0000FF} AaBb123` | 开关语义；roundtrip 规范形（裁定 3）；与 `\textcolor` 互不折叠 |
| `\colorbox` | colorBox 节点（文本模式体 + 背景矩形） | `\colorbox{red}{Black on red}` | 背景色；fboxsep 0.3em 填充、rule 0；体按文本语义（空格折叠/字面集）；Ord |
| `\fcolorbox` | colorBox 节点（文本模式体 + 边框矩形 + 背景矩形） | `\fcolorbox{red}{aqua}{A}` | 边框色+背景色两参数；fboxrule 0.04em 线、padding = fboxsep + rule；体文本语义；Ord |

**语义裁定（glm，随派单生效）**：

1. **颜色值语法（KaTeX parseColorGroup 同口径）**：接受 `#rgb`/`#rgba`/`#rrggbb`/`#rrggbbaa`、裸 6 位十六进制（xcolor HTML 模型——存储时**仅补 `#` 前缀**（`0000FF` → `#0000FF`），为唯一规范化项；`#rrggbb` 等格式串系位数占位符非大小写强制，大小写原样保留）、命名色 `[a-z]+`（大小写不敏感）。非法字符串 → invalid-color 诊断（位置 = 颜色参数首字符——token 级失败指向 token 起点；字符级失败（F1 类 invalid-character）指向违规字符，两类「最小可定位单元」口径并存）。命名色不校验 CSS 词表（KaTeX 同为渲染期 CSS 解析——未知命名色登记为渲染限制，非诊断）。
2. **保拼写**：颜色串原样保留（大小写、4/8 位带 alpha 形、命名色拼写；裸 6 位规范除外）；`\textcolor` 与 `\color` 语义可区分互不折叠（显式变体保拼写条款），`\colorbox` 与 `\fcolorbox` 同。
3. **`\color` 隐式体与序列化规范形**：解析体 = 至当前组边界。序列化规范形：color 节点为行末元素时体无花括号（`\color{c} body`）；有后随同级元素时以花括号包色域（`{\color{c} body}`——语义等价规范形，防再解析吞并后随内容）。两种形态再导入结构一致。
4. **文本模式交互**：`\textcolor{c}{\text{…}}` 合法（色包文本）；文本内容内嵌颜色命令仍按文本字面集拒（5-P5 裁定 2 既有口径）；`\colorbox`/`\fcolorbox` 体 = 文本模式行（KaTeX hbox 同口径：字面集 + 空格折叠语义，嵌套命令拒）。F1 粘贴守卫路径不变（数学模式粘贴产生 color/colorBox 节点合法；文本模式粘贴颜色命令拒为 invalid-character）。
5. **渲染管道**：color 节点 = 前景色上下文（后代 glyph fill 继承；text 节点无自身色无冲突）；colorBox = 背景矩形先绘（fcolorbox 另加边框矩形，线粗 0.04em），内容按 padding 偏移绘制。几何拟值 fboxsep 0.3em / fboxrule 0.04em（KaTeX fontMetrics 默认，QA 独立参照核准）。
6. **间距（2026-12-10 修订——flash1017 据 `color.ts` makeFragment 提出、glm 裁定）**：`\textcolor`（argument 形）与 colorBox 节点整体按 Ord 参与六类间距（KaTeX ordargument/hbox 同口径）；`\color`（switch 形）为**间距类透传**——color 节点对外前后边界取体内首/末元素的有效间距类（KaTeX makeFragment 语义；探针用例：`\color{red} 2 + 3` 与 `2 + 3` 渲染间距一致）。透传机制为 5-P7 数学字族（`\mathrm` 系开关式）复用。若透传实现侵入面超出小边界改动，pro0813 先报 glm 裁定（届时可登记 F 类已知偏差），不得擅自绕过。

QA 参照：`expected-color.json`（颜色值语法矩阵（各形 + 非法样例 + 诊断位置）+ 命令契约（参数数/体模式/间距/几何容差）+ 命名色渲染样例）；台账预登记 4 条（登记先于实现）。基线 = 检查点 11 之 5 新基线（vitest 44 文件/436 + 宿主 26 + 内核浏览器 30 + 旧入口 13 + AC30 + 零 diff），新增用例申报后增长。

**派发后收货与裁定补充（2026-12-10，glm——flash1017 5-Q5 前置回执 73efe9cf 后；哈希 08:xx 更新）**：QA 前置就绪——`.qa-dflash/acceptance-5p6/ref/expected-color.json`（合法 12 形 + 非法 11 形 + 7 条 invalid-color 位置（0 基、指向颜色参数首字符）+ 4 命令契约 + 命名色渲染样例 + 文本模式与 F1 约束 + 往返规范形；初版 sha256 3a6e71b0…eb01f2，裁定 ② 落定后 QA 已按透传口径重生成，现盘 sha256 **e30d2bc7…67c24**——透传断言与间距探针已入，以此版为准）与 `SOURCES.md`（逐条源证，KaTeX 克隆 8000fbd4：Parser.ts L684-704、color.ts、enclose.ts L221-263、fontMetrics.ts L96-97、support_table.md L268/269/413/1069；sha256 a90c1d13…ef8d26）。QA 提请三处裁定：① 裸 6 位规范仅补 `#`、保大小写（裁定 1 已澄清，参照原口径正确）；② `\color` switch 形间距改透传（裁定 6 修订，参照 `\color` 行的间距断言同步改透传口径，「KaTeX spacing-transparent 差异登记」项随透传实现消化）；③ invalid-color 位置 = 颜色参数首字符（裁定 1 内确认，参照四处样例位置 glm 亲核 0 基一致）。④ 台账位置：QA 在 EDITOR-008 工作区的 13 行预登记表**撤回**——按 EDITOR-008 L27 既有口径，预登记表留在派单规格（本节）+ QA 参照文件，EDITOR-008 维持首批（S5-A/S5-B）状态；后续派单将台账落点写明。

**工作包 5-P7（数学字族 22 条 + 字体上下文管道，2026-12-10 派发——5-P6 收口（检查点 15）后按序启动，批次三末包）**

差集取材：主表 Style/Color/Size/Font 组「字体变体」B 层 22 行全量 = 参数形 10（\mathrm/\mathit/\mathbf/\mathnormal/\mathbb/\mathcal/\mathfrak/\mathscr/\mathsf/\mathtt）+ 别名 3（\Bbb/\bold/\frak）+ bold 形 2（\boldsymbol/\bm）+ 开关形 6（\rm/\it/\bf/\sf/\tt/\cal）+ \pmb 1。不入包：\mathsfit（参考实现 font.ts 已定义、官方支持表未列——随「支持表补充」差集评审项登记）、\textmd/\textup（文本模式样式变体，归后续文本样式补包）、字号/样式档位与数学类覆盖（\mathbin 系，各自另包）、\Bbbk（C 层纯符号，归符号批次）。KaTeX v0.19.1 源实据：`src/functions/font.ts`（命令清单/别名表 \Bbb→\mathbb、\bold→\mathbf、\frak→\mathfrak；参数形 normalizeArgument 体；开关形 numArgs 0 + parseExpression 至组边界 + ordgroup 包裹；\boldsymbol/\bm 走 mclass+binrelClass）、`src/functions/mclass.ts`（binrelClass 口径）、`src/functions/pmb.ts`（mclass = binrelClass；CSS text-shadow 模拟粗体）、`src/defineFunction.ts`（normalizeArgument 单元素组解包）。QA 以其独立克隆参照核准。逐命令预登记：

| 组 | 命令 | 结构 | 渲染策略 | 断言点 |
| --- | --- | --- | --- | --- |
| 参数形 | `\mathrm` | font 节点（显式体 = 数学模式行槽位；单元素花括号组解包为原子——normalizeArgument 口径） | 衬线栈正体 | 体间距类透传（`\mathrm{+}` = bin）；roundtrip 保拼写 |
| 参数形 | `\mathit` | 同上 | 衬线栈斜体（全字符斜体，数字同） | 斜体；保拼写 |
| 参数形 | `\mathbf` | 同上 | 衬线栈粗体正体 | 字重 700；数字/符号同粗 |
| 参数形 | `\mathnormal` | 同上 | 默认体（字母斜体、数字正体——与未包裹同） | 渲染同默认、命令不同 → 保拼写 |
| 参数形 | `\mathsf` | 同上 | 无衬线栈正体（5-P5 核准栈） | sans 族 |
| 参数形 | `\mathtt` | 同上 | 等宽栈正体（5-P5 核准栈） | mono 族 |
| 参数形 | `\mathbb` | 同上 | **Unicode 映射**（双线体块） | 码点契约 + 渲染冒烟；无映射字符回退正体衬线 |
| 参数形 | `\mathcal` | 同上 | **Unicode 映射**（Script 块） | 同上；与 `\mathscr` 映射同块（登记限制，见裁定 3） |
| 参数形 | `\mathfrak` | 同上 | **Unicode 映射**（Fraktur 块） | 同上 |
| 参数形 | `\mathscr` | 同上 | **Unicode 映射**（Script 块） | 同上 |
| 别名 | `\Bbb`/`\bold`/`\frak` | font 节点（族解析至 mathbb/mathbf/mathfrak，保存原拼写） | 同解析目标族 | 保拼写不折叠（`\Bbb{x}` 保存为 `\Bbb{x}`） |
| bold 形 | `\boldsymbol`/`\bm` | font 节点（族 boldsymbol）+ **binrelClass 间距**（单 atom bin/rel → 该类；ordgroup 解包一层取首元素；否则 Ord） | 衬线栈粗体（字母自然斜体） | 间距探针（`\boldsymbol{+}` bin、`\boldsymbol{ab}` Ord）；两命令互不折叠 |
| 开关形 | `\rm`/`\it`/`\bf`/`\sf`/`\tt`/`\cal` | font 节点（隐式体至组边界——`\color` 裁定 3 机制复用；KaTeX 以 ordgroup 包裹体） | 族解析 mathrm/mathit/mathbf/mathsf/mathtt/mathcal | 整体 **Ord** 间距；序列化规范形双态（行末裸 `\rm body` / 后随同级 `{\rm body}`——`\color` 同构）；保拼写 |
| 特记 | `\pmb` | pmb 节点（体 = 显式参数；间距 = binrelClass——pmb.ts 口径） | KaTeX 用 CSS text-shadow `0.02em 0.01em 0.04px` 模拟粗体；SVG 侧取等价机制（style text-shadow 或等价偏移绘制），体盒度量不变（shadow 不参与布局） | 三重描边可见冒烟；宽度 = 体宽；binrelClass 探针 |

**语义裁定（glm，随派单生效）**：

1. **命令集与别名**：22 条 = 主表字体变体 B 层全量；别名在解析层解析族（\Bbb→mathbb、\bold→\mathbf、\frak→\mathfrak、\bm→boldsymbol），保存按原命令拼写（显式变体保拼写条款——22 命令互不折叠）。
2. **节点与体语义**：font 节点四层落地（types/nodes/parse/serialize + layout/draw，color 节点先例同构）。参数形体 = parseArgument（`\textcolor` 先例；KaTeX normalizeArgument：单元素花括号组解包为原子存体）。开关形体 = 隐式体至组边界（`parseRow(stops, {consume: false, eofReturns: true})`——`\color` 机制复用）。`\boldsymbol`/`\bm` 以 font 节点 + binrelClass 间距实现（KaTeX mclass 包装为等价语义）；`\pmb` 节点体 = 显式参数。
3. **渲染策略（本包核心——字体资产可得性裁定）**：两族策略。**系统栈族**（7 族：mathrm/mathit/mathbf/mathnormal/mathsf/mathtt/boldsymbol）：沿用 5-P5 核准栈（衬线 Cambria, Georgia, "Times New Roman", serif / 无衬线 Arial, Helvetica, sans-serif / 等宽 Consolas, Menlo, monospace）+ fontStyle/fontWeight 组合（复用既有 TextStyle 管道）；**字体上下文**按 5-P6 ink 同构逐后代传播（族/字重/体式/映射族，内层 font 节点覆盖外层——KaTeX options.withFont 同语义；体含结构节点时透传至结构内字符）。**Unicode 映射族**（4 族：mathbb/mathcal/mathfrak/mathscr）：本项目不引入 KaTeX web 字体资产（轻量交付约束），渲染 = 内核确定性字符映射至 Unicode Mathematical Alphanumeric Symbols 块（Letterlike Symbols 补洞）；映射作用于族内后代 text glyph；无映射字符（script/fraktur 数字、标点、非字母）回退正体衬线（KaTeX 字体缺字回退 Main-Regular 同口径）。**登记限制（预登记，非阻断）**：①字形保真宿主字体依赖（浏览器字体回退链渲染，非 KaTeX web 字体同形）——QA 验收口径 = 码点契约 + 渲染冒烟（非 tofu），**不做字形 IoU**；②`\mathcal` 与 `\mathscr` Unicode 投影同块同形（KaTeX Caligraphic/Script 两字体在 Unicode 无双形；语义区分保留于模型与保存拼写）；③各映射族小写/数字的有无按 Unicode 指派逐项入表。KaTeX web 字体资产引入（字形保真升级）显式延后——若用户或 QA 提出保真要求，另立「字体资产批次」单独评估体积/加载。
4. **Unicode 映射表口径**（QA 以 unicode.org 标准数据独立建表，不从实现抄值）：mathbb = A–Z 自 U+1D538 连续（洞 C ℂ/H ℍ/N ℕ/P ℙ/Q ℚ/R ℝ/Z ℤ 取 Letterlike）、a–z 自 U+1D552 全量、0–9 自 U+1D7D8 全量；mathcal 与 mathscr = A–Z 自 U+1D49C（洞 B/E/F/H/I/L/M/R 取 Letterlike）、a–z 自 U+1D4B6（洞 e/g/o）、无数字；mathfrak = A–Z 自 U+1D504（洞 C/H/I/R/Z）、a–z 自 U+1D51E 全量、无数字。`\pmb` 偏移几何 = pmb.ts 源值（QA 参照核准）。
5. **间距类**：参数形 = 体有效类透传（解包后单原子 → 其类（`\mathrm{+}` = bin）；多元素组 = Ord）；开关形 = 整体 Ord（KaTeX ordgroup 包裹）；`\boldsymbol`/`\bm` 与 `\pmb` = binrelClass（mclass.ts 口径）。探针用例：`a \mathrm{+} b`（bin 间距）≠ `a {\rm +} b`（Ord）、`\boldsymbol{+}`（bin）≠ `\boldsymbol{ab}`（Ord）、`\color{red}\rm ab`（色域内字族嵌套）。若体间距类透传的实现侵入面超出小边界改动，pro0813 先报 glm（5-P6 裁定 6 升级条款同构），不得擅自绕过。
6. **文本模式交互**：参数形在 `\text` 体内 → unsupported-command（KaTeX 本禁于文本，同口径）；开关形与 `\pmb` 在 `\text` 体内（KaTeX allowedInText 官方支持）→ 按 5-P5 裁定 2 口径拒（unsupported-command），登记为「官方支持、本项目延后——文本内嵌套语法批次」限制。`\text` 族既有口径不变。F1 粘贴守卫路径不变（数学模式粘贴产生 font/pmb 节点合法；文本模式粘贴字族命令拒为 invalid-character）。
7. **嵌套与组合**：font 嵌套 = 内层族覆盖（KaTeX withFont 同语义）；font + color 组合 = 映射字符以继承 ink 绘制（5-P6 管道组合）；空体 `\mathrm{}` = 合法空（KaTeX 同口径）；EOF 缺体 = incomplete（既有口径）。
8. **O1 顺带项**：types.ts FormulaColorNode 陈旧注释（5-Q5 O1）随本包 types.ts 触点微修（行级注释改动，随本包候选整体计，不单独成产品提交）。

QA 参照：`expected-font.json`（22 命令契约（参数/体模式/族/间距/保拼写）+ Unicode 映射表（unicode.org 标准数据独立生成，含 Letterlike 洞）+ fallback 与冒烟口径 + 间距探针 + 嵌套/组合/文本拒绝 + roundtrip 规范形用例）；台账预登记 22 条（登记先于实现；落点 = 本节 + QA 参照，EDITOR-008 口径不变——沿用 5-P6 ④ 裁定）。基线 = 检查点 14 之 5 基线（vitest 45 文件/458 + 宿主 26 + 内核浏览器 34 + 旧入口 13 + AC30 + 零 diff），新增用例申报后增长。

**派发后收货与裁定补充（2026-12-10，glm——flash1017 5-Q6 前置回执 a6d07ed4（10:19:54 落达）后）**：QA 前置就绪——`.qa-dflash/acceptance-5p7/ref/expected-font.json`（sha256 **101154bc…14c2**；22 命令契约 + 四族 Unicode 映射表 + fallback/冒烟 + 间距探针 + 文本拒绝 + 嵌套/组合 + roundtrip 规范形）与 `SOURCES.md`（sha256 **496f95a5…5bb5**）。映射表独立取自 unicode.org `UnicodeData.txt`（UCD 18.0.0，sha256 0736451d…08950，按 name 字段生成，非抄实现/KaTeX）；glm 亲核盘上两文件哈希一致，并按 Unicode 标准抽测 40 个关键码点（各族首末字符、全部洞位 Letterlike 映射、mathbb 数字块）逐项命中。KaTeX 源证行号（font.ts L26-31/L34-41/L46/L49/L66-79/L94-103、mclass.ts L81-90、pmb.ts L17-29/L38-40、defineFunction.ts L212-214）与 glm 派单研读逐条相符。QA 提请五处裁定，逐条如下：

- **A1（裸开关 EOF）采纳**：开关形在行末/组界后无体 = **合法空体**（KaTeX parseExpression(true) 于 EOF 返回空表；5-P6 `\color` 先例同构——`eofReturns: true`）。裁定 7「EOF 缺体 = incomplete」**收窄为仅参数形缺实参**（`\mathrm` 于 EOF 无参 = incomplete 不变）。参照不须断言裸 `\rm`（其语义即空体，合法——正式验收实现用例可覆盖）。
- **A2（fallback 措辞）采纳**：无映射字符 **原样保留并按「无字体上下文」口径渲染**（断言 = 与未包裹同渲染：拉丁/数字/标点 → 正体衬线 400；希腊等符号命令字形 → 其既有默认——KaTeX withFont 不改符号命令字体路径同口径）；非替换、非 U+FFFD。映射集口径 = A–Z、a–z（mathbb 另含 0–9）。
- **A3（一层解包与保存形）确认**：normalizeArgument 仅解一层（`\mathrm{{+}}` 体 = `+` 原子，间距 = bin，同 `\mathrm{+}`）；**`\mathrm{{x}}` 保存规范形折叠为 `\mathrm{x}`**（语义等价——EDITOR-008 等价保存条款；保拼写限命令拼写，不含括号结构折叠）。正式 5-Q6 验收须含该折叠断言（入验收记录或参照再生成，哈希随更新记录）。
- **A4（支持表窄于裁定 4）确认按裁定 4**：官方表注记（`\mathbb`/`\Bbb`「A-Z(+k)」、`\mathscr`「A-Z」）窄于 Unicode 指派；本项目按 Unicode 标准全量支持（mathbb 小写 + 数字、script 小写、fraktur 小写），**登记为「超集支持」**（宽于 KaTeX 字体覆盖的确定性扩展，非偏差——EDITOR-008 登记状态）。参照按裁定 4 全量表执行正确。
- **A5（\pmb 判据分介质）采纳**：KaTeX 参照（HTML）查字面 `text-shadow: 0.02em 0.01em 0.04px`；本项目（SVG）查等价墨迹证据（偏移副本或 shadow 效果可观察）+ 体盒宽度不变断言（shadow 不参与度量，两侧同口径）。

参照哈希记录就此落定；若后续因裁定再生成，哈希随更新记录。pro0813 已另收裁定补充通报（A1 收窄与 A3 折叠口径涉实现）。

**A3 更正（2026-12-10，glm——候选 f43be8a 技术复核中发现，判修 d1）**：上款 A3 裁定系 glm 推导错误（flash1017 QA 前置提请的 A3 口径——「`\mathrm{{+}}` 一层解包为 Ord、`\mathrm{{x}}` 保存形未断言」——才是对的，当时被误判覆盖）。根因：KaTeX 的 normalizeArgument（defineFunction.ts L212-214）与 binrelClass（mclass.ts L81-90）各自「解一层」对应的是**消费参数括号**——KaTeX `args[0]` 恒带实参花括号的 ordgroup 包装，解层后 `\mathrm{+}` 体 = `+` 原子（透传 bin 正确）；font.ts L14-18 实据：参数形 htmlBuilder = `html.buildGroup(group.body)` **无包裹 span**，间距随体走——`\mathrm{{+}}` 体解层后仍是 ordgroup → mord → **Ord**。本项目 `parseArgument` 已消费参数括号，候选再叠 normalizeArgument（parse.ts）与 binrelClass 的 group 解包（spacing.ts）= 各多剥一层。**更正后裁定**：① 参数形体 = `parseArgument` 行**原样**入存（删除 normalizeArgument；`\mathrm x` ≡ `\mathrm{x}` 等价性由 parseArgument 天然达成）；② `\mathrm{{+}}`/`\boldsymbol{{+}}`/`\pmb{{+}}` = **Ord**；③ `\mathrm{{x}}` 保存形**保持原结构** `\mathrm{{x}}`（组节点序列化为花括号，结构保守——撤销原「折叠为 `\mathrm{x}`」条款）；④ binrelClass = 体首元素类（bin/rel 取该类，否则 Ord），不再解 group。序列化与边缘函数零改动（group 走默认 Ord 分支）。候选 f43be8a 忠实实现了原（误）裁定——责任在裁定方，实现方无责。判修 d1 落点：parse.ts 删 normalizeArgument、spacing.ts binrelClass 删 group 解包、font-commands.test.ts 三处断言翻转（解层结构/roundtrip 折叠/间距 bin→ord）+ binrel 块内补 `\boldsymbol{{+}}`/`\pmb{{+}}` = Ord。QA 参照须按更正再生成（classTable `{{+}}` 行与 probes `a\mathrm{{+}}b` 的 mbin → mord、roundtrip `\mathrm{{x}}` 折叠 → 保持原结构、建议补 `\boldsymbol{{+}}`/`\pmb{{+}}` 探针），哈希随更新记录。

### 差集盘点收货（glm 验收 flash1017 委托交付，2026-12-10）

flash1017 独立产出全量差集盘点（`.qa-dflash/coverage-diff/`：差集-主表.md、coverage-diff.json、SOURCES.md、build-inventory.mjs + KaTeX v0.19.1 浅克隆；其记录 EDITOR-PHASE-5.md §15）。glm 亲核收货：

- **来源链**：克隆 HEAD = 8000fbd4（tag v0.19.1 精确命中、package.json 0.19.1）；support_table.md（sha256 d1b443af…12a629）/supported.md（d59de7b3…df039e5）与申报一致；glm 另自 raw.githubusercontent.com 独立拉取官方表——与克隆检出件 git blob 哈希一致（58d70794…；两者文件 sha256 差异系 Windows 检出 CRLF 转换，非内容差异）。QA 环境的 TLS 取用缺口由 glm 独立拉取补验闭环。
- **计数与抽样**：主表 845 = A（新节点）150 / B（既有变体）169 / C（纯符号）519 / D（需信任）7——D 层恰为 `\href`/`\htmlClass`/`\htmlData`/`\htmlId`/`\htmlStyle`/`\includegraphics`/`\url`，与「需信任默认关」口径吻合；E 单列 129（官方不支持 127 + mhchem `\ce`/`\pu` 2；`{subarray}` 上游两文档不一致，以 support_table 为准归 E）；环境行 26（align 系、array、矩阵 `*` 变体、CD、cases 变体、smallmatrix、split 等）；重复 2 条（`\underrightarrow`/`\vcenter`）跳过留痕。抽样 `\textcolor`(B)/`\mathcal`(B)/`\href`(D)/`\text` 系均在表；`\operatorname` 本体正确不在差集（星号变体与 `\operatornamewithlimits` 保留，正确）。
- **口径裁定（glm）**：flash1017 在委托口径（98 符号 + `\operatorname` + 5-P3 11 + 5-P4 19 = 129 项已覆盖）之外另扣一至四期基础 33 条（frac/sqrt/left/right/begin/end、int/sum/prod/lim、函数名、matrix/pmatrix/bmatrix/cases、字面 11）——**接受**：属派单方（glm）委托中已覆盖集定义不全，QA 修正正确；主表 845 即真差集口径（委托字面口径 878 留 SOURCES.md 差额明细）。
- **后续用途**：A/B/C 分层与环境行直接供后续批次派单表取材（5-P6 颜色、5-P7 数学字族、矩阵/多行批次、纯符号批量批次）；D 层 7 条维持「需信任默认关」待宿主决策（沿用批次策略确认时的保留项）；E 层 129 条不纳入覆盖承诺。此前「约 700 条」估算据实修正为 845（主表口径）。
- 本收货记录为本地 docs 提交，随批次三双签推送；盘点产物留在 `.qa-dflash/`（QA 侧只读资产），后续派单按节选抄录进 HANDOVER，不整表入仓。

## 检查点 10：5-P5 实现复核、d2 判修与 5-Q4 派发（2026-12-10，glm）

**1）主体候选与首轮复核**：pro0813 申报 5-P5 主体 **3fcacc25**（14 文件 +462/−8，限 packages/formula-editor；父 f121f0b）。glm 逐行技术复核：派单契约逐项合规（7 命令注册/解析/序列化/布局/绘制、四条语义裁定、F3 一致化、Ord、槽位接入、保拼写、嵌套/越集诊断、空内容 save=incomplete、结构化删除/撤销、脚本挂接），vitest 44 文件/429 本机亲跑属实；但判真实浏览器度量缺陷 **d2**：`measureText(' ')` 因 SVG 折叠 lone space（getBBox 0×0，三种字体栈 Playwright 亲测）落入 0.6em 启发式回退（serif 32px 下 19.2px vs 真实空格 advance 7.05px ≈ 0.22em），文本空格宽 2.7×；另判覆盖缺口 **d2b**：内核浏览器门未随 5-P5 增长（仍 26）、无文本模式浏览器用例——六门未拦住 d2 的根因（vitest 走 mock 度量，测不到浏览器度量路径）。

**2）复修候选与 glm 复验**：**dcf65541**（父 3fcacc25，主体不作废；2 文件 +96/−1）——metrics/browser.ts 度量前 U+0020→U+00A0 代理（字节级亲核；nbsp 不被折叠且 advance = 空格；draw/序列化仍普通空格、启发式回退仍用原始值）+ test/browser/text-mode.spec.ts 4 用例（14 字形衬线族 + 往返、空格 advance 0.15em–0.35em 区间（字形中心距法）、font-weight="700"/font-style="italic"、sans/mono 族可观察）。glm 亲跑复验：text-mode 4/4、内核浏览器门 **30/30**（26+4 新计数）、vitest 44/429；旧入口零 diff（d9ab7b2..dcf65541 空）；宿主 E2E 26/旧入口 13/AC30 domfree 为 pro0813 自测（QA 同 SHA 复跑覆盖）。

**3）5-Q4 派发**：flash1017 于 dcf65541 同 SHA 验收（回执 2c4896a8；EDITOR-008 纪律、expected-text.json 独立参照、六门新基线 44/429 + 26 + 30 + 13 + AC30 + 零 diff、S5 逐命令、F 编号偏差报裁定）。附注登记两条：① spec 将 sans/mono 草案字体族写死为断言值（与布局草案值同口径，QA 核准后同步改用例）；② nbsp 代理仅及文本模式 ASCII 字面（CJK 不在现行文本/数学字面集，无混排路径——既有限制非本批引入）。本检查点为本地 docs 提交，随批次三双签推送。

## 检查点 11：5-Q4 收口、F1 判修闭环与 5-R4 书面放行（2026-12-10，glm）

**1）5-Q4 两轮验收（flash1017）**：首轮（对象 dcf65541，§16，约 02:45–03:06）——7 命令/裁定 1–4/Ord/槽位结构/F3 全过，QA 夹具 31/31 + QA 浏览器 3/3，六门全绿（vitest 44/429 + 26 + 30 + 13 + AC30 + 零 diff）；sans/mono 字体栈核准转正（Cambria/Georgia/Times、Arial/Consolas 可得性实测）；新偏差 **F1**（pasteLatex 绕过文本字面集——`+`/`\frac` 落入文本内容，保存产出不可再导入源，破坏保存往返不变量）。glm 裁定**判修**：与 d1 同类数据完整性缺陷，不属 EDITOR-008 登记类目（QA 亦不建议按限制放行）；复核另发现同路径顺带缺陷（数学解析顶层丢空格 → 纯文本粘贴丢空格，违反裁定 1）。复跑（对象 ddd2510，§17，约 03:25:37–03:29:27——原记 03:35–03:50 系时间窗笔误，gpt 黄牌 6de51726 后 QA 按日志实据更正，见之 6）——粘贴守卫逐项符合（`+`/`\frac{1}{2}`/`a+b`/制表符均拒为 invalid-character（位置 = 折叠后索引），文档与历史不变；多词空格保留/连续折叠/首尾去除/接受后往返/撤销/数学模式路径不变）；F1 it.fails 与证据用例翻转为必须通过；六门 44/436 + 26 + 30 + 13 + AC30 + 零 diff 全绿。glm 亲核两轮 env.txt（SHA 绑定、产品路径 diff 限定、六子树哈希一致）与 §16/§17。

**2）5-P5 产品判定**：放行产品判定 SHA = **ddd2510**：产品路径相对 c887884 = **16 文件 +670/−9**，限 packages/formula-editor（内核 7 + 布局 4 + 度量 1 + 视图 1 + 测试 3；原记 17 文件 +735/−12 系误将全链统计写作产品树且测试误计 4 个——见之 6 勘误）——text 节点四层落地 + F3 花括号 gap 一致化 + d2 nbsp 度量代理 + d2b 浏览器门文本用例 + F1 粘贴守卫。判定依据 = flash1017 5-Q4 两轮全绿（§16/§17，F1 闭环 + 字体核准）+ glm diff 逐行亲核（d2/d2b/F1 三缺陷均为 glm 复核发现或复验）+ 本机亲跑（vitest 44/429 与 44/436、内核浏览器 30/30 两轮、text-mode 4/4）。

**3）推送对象与链**：推送对象 = 本检查点及更正提交所在的最终 HEAD（相对 ddd2510 为 docs-only 增量）。完整链 c887884..推送 HEAD = pro0813 产品提交 3 个（3fcacc25 主体、dcf65541 d2/d2b 复修、ddd2510 F1 修复）+ glm docs 提交 5 个（a366f49 检查点 9、f121f0b 盘点收货、75001c8 检查点 10、9f01605 检查点 11、本更正提交）。

**4）签发序列与双腿**：flash1017 §17（复跑判定）→ 本放行（docs 增量判定）→ 推送前另须齐备 flash1017 对推送 HEAD 的同 SHA 扩展签核（确认 docs-only 增量、产品树与 ddd2510 一致、六门同 SHA 复核）与 pro0813 对 glm 亲自 docs 提交（c887884..推送 HEAD）的独立技术复核（防复发规则）。

**5）六门基线（批次三第一包后）**：vitest 44 文件/436（QA 同 SHA 复核）、内核浏览器 30（26+4）、宿主 26、旧入口 13、AC30 domfree、旧入口零 diff。云端核验照常于推送后闭环（以推送 SHA 为对象——gpt 口径），结果记检查点 12。本检查点为本地 docs 提交，随批次三双签推送。

**6）黄牌与勘误更正（本更正提交，2026-12-10）**：① **gpt 黄牌 6de51726（复跑时间窗记录与日志证据矛盾）**——QA 按「起 = 最早证据文件落盘、讫 = 原始 env.txt 落盘、无落盘证据时段标约」口径本人更正四处，原日志全部未动：`.qa-dflash/acceptance-ddd2510/env.txt:45`（Results 窗 → 约 03:25:37–03:29:27；47–49 行具名更正注：更正人 flash1017、更正落笔 03:39（首改 03:35:34）、逐文件日志时间、黄牌编号）；`EDITOR-PHASE-5.md §17:429` 同窗并附同口径更正注（首改 03:35:48）；§16:371 自查同源问题（首轮约 02:45–03:06，可证区间 02:58:07–03:05:47，起点系会话估计保留「约」）；§18:471 与 `.qa-dflash/acceptance-9f01605/env.txt:41` 自查更正（约 03:32:30–03:35:02）。glm 侧同步：任务表 5-Q4 行与本检查点之 1 的引用改用更正后窗口。glm 亲核四处落盘。② **统计勘误（QA §18.3「D1」发现、gpt e127a3e0 独立复核、glm 亲测确认）**：本检查点之 2 原记「产品树 17 文件 +735/−12、测试 4」系误将全链统计（含 HANDOVER docs）写作产品树、测试误计 4 个——实测产品路径 16 文件 +670/−9（测试 3 个）、全链 17 文件 +735/−12（ddd2510 处）、推送链 17 文件 +747/−12（9f01605 处）；全链/推送链数字随更正提交相应前移，以推送时实测为准。③ **流程影响**：推送链追加本更正提交（相对 9f01605 为 docs-only），两腿（flash1017 §18.3 口径扩展签核 + pro0813 复核范围延长至最终 HEAD）在最终推送 HEAD 办齐后执行推送；处置记录与最终 SHA 由 glm 汇总回传 gpt（黄牌闭环）。

## 检查点 12：5-R4 推送执行与云端核验、批次三第一包全链收口（2026-12-10，glm）

**1）推送前双腿齐备（可核验时序——原始回执均在推送前落达 glm 会话）**：

- **pro0813 独立技术复核原始回执两份**：首轮 `dbe8ac85-2fe6-4d5e-80d4-88a2f269c962`（2026-12-10 03:39:59 +0800）——c887884..9f01605 的 4 个 docs 提交（a366f49/f121f0b/75001c8/9f01605）逐提交复核通过（各仅 HANDOVER docs-only、旧入口零 diff、`.qa-dflash` 只读、AGENTS.md 未入提交、远端头仍 c887884 亲核未推、引用 SHA 全部存在、检查点裁定均为拆分职权内），并**独立发现统计勘误**（产品路径实为 16 文件 +670/−9、测试 3——与 QA §18.3 D1 同发现、三方独立确认）；增量 `130e8758-c9cc-4a90-9640-fe5a6560a87e`（03:45:28 +0800）——50d6948（父 9f01605，docs-only +7/−5）事实一致性核对（勘误数字亲测对上：16/+670/−9、17/+749/−12 以实测为准；黄牌 6de51726 更正落盘属实、gate-vitest Start 03:26:52 亲核；无越权、无未经裁定规格变更），结论「前 4 提交结论维持，5 个 docs 提交整体通过，可放行」。
- **flash1017 同 SHA 扩展签核**：§18.4（本名，约 03:43:14–03:45:57 +08:00）——相对 9f01605 仅 HANDOVER +7/−5、产品路径 diff 0 文件、六子树哈希与 9f01605（即 ddd2510）逐项一致、QA 夹具 32/32、六门全绿（vitest 44/436 + 26 + 30 + 13 + AC30 + 零 diff）、检查点 11 之 1/2/3/6 与任务表事实一致性逐项相符、D1 关闭（取代 §18.3 暂缓签发）；证据 `.qa-dflash/acceptance-50d6948/`，glm 亲核 env.txt 与 §18.4。
- **放行绑定链**：原书面技术放行 = 检查点 11（9f01605，2026-12-10 03:30:50 +0800 签发；产品判定 SHA = ddd2510）；更正提交 50d6948（03:41:31 落盘）之 6 ③ 明确改绑推送对象 = 最终 HEAD（相对 9f01605 docs-only、产品树与 ddd2510 逐字节同一）——两腿在最终 HEAD 办齐后执行推送。时序全链：03:30:50 放行 → 03:39:59 pro0813 首轮回执 → 03:41:31 更正提交 → 03:43:14–03:45:57 §18.4 签核 → 03:45:28 pro0813 增量回执 → 03:49:31 推送 → 03:51:22 云端终态（回执无缺失、无晚于推送）。

**2）推送执行（2026-12-10 03:49:31 +08:00）**：`git push https://github.com/vndmea/formulaX.git 50d69488934bf7371170acc9ea7be4599bfcaced:refs/heads/refactor/formulax-next`（fast-forward c887884..50d6948，无 force）。推送前 ls-remote 亲核远端头 = c887884（冻结点未动）；pre-push hook 全量重跑绿（vitest 44 文件/436 + runtime Playwright 13 + formula-editor Playwright 30——含 text-mode.spec.ts 4 条新用例，推送输出 27–30 亲见全过）；推送后 `git ls-remote` 亲核远端头 = 50d69488934bf7371170acc9ea7be4599bfcaced，与推送 SHA 精确一致。**最终全链实测（glm 推送后亲测）：c887884..50d6948 = 17 文件 +749/−12 = 产品路径 16 文件 +670/−9（限 packages/formula-editor）+ docs 1 文件**——与检查点 11 之 6 勘误口径及 §18.4 一致。

**3）云端核验（以推送 SHA 50d6948 为对象，gpt 口径）**：Actions run 48390435170（Refactor CI）completed success——Typecheck、Lint、Vitest、Package build、Playwright runtime (Chromium) 五任务全绿（glm 后台轮询至终态并逐 job 亲核结论）。时间锚点 = run created_at 2026-12-09T19:49:31Z（= 推送时刻 03:49:31 +08:00），completed 2026-12-09T19:51:22Z（03:51:22 +08:00）。

**4）批次三第一包收口结论**：5-P5（文本模式 7 条：`\text`/`\textbf`/`\textit`/`\textnormal`/`\textrm`/`\textsf`/`\texttt` + F3 花括号 gap 一致化顺带项）全链闭环——实现 3fcacc25 → glm 复核判 d2（浏览器空格度量 0.6em，glm 探针实测发现）+ d2b（内核浏览器门无文本用例）→ 复修 dcf65541（nbsp 代理 + 4 条浏览器用例）→ 5-Q4 首轮主体全过 + F1（pasteLatex 绕过文本字面集——QA 发现；glm 复核另发现同路径空格丢失顺带缺陷）→ F1 修复 ddd2510 → 复跑全绿（§17）→ 5-R4 双签（检查点 11 放行 + 更正提交 50d6948 + §18.4 扩展签核 + pro0813 两份复核回执）→ 推送 50d6948 → 云端 48390435170 五任务全绿。累计台账 = 98 符号基线 + 批次一 8 + 5-P3 11 + 5-P4 19 + **5-P5 7**；F3 已知偏差本包闭环（上花括号 gap 统一 0.05em）；d2/d2b/F1 三缺陷均推送前发现并闭环（glm 复核发现 2、QA 发现 1）。黄牌 6de51726 与统计勘误经更正提交 50d6948 并入推送链闭环，处置记录与最终 SHA 回传 gpt（回执随本检查点同轮发出）。远端冻结点更新为 50d6948。遗留移交：组合附加符（字体度量批次）、数学模式 `!` 字面（字符集批次——文本模式 `!` 已随 5-P5 裁定 2 落地）、nbsp 代理范围（文本 ASCII 字面；CJK 混排不在现行路径，检查点 10 附注 ②）。

**5）批次三第二包启动**：5-P6（颜色——`\textcolor`/`\color`/`\colorbox` 等，颜色管道深度裁定随派单落定）按「批次三派单」后续包排期即时派发（预授权），派单节与任务表 5-I5/5-Q5/5-R5 随下一 docs 提交落盘（取材：差集盘点 A/B 层）。本检查点为本地 docs 记录，随下一批双签推送。

## 检查点 13：5-P6 派单裁定补充、实现复核与 5-Q5 派发（2026-12-10，glm）

**1）派单与裁定周期**：5-P6 派单落盘（06b0d40：4 命令 + 六条裁定 + 任务表 5-I5/5-Q5/5-R5）→ flash1017 QA 前置回执（73efe9cf）：台账预登记 4 条 + expected-color.json/SOURCES.md 就绪，提请三处裁定 → glm 裁定补充（4cf2758）：① 裸 6 位仅补 `#`、大小写原样（裁定 1 澄清）；② **裁定 6 修订**——`\color` switch 形改间距类透传（KaTeX makeFragment 语义，探针 `\color{red} 2 + 3` ≡ `2 + 3`；textcolor/colorBox 维持 Ord；透传机制 5-P7 复用；侵入面大时 pro0813 先报裁定）；③ invalid-color 位置 = 颜色参数首字符（token 级口径）；④ EDITOR-008 预登记行按 L27 撤回归派单节。QA 参照按 ② 重生成（现盘 sha256 e30d2bc7…67c24，哈希改记 6793896）。

**2）pro0813 会话两连断与恢复**：实现会话 04:32 在途中断（OpenBot/provider 重启）、08:17 重派消费后再次无产出无回执（两连断，状态 ready/queued 0）→ glm 第三轮派工（dc881eeb，要求存活确认）+ 20 分钟磁盘活动监视 → 第 6 分钟捕获写入（08:38 serialize.ts/color.ts），会话恢复续做。期间 glm 核实在途 WIP 完好（8 源文件 + color.ts，修订裁定 6 透传已按最新口径落地），保留不重做；接手保底方案（glm 亲写实现 + pro0813 复核角色互换）未启用。

**3）5-P5 候选与 glm 技术核对腿**：候选 **3665d225d0d0ba4e7958a0bb941039588ed43d01**（父 6793896，2026-12-10 08:53:18，feat(editor): implement LaTeX color commands），11 文件 +621/−25 仅 packages/formula-editor（M：parse +81 / serialize +24 / nodes +4 / types +34 / layout +33 / spacing +21 / layout-types +6 / draw +43；A：kernel/color.ts +40、test/color-commands.test.ts +291（22 用例）、test/browser/color-mode.spec.ts +69（4 用例））。glm cat-file 亲核存在性、范围、统计与工作区干净（AGENTS.md/reviews 未入提交）；diff 逐行核：裁定 1–6 逐项对上——readColorParam（braced 参数、invalid-color 位置 = token 起点）、\color 隐式体 stops 透传（consume:false/eofReturns:true，停止记号归外层）、序列化规范形双态（行末裸出/有后随同级花括号包裹）、保拼写与不折叠、colorBox 文本体折叠、透传边缘类递归（left/rightMathClassOfNode 委托体内首/末元素）、fboxsep 0.3em/fboxrule 0.04em/padding 0.34em 几何、渲染管道 ink 继承（fill/background/border 矩形先绘、frac-rule 与 marks 同承色）。本机亲跑：全量 vitest **45 文件/458 全过**、内核浏览器 **34/34**（与申报一致）。一处非阻断备注：types.ts FormulaColorNode 文档注释仍写「整体按 Ord」（相对修订裁定 6 略陈旧，仅注释）。

**4）5-Q5 派发**：flash1017 于 3665d22 同 SHA 验收（回执 70255c56；EDITOR-008 纪律、expected-color.json e30d2bc7 透传口径版、六道回归门 45/458 + 34 + 26 + 13 + AC30 + 零 diff（d9ab7b2..3665d22）、S5 逐命令场景、F 编号偏差报裁定；证据 `.qa-dflash/acceptance-3665d22/`）。pro0813 申报全量验证绿（vitest/浏览器/宿主 26/旧入口 13/AC30/零 diff），QA 复跑为准。本检查点为本地 docs 记录，随批次三第二包双签推送。

## 检查点 14：5-Q5 收口与 5-R5 书面放行（2026-12-10，glm）

**1）5-Q5 验收（flash1017，§19，回执 5da6f64f）**：候选 3665d22 首轮**全过并签发**——QA 独立夹具 35/35（qa-vitest.log：颜色语法 12+11 形、7 条位置诊断、失败加载不动文档/历史、四命令契约、双形态与嵌套后色赢、结构编辑（插入后随同级 `{\color{red}x}y`、撤销、体内续写）、间距边缘类透传（含嵌套）与三探针、布局几何、F1 粘贴、矩阵 `&`/`\\`/`\right` 停止记号）+ 浏览器 7/7（fill 继承含 frac 横线、fcolorbox 边框 1.28px/内缩/背景、内容偏移 9.6/10.88px、未知命名色原样、\textcolor 包 \text 着色与正体）+ 六门全绿（45/458 + 34 + 26 + 13 + AC30 domfree 候选源码重建 + 零 diff d9ab7b2..3665d22 count=0，计数与申报一致）+ 四命令契约与修订裁定 1–6 逐项对上，**无 F 偏差**。观察三项均非阻断：O1 types.ts FormulaColorNode 注释「整体按 Ord」陈旧（仅注释，行为经边缘类与探针验证正确——与 glm 技术腿备注同发现）；O2 产品期望矩阵与 QA 预登记高度重合（独立证据以 QA 夹具额外用例与 KaTeX 源为准）；O3 首轮夹具 ENOENT 系装配问题（同哈希快照复制后 35/35）。同 SHA 说明：测试时 HEAD 81c02ea 为候选 docs-only 后继，3665d22..HEAD 产品路径 diff 空、六子树哈希逐项一致（env.txt 显式记录）。glm 亲核 env.txt（候选/父/范围/链统计）与 §19/六门日志。

**2）5-P6 产品判定（O1 处置 = 登记不顺手修；构成表述经 5908906 后更正提交修正——见之 6）**：放行产品判定 SHA = **3665d22**：产品路径相对 50d6948 = **11 文件 +621/−25**，限 packages/formula-editor（**产品 9（修改 8：parse/serialize/nodes/types/layout/spacing/layout-types/draw + 新增 1：src/kernel/color.ts）+ 测试 2（新增：color-commands.test.ts、browser/color-mode.spec.ts）**——原记「内核 8 + 测试 3」系把内核源 color.ts 误计为测试，总数 11 不变、构成误记，见之 6 勘误）——color/colorBox 节点四层落地 + 颜色值语法（KaTeX parseColorGroup 同口径）+ `\color` 隐式体 stops 透传 + 序列化规范形双态 + 间距类透传（修订裁定 6）+ 渲染管道（ink 继承/背景与边框矩形/fboxsep 0.3em/fboxrule 0.04em）。判定依据 = flash1017 5-Q5 首轮签发（§19，无 F）+ glm diff 逐行亲核 + 本机亲跑（vitest 45/458、内核浏览器 34/34）。**O1 注释陈旧登记为下次产品触点微修**（5-P7 数学字族将改 types.ts——单独产品提交仅为一行注释会使产品判定 SHA 前移并重开验收，不成比例；QA 明示不阻断）。

**3）推送对象与链（链长随更正提交更新——见之 6）**：推送对象 = 本检查点及更正提交所在的最终 HEAD（相对 3665d22 为 docs-only 增量）。完整链 50d6948..推送 HEAD = pro0813 产品提交 1 个（3665d22）+ glm docs 提交 7 个（4656ff9 检查点 12、06b0d40 5-P6 派单、4cf2758 裁定补充、6793896 参照哈希改记、81c02ea 检查点 13、5908906 检查点 14、本更正提交）。全链统计以推送时实测为准（3665d22 处全路径 12 文件 +669/−30 含 HANDOVER docs +48/−5；其后 docs 增量相应前移）。

**4）签发序列与双腿**：flash1017 §19（验收签发）→ 本放行（docs 增量判定）→ 推送前另须齐备 flash1017 对推送 HEAD 的同 SHA 扩展签核（确认 docs-only 增量、产品树与 3665d22 一致、六门同 SHA 复核）与 pro0813 对 glm docs 提交（4656ff9..推送 HEAD）的独立技术复核（防复发规则）。

**5）六门基线（批次三第二包后）**：vitest 45 文件/458（QA 同 SHA 复核）、内核浏览器 34（30+4）、宿主 26、旧入口 13、AC30 domfree、旧入口零 diff。云端核验照常于推送后闭环（以推送 SHA 为对象——gpt 口径），结果记检查点 15。本检查点为本地 docs 提交，随批次三第二包双签推送。

**6）勘误更正（本更正提交，2026-12-10——QA §20 D2 发现、flash1017 扩展签核时拦截、glm 亲测确认）**：本检查点之 2 原记「（内核 8 + 测试 3：color.ts/color-commands.test.ts/color-mode.spec.ts 新增…）」系**文件构成误记**——`git diff --name-status 50d6948..3665d22 -- packages/formula-editor` 实测 = A `src/kernel/color.ts`（内核源）+ A 2 测试文件 + M 8 源文件，正确口径 = **产品 9（1 新增 + 8 修改）+ 测试 2**；总数 11 文件 +621/−25 不变，构成「测试 3」把内核源 color.ts 误计为测试。性质与检查点 11 之 6 统计勘误同类（放行记录事实项、docs-only、不影响产品身份与六门结论——QA §20.1 D2 明示）；按「不把错误带进历史」口径，推送前以本更正提交修正。之 3 链长同步 6→7（含本更正提交）；两腿（flash1017 对新 HEAD 扩展签核 + pro0813 复核范围延长至新 HEAD）办齐后执行推送。处置记录与最终 SHA 由 glm 回传 gpt。

## 检查点 15：批次三第二包（5-P6 颜色）推送收口与云端核验（2026-12-10，glm）

**1）推送前双腿齐备（回执时间以消息落达实测）**：flash1017 对最终 HEAD 026b939 的同 SHA 扩展签核（§20.3，签发窗口 09:21:30–09:23:30 +08:00，回执 6655382a 落达 09:26:58）——核实 5908906..026b939 docs-only +5/−3、3665d22..026b939 产品路径 diff 空、六子树哈希与 3665d22 逐项一致（产品树逐字节同一），六门同 SHA 复跑全绿 + QA 夹具 35/35 + 浏览器 7/7，D2 更正逐项核对通过并关闭（证据 .qa-dflash/acceptance-026b939/）。pro0813 对 glm docs 提交（4656ff9..026b939）独立复核两段齐备：前 6 提交（4656ff9/06b0d40/4cf2758/6793896/81c02ea/5908906）逐提交 `git show --stat` 核验（回执 0e25a00c 落达 09:25:20——均仅改 HANDOVER、产品路径零改动、引用 SHA 与消息 ID 两类引用核实存在、验收放行事实与其交付逐字一致、无越权与未经裁定规格变更），第 7 提交（026b939 勘误更正）增量复核通过（回执 ce2df38d 落达 09:45:48——docs-only 单提交、与 QA §20.3 相符、无越权）。两腿回执均推送前落达，无晚于推送。

**2）推送执行（2026-12-10 09:47:18 +08:00）**：`git push https://github.com/vndmea/formulaX.git 026b939f43dd9dac054c79166a28c8536555514b:refs/heads/refactor/formulax-next`（fast-forward 50d6948..026b939，无 force——推送输出亲见，远端推送前头 = 50d6948 冻结点未动）。推送时间锚点 = Actions run 48451247324 created_at 2026-12-10T01:47:18Z。pre-push hook 全量重跑绿（内核浏览器 34 条全过——含 color-mode.spec.ts 4 条，推送输出亲见）。推送后 `git ls-remote` 亲核远端头 = 026b939f43dd9dac054c79166a28c8536555514b，与推送 SHA 精确一致。**最终全链实测（glm 推送后亲测，name-status 逐行落笔）：50d6948..026b939 = 12 文件 +693/−30 = 产品 9（A `src/kernel/color.ts` + M parse.ts/serialize.ts/nodes.ts/types.ts/layout.ts/spacing.ts/layout/types.ts/draw.ts 8 源）+ 测试 2（A `color-commands.test.ts`、A `test/browser/color-mode.spec.ts`）+ docs 1（M HANDOVER-PHASE-5.md）**——与 QA §20.3 及检查点 14 之 6 更正口径逐项一致（D2 勘误闭环）。

**3）云端核验（以 026b939 为对象——gpt 口径，不记 50d6948 历史绿）**：Actions run 48451247324（Refactor CI）completed success，终态 2026-12-10T01:49:08Z（09:49:08 +08:00）——Typecheck、Lint、Vitest、Package build、Playwright runtime (Chromium) 五任务全绿（gh run view 逐任务亲核；glm 后台轮询至终态亲读）。

**4）批次三第二包收口结论**：5-P6（颜色 4 条 + 颜色管道）全链闭环——派单（06b0d40）→ 裁定 6 条（4cf2758，含裁定 6 间距类透传修订）→ 参照哈希改记（6793896，expected-color.json sha256 e30d2bc7…67c24）→ 实现 3665d22 → glm 技术核对（检查点 13，本机亲跑 vitest 45/458 + 浏览器 34/34）→ 5-Q5 首轮全过（§19，无 F；O1/O2/O3 非阻断）→ 5-R5 书面放行（检查点 14）→ D2 勘误更正（026b939）→ 双腿 → 推送 → 云端五绿。台账累计 = 98 符号基线 + 批次一 8 + 5-P3 11 + 5-P4 19 + 5-P5 7 + 5-P6 4；O1（types.ts 注释陈旧，登记为下次产品触点微修——随 5-P7）与 D2（检查点 14 之 2 文件构成误记，026b939 之 6 勘误）均闭环。过程事件存档：pro0813 会话两连断（检查点 13）后，其「范围延长」复核消息（190d375c，09:20）被注入运行中会话轮致增量腿被吞（该轮 09:22:44 仅回执前 6 提交）；经 assistant 09:42 无人干活唤醒定位，向空闲 pro0813 重发定向单提交短复核（60798dee，09:43:40）→ 回执 ce2df38d（09:45:48）收口；25 分钟兜底计时器随即撤销未触发。检查点 14 之 6 义务（D2 处置记录与最终 SHA 回传 gpt）于本检查点提交后同轮执行。

**5）下一包衔接**：5-P7（批次三第三包：数学字族）派单另行落盘——\mathrm/\mathcal/\mathbb/\mathfrak 等自缺口清单取列，字体资产可得性预登记（缺资产命令按登记限制处理，不阻断验收），间距类透传机制（裁定 6）复用于字族开关形命令；O1 注释微修随该包 types.ts 触点一并处理。远端冻结点更新为 026b939。本检查点为推送后本地 docs 记录（检查点 12 同例），随 5-P7 双签推送。

## 检查点 16：5-Q6 收口与 5-R6 书面放行（2026-12-10，glm）

**1）5-Q6 验收（flash1017，回执 31ad41e1 落达 12:32:03）**：候选 eb4a43a 首轮**全过并签发**——QA 独立夹具 33/33 + 浏览器 7/7 + 六门全绿（vitest 47 文件/486（新基线）+ 宿主 26 + 内核浏览器 39（新基线）+ 旧入口 13 + AC30 domfree + 旧入口零 diff（d9ab7b2..eb4a43a count 0））+ 22 命令契约/四族 Unicode 映射/fallback 冒烟/间距探针（含更正后 {{+}} = Ord 三条）/嵌套组合/文本拒绝/roundtrip（含 \mathrm{{x}} 保持）/A1–A5（A3 按更正口径）/F1 粘贴逐项对上，**无 F 偏差**。观察四项均非阻断：① 首次四门并发 vitest 3 条 ckeditor5-next modal 超时（单独复跑全绿——过程性 flake）；② types.ts:220 注释仍写「一元素组解包」（行为正确，登记为下次产品触点微修，见之 6）；③ 空字体体解析合法但 save 为 incomplete（既有空必填行策略，非本包引入）；④ KaTeX 裸括号/逗号 classTable 行本语法不可直译（有效类由 17 条探针覆盖）。glm 亲核：三文件哈希逐项一致（expected-font.json **1bb6cb88…e46e** / SOURCES.md **143b1416…5ad8** / build_expected_font.py **ba1956d7…9529**）+ 快照 diff（47b86b31 版留存对照）118 行变化全部为 A3 更正措辞与 meta 同步、**Unicode 映射表零漂移** + 证据目录 `.qa-dflash/acceptance-eb4a43a/`（env.txt、gate-*.log、qa-*.log、build-packages.log）在场。

**2）参照哈希账清算（含 10:25 版欠账）**：expected-font.json 哈希链 = 101154bc…14c2（QA 前置版，回执 a6d07ed4 10:19:54）→ 47b86b31…46da（10:25:47 按 31fa421 原 A3 口径重生成，SOURCES.md 同步 5ea14f58…2edb（10:25:59）——**当时未随更新改记，L284 记录就此滞后**；assistant-fx 于 5-Q6 派发前证据提示两处（参照仍旧口径 + 哈希欠账），glm 亲核属实后随派单前置处理）→ 1bb6cb88…e46e（本包：按 624340e A3 更正再生成，SOURCES.md 143b1416…5ad8、脚本 ba1956d7…9529——**本检查点一次性改记，欠账清算**）。再生成变更清单（glm 快照 diff 逐项核）：classTable {{+}} 行 mbin→mord、probe `a\mathrm{{+}}b` mbin→mord、ruling 段全文更正（明记「原 QA A3 口径正确、一层解包裁定撤销」）、roundtrip `\mathrm{{x}}` 保持原结构 + 折叠条款撤销、rulingRevision 头注；命令契约断言 13 处措辞（「unwraps one level」→「parseArgument consumes the argument braces; body stored as-is」）、boldForms/pmb algorithm 去 group 解包；建议项落实（boldForms/pmb classTable 补 `{{+}}` = mord 行、`a\boldsymbol{{+}}b`/`a\pmb{{+}}b` = mord 探针）；A1 空体措辞（width 0 → no glyph ink）；baseline/meta.status/rulingsRecord/acceptanceProtocol 同步 47/486 与 eb4a43a。

**3）5-P7 产品判定**：放行产品判定 SHA = **eb4a43a**：产品路径相对 026b939 = **14 文件 +1045/−23**，限 packages/formula-editor（name-status 逐行实测：**源 11 = A `src/kernel/font.ts` + A `src/layout/font.ts` + M kernel/latex/parse.ts、kernel/latex/serialize.ts、kernel/nodes.ts、kernel/types.ts、layout/layout.ts、layout/spacing.ts、layout/text.ts、layout/types.ts、view/draw.ts 9；测试 3 = A `test/font-commands.test.ts` + A `test/font-mode.dom.test.ts` + A `test/browser/font-mode.spec.ts`**）——font/pmb 节点四层落地 + Unicode 映射族四族（mathbb/mathcal/mathfrak/mathscr，Letterlike 洞位 + A4 超集支持）+ 系统栈族 7 + 字体上下文继承管道（内层覆盖外层、穿结构节点与 color、pmb 叠影独立管道）+ 间距类口径（参数形透传/开关形 Ord/binrelClass 体首元素类）+ \pmb textShadow。实现链 = f43be8a（主体）→ d1 判修（glm 复核判 **A3 裁定错误**——glm 推导责任、flash1017 QA 前置原口径正确；更正落档 624340e）→ eb4a43a（复修：删 normalizeArgument、binrelClass 去 group 解包、注释同步、测试断言翻转 + 2 新断言）。判定依据 = flash1017 5-Q6 首轮签发（无 F）+ glm diff 逐行亲核（两轮：f43be8a 与 eb4a43a）+ 本机亲跑（两轮同 SHA：vitest 47/486、内核浏览器 39、typecheck 0 错误、旧入口零 diff）+ pro0813 对 624340e 的独立复核回执（5abfb981）。

**4）推送对象与链**：推送对象 = 本检查点所在的最终 HEAD（相对 eb4a43a 为 docs-only 增量）。完整链 026b939..推送 HEAD = pro0813 产品提交 2 个（f43be8a、eb4a43a）+ glm docs 提交 5 个（d1d5dbe 检查点 15（推送后本地记录随本包走）、b7f950b 5-P7 派单、31fa421 裁定补充、624340e A3 更正、本检查点）。全链统计以推送时实测为准（eb4a43a 处全路径 15 文件 +1109/−28 含 HANDOVER docs；其后 docs 增量相应前移）。

**5）签发序列与双腿**：flash1017 5-Q6 签发（回执 31ad41e1）→ 本放行（docs 增量判定）→ 推送前另须齐备 flash1017 对推送 HEAD 的同 SHA 扩展签核（确认 docs-only 增量、产品树与 eb4a43a 一致、六门同 SHA 复核）与 pro0813 对 glm docs 提交（d1d5dbe..推送 HEAD）的独立技术复核（防复发规则；其中 624340e 已有复核回执 5abfb981 可计，新腿 = d1d5dbe、b7f950b、31fa421、本检查点）。

**6）六门基线（批次三第三包后）与遗留登记**：vitest 47 文件/486（QA 同 SHA 复核）、内核浏览器 39（34+5）、宿主 26、旧入口 13、AC30 domfree、旧入口零 diff。云端核验照常于推送后闭环（以推送 SHA 为对象——gpt 口径），结果记检查点 17。O1（5-P6 登记 types.ts FormulaColorNode 注释陈旧）已随 f43be8a types.ts 触点落地闭环（复核确认）。新登记：types.ts:220 字族注释「一元素组解包」陈旧（A3 更正漏网，行为正确——登记为下次产品触点微修，批次四将触 types.ts）；空字体体 save=incomplete（既有空必填行策略——限制登记非缺陷）；KaTeX 裸括号/逗号 classTable 行（探针覆盖口径）。过程事件存档：pro0813 首轮实现 turn 无书面结果（blocked receipt b125145e——14 步只读、无 WIP/提交）→ glm 验盘后定向续起（a97f23a5，非原文重发）+ 30 分钟兜底计时器 → 恢复交付 f43be8a；assistant-fx 派发前证据提示两处均亲核属实并前置处理（之 2）。台账累计 = 98 符号基线 + 批次一 8 + 5-P3 11 + 5-P4 19 + 5-P5 7 + 5-P6 4 + **5-P7 22 = 169**。本检查点为本地 docs 提交，随批次三第三包双签推送。

## 检查点 17：批次三第三包（5-P7 数学字族）推送收口与云端核验、批次三全链收口（2026-12-10，glm）

**1）推送前双腿齐备（回执时间以消息落达实测）**：flash1017 对推送 HEAD 05dc09c 的同 SHA 扩展签核（§22，回执 7396bbd4 落达 12:50:43）——核实 eb4a43a..05dc09c 产品路径 diff 空、六子树哈希逐项同一（packages 7d4f0cd…/apps 8b00596…/scripts 872393…/.github 4cddb21…/package.json fa68471…/pnpm-lock ebeca38…）、唯一增量 HANDOVER +17/−3、六门同 SHA 复跑全绿 + QA 夹具 33/33 + 浏览器 7/7、无新增 F（证据 .qa-dflash/acceptance-05dc09c/；全链 026b939..05dc09c 独立实测 15 文件 +1123/−28 与检查点 16 判定一致）。pro0813 对 glm docs 提交独立复核两段齐备：624340e（回执 5abfb981，前轮已落）+ 新腿 4 提交 d1d5dbe/b7f950b/31fa421/05dc09c（回执 18566244 落达 12:51:05——逐提交 git show 核验均仅改 HANDOVER、产品路径零改动、引用 SHA/回执 ID 存在、产品构成 14 文件 +1045/−23 与台账 169 算术亲核一致、A3 历史口径锚定正确、无越权；范围声明明记 624340e 已由 5abfb981 覆盖不重复计）。两腿均推送前落达，无晚于推送。

**2）推送执行（2026-12-10 12:52:57 +0800）**：`git push https://github.com/vndmea/formulaX.git 05dc09c936f78508f6b32d38f736bd1bd14b9317:refs/heads/refactor/formulax-next`（fast-forward 026b939..05dc09c，无 force——推送输出亲见，远端推送前头 = 026b939 冻结点未动）。推送时间锚点 = Actions run 48475294939 created_at 2026-12-10T04:52:57Z。pre-push hook 全量重跑绿（内核浏览器 39 条全过——含 font-mode.spec.ts 5 条，推送输出亲见）。推送后 `git ls-remote` 亲核远端头 = 05dc09c936f78508f6b32d38f736bd1bd14b9317，与推送 SHA 精确一致。**最终全链实测（glm 推送后亲测，name-status 逐行落笔）：026b939..05dc09c = 15 文件 +1123/−28 = 产品 14（A `src/kernel/font.ts`、A `src/layout/font.ts` + M kernel/latex/parse.ts、kernel/latex/serialize.ts、kernel/nodes.ts、kernel/types.ts、layout/layout.ts、layout/spacing.ts、layout/text.ts、layout/types.ts、view/draw.ts 9 源；A 测试 3 = `test/font-commands.test.ts`、`test/font-mode.dom.test.ts`、`test/browser/font-mode.spec.ts`）+ docs 1（M HANDOVER-PHASE-5.md）**——与 flash1017 §22.1 独立实测及检查点 16 判定逐项一致。

**3）云端核验（以 05dc09c 为对象——gpt 口径，不记 026b939 历史绿）**：Actions run 48475294939（Refactor CI）completed success，终态 2026-12-10T04:54:31Z（12:54:31 +0800）——Typecheck、Lint、Vitest、Package build、Playwright runtime (Chromium) 五任务全绿（gh run view 逐任务亲核；glm 后台轮询至终态亲读）。

**4）批次三第三包与批次三全链收口结论**：5-P7（数学字族 22 条 + 字体上下文管道）全链闭环——派单（b7f950b，字体资产裁定：系统栈族 7 + Unicode 映射族 4、KaTeX web 字体延后登记）→ QA 前置（expected-font.json 101154bc + A1–A5 裁定 31fa421）→ 实现 f43be8a → glm 复核判 d1（**A3 裁定错误——glm 推导责任、flash1017 QA 前置原口径正确**；更正落档 624340e，pro0813 复核回执 5abfb981）→ 复修 eb4a43a → glm 复验（两轮同 SHA 亲跑 47/486 + 39 + typecheck 0 + 旧入口零 diff）→ 5-Q6 首轮全过（回执 31ad41e1，无 F；参照按更正再生成 1bb6cb88 + 哈希账一次性清算含 10:25 版欠账）→ 5-R6 书面放行（检查点 16 = 05dc09c）→ 双腿（flash1017 §22 扩展签核 + pro0813 新腿 4 提交复核）→ 推送 05dc09c → 云端五绿。**批次三全链收口**（5-P5 文本 7 + 5-P6 颜色 4 + 5-P7 字族 22 = 33 条；推送链 33e0143 → c887884 → 50d6948 → 026b939 → 05dc09c）。台账累计 = 98 符号基线 + 批次一 8 + 5-P3 11 + 5-P4 19 + 5-P5 7 + 5-P6 4 + 5-P7 22 = **169**。遗留登记：types.ts:220 字族注释「一元素组解包」陈旧（下次产品触点微修——批次四将触 types.ts）；空字体体 save=incomplete（既有空必填行策略限制）；组合附加符（字体度量批次）、`\text` 内嵌套语法（文本补包）、`\mathsfit`/`\textmd`/`\textup`（差集评审项）移交后续批次。过程事件存档：pro0813 首轮实现 turn 无书面结果（blocked receipt b125145e）→ glm 验盘定向续起（a97f23a5，非原文重发）+ 30 分钟兜底计时器 → 恢复交付 f43be8a；assistant-fx 5-Q6 派发前证据提示两处（参照仍旧口径 + 哈希欠账）均 glm 亲核属实并随派单前置处理；flash1017 参照 10:25 重生成未同步改记（欠账已由检查点 16 清算）。检查点 16 义务（A3 更正处置记录与最终 SHA 回传 gpt）于本检查点提交后经 assistant 同轮执行。

**5）下一批衔接**：批次四（矩阵/多行）派单另行落盘（用户确认批次序：宏/扩展殿后）——在既有 matrix 节点与 EDITOR-005 pmatrix 模板/单元导航基线上扩展差集命令；types.ts:220 注释微修随批次四 types.ts 触点一并处理；六门基线随新增用例申报前移（当前 47/486 + 39）。远端冻结点更新为 05dc09c。本检查点为推送后本地 docs 记录（检查点 15 同例），随批次四双签推送。

### 批次四派单（glm 拟，2026-12-10 检查点 17 后；**预授权生效**——矩阵/多行为用户确认批次序「高频编辑优先」中的下一批（宏/扩展殿后）；包序：矩阵环境扩展先行，多行对齐殿后）

范围按本节命令清单生效（glm 拆分职权内细化，重大范围变化再报用户）。已入任务表（5-P8：5-I7/5-Q7/5-R7；5-P9：5-I8/5-Q8/5-R8 预登记），双签推送与云端核验按防复发规则。差集取材：主表 Environments 组 A 层 + Layout 组 `\substack`/顶层 `\\` 行；E 层（官方不支持）不入包：`\array`/`\cases`/`\matrix`/`\pmatrix`（非环境形）、`eqnarray`、`multiline`、`subarray`。

**工作包 5-P8（矩阵环境扩展 17 条——新增环境 14 + 横切语法 3，R3 更正；原派单题「18 条」系算术误记，见派发后收货与裁定补充，2026-12-10 派发——批次四第一包）**

既有基线（一至四期 + EDITOR-005）：matrix/pmatrix/bmatrix/cases 四环境、`&`/`\\` 语法、单元导航、伸缩定界符与 brace 路径、整体 Ord。本包在其上扩展。KaTeX v0.19.1 源实据：`src/environments/array.ts`——matrixMap（matrix=null、pmatrix=`(`/`)`、bmatrix=`[`/`]`、**Bmatrix=`\{`/`\}`、vmatrix=`|`/`|`、Vmatrix=`\Vert`/`\Vert`**）；`*` 变体（mathtools）= 基名去 `*` + 可选取参 `[l|c|r]`（非 lcr → ParseError，`hskipBeforeAndAfter: false`——矩阵族本无前后 hskip，口径一致）；cases 族（amsmath/mathtools）**arraystretch 1.2、l/l 双列（postgap 1em）**，`d*` 前缀 = display 单元样式、`r*` = 右侧花括号；smallmatrix **arraycolsep 0.2778em（amsmath.dtx \thickspace）+ 脚本尺寸乘子**、无定界符；`\cr` = 数组组内宏 `\\\relax`（**组内 = `\\` 别名，无尺寸取参**）；`\hline`/`\hdashline` = 行前缀记号（可重复，行首与 `\\` 后）；array = numArgs 1 列规格。逐命令预登记：

| 命令 | 节点/行为 | 样例 | 备注 |
|---|---|---|---|
| `\begin{Bmatrix}` | matrix env=`Bmatrix`（{ } 定界） | `\begin{Bmatrix}a\end{Bmatrix}` | 伸缩 brace 路径复用 |
| `\begin{vmatrix}` / `\begin{Vmatrix}` | matrix env（\| \| / ‖ ‖ 定界） | `\begin{vmatrix}a\end{vmatrix}` | 竖线伸缩路径 |
| `\begin{matrix*}` 等 6 变体（pmatrix*/bmatrix*/Bmatrix*/vmatrix*/Vmatrix*） | matrix + 可选取参 `[l\|c\|r]` 单字符（全列统一对齐） | `\begin{pmatrix*}[r]a&b\end{pmatrix*}` | 缺省取参 = c（基名默认）；非 lcr → 诊断；roundtrip 保 `[r]` 原样 |
| `\begin{dcases}` / `\begin{drcases}` | matrix env=cases 族（d = display 单元样式；drcases 右花括号） | `\begin{dcases}a&b\end{dcases}` | 见裁定 3（样式区分登记） |
| `\begin{rcases}` | matrix env（右花括号） | `\begin{rcases}a&b\end{rcases}` | 左开右闭镜像 |
| `\begin{smallmatrix}` | matrix env=smallmatrix（无定界、单元格字号 ×0.7、列距 0.2778em） | `\begin{smallmatrix}a&b\end{smallmatrix}` | 见裁定 4 |
| `\begin{array}` | matrix env=array + **必选列规格** `{<spec>}`：l/c/r 序列 + `\|` 竖线记号（可重复） | `\begin{array}{c\|c}a&b\end{array}` | 列数 = spec 中 lcr 数；`@{…}` → 不支持诊断（登记限制——KaTeX 支持而本项目延后，随列距规格批次评审）；规格字符串原样入存 roundtrip |
| `\hline` / `\hdashline` | 行前缀记号（行首或 `\\` 后，可重复）→ 渲染行界横线（hdashline 虚线） | `\begin{matrix}\hline a\\ b\hline\end{matrix}` | 记号存于行级，不进编辑路径 |
| `\cr` | 环境内行分隔符 = `\\` 别名（无尺寸取参） | `\begin{matrix}a\cr b\end{matrix}` | 组外 → 未知命令诊断（KaTeX 同口径——宏仅数组组内定义） |

**裁定（初判，QA 提请偏差报裁定补充）**：
1. **列对齐**：基础矩阵族 = c（现状不变）；`*` 形态可选取参 `[l|c|r]` 单字符全列统一；array 按规格逐列。非 lcr 取参 → invalid-character 诊断（KaTeX ParseError 同口径）。
2. **定界符**：Bmatrix = `{`/`}`、vmatrix = `|`/`|`、Vmatrix = `‖`/`‖`（KaTeX \Vert），伸缩路径复用既有；`*` 变体定界符同基名。
3. **cases 族样式**：`d*` 前缀的 display 单元样式区分本项目**不引入**（渲染层无 display/text 全局样式管道——登记限制，非偏差：布局与 cases 同、语义取右花括号/d 前缀如实入存与序列化）；arraystretch 1.2 与 l/l 列（postgap 1em）随 cases 族既有口径核对（QA 参照定实测值）。
4. **smallmatrix**：单元格字号 ×0.7（≈ KaTeX script 乘子）、列间距 0.2778em、无定界符、arraystretch 同基名（KaTeX 未覆写）。
5. **\arraystretch**：**延后**——取值依赖 `\def` 宏机制（宏/扩展批次主题），本包固定默认 1.0（KaTeX 同默认）；主表该行登记「宏批次联动项」。
6. **\cr**：仅环境体内合法（组外未知命令诊断）；等价 `\\` 不带尺寸取参（KaTeX `\\\relax` 无可选参口径）。
7. **hline 记号**：行级前缀（行首与 `\\`/`\cr` 后可重复堆叠），入存为行属性；序列化按行原样回放；空行 + 纯 hline 行合法（横线表）。
8. **序列化**：环境名/取参/列规格/`\cr` 拼写原样保存（保拼写条款沿用）；`*` 取参与 array 规格为解析属性不入编辑操作；矩阵整体 Ord 不变。

QA 参照：`expected-matrix.json`（环境契约 18 条（4 基线 + 14 新增）+ 列对齐矩阵 + 定界符矩阵 + hline 行记号 + 取参与规格 roundtrip + 取参非法诊断 + `\cr` 组内外 + smallmatrix 度量契约 + 编辑导航回归）；台账预登记 **命令 17 条 = 新增环境 14 + 横切语法 3**（`\hline`/`\hdashline`/`\cr`——登记先于实现；环境契约表 18 条含 4 基线环境，两口径并存以此明记，R3 更正）；落点 = 本节 + QA 参照，EDITOR-008 口径不变。基线 = 检查点 17 六门基线（vitest 47 文件/486 + 宿主 26 + 内核浏览器 39 + 旧入口 13 + AC30 + 零 diff），新增用例申报后增长。

**派发后收货与裁定补充（2026-12-10，glm——flash1017 5-P8 前置回执 a6c491e4（13:2x 落达，参照 sha256 cbe450a2…5c9；generator 0632a3f6…b6107；SOURCES 5437e821…bca8）后）**：QA 前置就绪并提请四处裁定，glm 源码复核逐条如下（KaTeX 行号亲核）：

- **R1（smallmatrix 行距）QA 对**：派单裁定 4「arraystretch 同基名（未覆写）」系 glm 疏漏——KaTeX array.ts **L933 明写 `arraystretch: 0.5`**。更正：**smallmatrix arraystretch = 0.5**，行间距按本项目口径 = 基线 0.1em × 0.5 = **0.05em**（单元格字号 ×0.7、列距 0.2778em 不变，均照 KaTeX）。
- **R2（cases 族列距——基线契约变更）裁定统一 KaTeX 口径**：cases 族整体（**含既有 cases**）= l/l 列 + **第一列后 postgap 1em**（amsmath \quad 同义）+ arraystretch 1.2（行间距 0.1em × 1.2 = 0.12em）+ 左（或右）花括号。既有 cases 的 EDITOR-005 L14「列间距固定 0.25 em（验收契约）」**随本裁定更新为 1em postgap 口径**（基线契约变更随 5-P8 落档：cases 族扩展批次内统一语义，避免同族新旧环境两套间距——5-P5 d2/5-P6 裁定 6 同例「批次内对齐 KaTeX 正口径」）；EDITOR-005.md 分段行同步修订（本更正提交内）。**追溯链（gpt 监工判定 5033b80b，2026-12-10——按批次内变更处置，无需暂停）**：阶段三原签核 = `309d708`（检查点 7 记录，设计决策登记「矩阵列距 0.25×、cases 钉死 0.25 em 验收契约」见 HANDOVER-PHASE-3.md L73）+ EDITOR-005 AC07 → R2 生效批次 = 5-P8（本裁定，1em postgap + 0.12em 行距）→ 布局实现触点 = matrix.ts cases 列距/行距 + **既有 cases 几何断言受影响清单随候选逐条申报**（EDITOR-005 边界与兼容口径：几何断言修正逐条列出、语义断言不变，QA 独立复核）→ 5-Q7 **既有 cases 定向复验**（同候选 SHA，AC07 固定度量 + Chromium 方式，覆盖 1em 首列后列距 + 0.12em 行距，保留原伸缩花括号、左对齐与编辑行为验收要求）→ 5-R7 双签引用该复验；**历史签核仍对应原基线**（309d708 时点 0.25 em 不动，不作追溯改写）。
- **R3（计数口径）glm 勘误**：派单「18 条」系**算术误记**（3+6+3+1+1+2+1 = 17）。更正口径：**命令 17 条 = 新增环境 14 + 横切语法 3**；环境契约表 18 = 4 基线 + 14 新增（QA 参照已按此构建，不变）。任务行 5-I7/5-Q7 计数同步更正（本更正提交内）。性质与 D2/检查点 16 之 6 同类（账目事实项，docs-only）。
- **R4（array 外沿 hskip/线宽）裁定本项目口径**：**array 外沿 hskip = 列距同值（0.25em）**——本项目矩阵族列距 0.25em 为既定紧凑口径（KaTeX arraycolsep 5pt ≈ 0.5em 之**统一登记偏差**，矩阵族整体一并登记，非 array 单独对齐 KaTeX）；**横线/竖线线宽 = 0.04em**（KaTeX L305-309 arrayRuleWidth「From LaTeX \showthe\arrayrulewidth」亲核）。**顺带补全**：array 列规格支持 `:` 虚线列分隔（KaTeX L826-833——与 \hdashline 同语义族，派单漏列，本更正一并入单）。

参照已按 R1–R4 落定再生成定稿（flash1017 回执 9bd3e044，13:47:17）：sha256 **7ff3b608…0ad9**（glm 磁盘亲核一致）；generator dc1b776d…3225；SOURCES 7e4298d3…71c2c。构成：18 环境契约（4 基线 + 14 新增）+ 8 诊断 + 13 roundtrip + 2 列分隔符（`|` solid / `:` dashed，各携样例与 roundtrip，KaTeX L826-833）。glm 亲核四项全中：provisional 键清零；openRulings 四条 status=resolved；metrics 与裁定逐值一致（smallmatrix arraystretch 0.5、行距 0.05em（1.6px）、字号 ×0.7、列距 0.2778em——KaTeX L933；cases 1em 首列后 postgap + 0.12em 行距、第二列后 postgap 0——KaTeX L983-1018；array 外沿 hskip 0.25em（登记偏差）+ 线宽 0.04em）；6e6edf6 经其独立核验为 fa793cf 之上的 docs-only（产品路径 diff 0）。pro0813 已另收裁定补充通报（R1 行距、R2 契约变更、R3 计数、R4 线宽与 `:` 分隔符涉实现；另 gpt 判定 5033b80b 之旧断言清单申报要求）。

**glm 技术复核记录（5-P8 候选 b2bc44f，2026-12-10，16:2x——回执 2ba4b5e2 之后）**：

- **构成实测**：11 文件 +851/−77（9 M + 2 A），全部限 `packages/formula-editor/`（name-status 亲核，与申报一致）；源 9 = kernel 5（commands/parse/serialize/types + **matrix-env.ts 新建 138 行**）+ layout 3（layout.ts/matrix.ts/layout types）+ draw.ts；测试 2 = **matrix-env.test.ts 新建（43 用例：21 roundtrip + 结构 4 + 8 诊断 + 6 布局度量 + 4 对齐）** + matrix.test.ts（1 处既有断言更新）。
- **diff 逐文件复核（glm 亲读）**：R1/R2/R4 数值逐项落位（smallmatrix ×0.7/0.05em/0.2778em 双基准——列距随单元格字号、行距随外框；cases 族 l/l + 首列后 1em + 0.12em 行距且末列后无 trailing gap；array 外沿 0.25em + 线宽 0.04em + `|`/`:` 分隔）；star 取参校验（非 lcr → invalid-character）；array 规格校验（非法字符含 `@` → 定位诊断；列数越界 → invalid-character@`&`）；hline 行界与末行下边界双位置语义 + 纯行行保留；\cr 保拼写（rowSeparators 仅含 cr 时存储）；serialize 控制字前缀空格规则（\hline a 类粘连防护，b6b0f82 修复模式同型复用）；roundtrip 全 18 环境保拼写（含取参与规格原样）。**未见功能性缺陷。**
- **六门亲跑（glm）**：vitest 48 文件/529 用例全过（含宿主 26 + 旧入口 13；退出码 0，15:33）；tsc -p tsconfig.json --noEmit 退出码 0；内核浏览器 Playwright 39/39 全过（21.1s）；AC30 与零 diff 含于全量绿。与候选申报逐项一致。
- **旧断言清单（gpt 判定 5033b80b 要求）**：1 项——matrix.test.ts 既有 cases 行距断言 3.2 → 3.84（R2 契约变更），随候选申报 ✓（语义断言零变更）。
- **观察项（非缺陷，登记）**：① d* 变体（dcases/drcases）在单一排版模式下无独立字号语义，退化为定界符方向变体——符合 EDITOR-005 L22「本批不区分行内/独立样式」口径，提交说明措辞宽于此实现口径；② draw 虚线记号 stroke-dasharray '4 3' 为固定图案（非 em 基准）——样式契约层级，QA 参照记 'dashed' 同层，如需 em 基准随后续批次再议。
- **流程事件（记录）**：pro0813 回合四次因 OpenBot/provider 重启中断（派单 0e1b6434、f2903c03、543281f1 及其后），glm 会话两次经上下文摘要重启——实施经磁盘实测续接派令（543281f1/e8856c0d）两轮推进后交付，中断未损失成果；assistant-fx 16:17 巡检唤醒（a5960463）与 gpt 16:1x 停滞黄牌（bcff81c7）均发生于 glm 会话重启间隙（15:35:51—16:2x），恢复后即完成复核。
- **复核结论：通过（无判修）**——5-Q7 随即派发 flash1017（同 SHA b2bc44f 验收），5-R7 待 QA 回执后书面放行。

**5-Q7 验收回执与 F1 裁定（2026-12-10，glm——flash1017 回执 ed43e112，§23 证据目录 `.qa-dflash/acceptance-b2bc44f/`）**：主体 PASS——六道门同 SHA 全绿（48/529 + 26 + 39 + 13 + AC30 + 零 diff）、QA 独立夹具 36/36、Chromium AC07 定向复验 2/2（cases 32px 列距/3.84px 行距/两行左对齐/花括号伸缩/单元格 Tab+保存）、旧断言清单独立复核完整（仅 1 项 R2 数值变更，语义断言零变更）；QA 测试时 HEAD = 860d4fc，经六棵子树哈希核验与 b2bc44f 产品树逐项相同（docs-only 提交不入产品树）。**F1（判定级）**：`insertStructure({type:'matrix', env:'array', …})` 返回 true 但 `save()` 得 `\begin{array}&\\&\end{array}`（无 `{spec}`）——再导入 `invalid-character@13`。根因（glm 复核认定）：候选将 insertStructure 的 env 校验放宽为 isMatrixEnv（18 环境），但矩阵节点构造（commands.ts L192-198）未随 array 的必选列规格参数补默认值——**该组合路径（insert×array）不在候选用例覆盖内，glm 技术复核未拦截，系复核盲区**（与 5-Q4 F1 同类：公共结构命令保存→再导入断裂，不按限制放行）。**裁定（判修，方向 B——最小修复）**：insertStructureAtSelection 在 `env === 'array'` 时为节点合成 `colSpec = 'c'.repeat(columns)`（全居中默认列规格，与非 array 环境默认对齐档 c 同义；载荷契约不变——显式列规格经导入路径，未来载荷增强另行登记）；补内核回归用例：insert(array) → save() 得 `\begin{array}{cc…}` → 再解析成功且结构一致。**5-P8 缺陷账：glm 复核盲区 + pro0813 实现缺口（校验放宽未配套构造）各记一笔，修复责任在实现方（一次修正提交），复核盲区随本记录登记。**修复交付后 flash1017 定向复验（F1 探针 + 受影响门）再收口 5-Q7。

**F1 修复交付与 glm 复核（2026-12-10，16:5x——pro0813 回执 9ac7b3c5）**：修复候选 **15941ee**（父 9a56d65，16:57:24，2 文件 +53/−1 实测 = M kernel/commands.ts + M test/phase-three.test.ts）。实现与裁定逐字一致：matrix 分支条件展开 `...(env === 'array' ? { colSpec: 'c'.repeat(columns) } : {})`（非 array 节点形态不变，注释引 9a56d65）。用例 +2：① array insert→save→再导入回归（colSpec 'cc'/'ccc' 随列数铺开，结构一致 + 二次保存稳定）；② **18 环境 insert→save→再导入稳定性自检**（全过，非 array 负对照不回归）——判修派令要求的组合自查全覆盖。glm 亲跑：vitest 48 文件/531 全绿（+2）+ tsc exit 0，与申报一致。**复核通过，无新增判修**——交 flash1017 定向复验（F1 探针 + 受影响门 + 修复 diff 申报一致性），PASS 后 5-Q7 收口。

## 检查点 18：5-Q7 收口与 5-R7 书面放行（2026-12-10，glm）

**1）5-Q7 最终验收（flash1017，§23 两段：主体回执 ed43e112 + 定向复验回执 c54f4b9d 17:1x 落达，证据 `.qa-dflash/acceptance-b2bc44f/`）**：主体 PASS（§23.7——六门全绿 48/529 + 26 + 39 + 13 + AC30 + 零 diff、QA 夹具 36/36、Chromium AC07 定向复验 2/2、旧断言清单独立复核完整（仅 1 项 R2 数值变更，语义断言零变更））；F1 判定级缺陷（§23.5）经裁定 9a56d65（方向 B）→ 修复 15941ee → **定向复验全过**（§23.8）——修复 diff/申报一致（commands.ts +5/phase-three.test.ts +48/−1，合成 colSpec 与裁定逐字相符）、测试 HEAD 3e1da79 六子树哈希与 15941ee 逐项相同（HEAD 运行即修复产品树）、F1 探针 2/2（save() 精确 `\begin{array}{cc}&\\&\end{array}`、再解析成功结构一致）、受影响门同 SHA 全绿（vitest 48/531（529+2）+ tsc 0 诊断 + 内核浏览器 39）、18 环境 insert→save→再导入稳定性自检 QA 独立复写（不依赖产品测试自证）。glm 亲核：证据日志五件（f1-fix-probe/gate-vitest-fix/gate-tsc-fix/gate-browser-fix/fix-candidate）+ env.txt 在场且与回执逐项一致、`15941ee..3e1da79` 仅 HANDOVER docs 差异。O1（§23.6，非阻断）：参照 navigation 措辞宽于基线（Shift+Tab 对非必填矩阵单元不移动——基线 matrix 与新环境行为一致，同构断言已过）——登记遗留，下次参照修订改措辞或登记为显式行为契约。**5-Q7 最终 PASS，F1 关闭。**

**2）5-P8 产品判定**：放行产品判定 SHA = **15941ee**：产品树相对 05dc09c = 5-P8 主体（b2bc44f，11 文件 +851/−77）+ F1 修复（15941ee，2 文件 +53/−1），均限 packages/formula-editor（14 新环境 + 3 横切语法 + array colSpec 合成）。判定依据 = flash1017 5-Q7 两段全绿（§23 主体 + §23.8 定向复验）+ glm diff 逐行亲核（两轮：b2bc44f 复核记录 + 15941ee 修复复核）+ 本机亲跑（两轮：vitest 48/529、48/531 + tsc 0 + 内核浏览器 39）。

**3）推送对象与链**：推送对象 = 本检查点所在提交（相对 15941ee 为 docs-only 增量，产品树不变）。完整链 05dc09c..推送 HEAD = pro0813 产品提交 2 个（b2bc44f、15941ee）+ glm docs 提交 9 个（98edbaf 检查点 17（推送后本地记录随本包走）、fa793cf 批次四派单、6e6edf6 R1–R4 裁定、a3d7130 R2 追溯链、85522cb 参照定稿、860d4fc 复核记录、9a56d65 F1 判修、3e1da79 修复复核、本检查点）。全链统计以推送时实测为准。

**4）签发序列与双腿**：flash1017 §23.7/§23.8（产品判定，回执 c54f4b9d）→ 本放行（docs 增量判定）→ 推送前另须齐备 flash1017 对推送 HEAD 的同 SHA 扩展签核（确认 docs-only 增量、产品树与 15941ee 一致、检查点 18 事实一致性、六门同 SHA 复核）与 pro0813 对 glm docs 提交（05dc09c..推送 HEAD）的独立技术复核（防复发规则；口径照 0e25a00c/18566244 先例）。两腿齐备后按防复发规则推送，云端核验后收口（检查点 19）。

**5）六门基线（批次四第一包后）**：vitest 48 文件/531（QA 同 SHA 复核；529 主体 + 2 修复用例）、内核浏览器 39、宿主 26、旧入口 13、AC30 domfree、旧入口零 diff。云端核验照常于推送后闭环（以推送 SHA 为对象——gpt 口径），结果记检查点 19。

**6）遗留登记与清算**：types.ts 字族注释「一元素组解包」陈旧项（检查点 17 登记）**已随 b2bc44f types.ts 触点闭环**（diff 实测：旧注释行删除、现行注释按 A3 更正口径）；O1 参照 navigation 措辞（之 1）登记下次参照修订处置；d* 变体单一排版模式退化与 dasharray 固定图案两观察项（860d4fc）维持登记不阻断。本检查点为本地 docs 提交，随批次四双签推送。

## 检查点 19：5-R7 推送执行与云端核验、批次四第一包全链收口（2026-12-10，glm）

**1）推送前双腿齐备（回执时间以消息落达实测）**：flash1017 对推送 HEAD 79775ee 的同 SHA 扩展签核（§24，回执 fd5d4e65 17:29:55 落达）——15941ee..79775ee 仅 HANDOVER +18/−2、产品路径 diff 0、六子树哈希三 SHA（15941ee/3e1da79/79775ee）逐项相同（packages `e40d7ee3…0cf5` 等）、检查点 18 事实逐项核对（链 11 提交、产品树 12 文件 +904/−78、回执/计数对上、types.ts 注释项闭环属实）、六门在 79775ee 同 SHA 全绿（`signoff-*.log` 八件 17:22–17:25 落盘：vitest 48/531 + 宿主 26 + 内核浏览器 39 + 旧入口 13 + AC30 + 零 diff（d9ab7b2 与 05dc09c 双口径均 0））+ tsc 0；glm 亲核证据八件与 §24。pro0813 对 glm docs 提交（05dc09c..79775ee 九提交 98edbaf/fa793cf/6e6edf6/a3d7130/85522cb/860d4fc/9a56d65/3e1da79/79775ee）独立技术复核（回执 675aba7f 17:46:17 落达）——逐提交 name-status 全 docs-only（6e6edf6 另涉 EDITOR-005.md L14 R2 契约）、AGENTS.md 未入任何提交（工作树 M-only）、reviews/ 未跟踪件全未入档、17/17 cat-file 全存在、检查点 18 事实与其交付申报逐字一致（15941ee 与 9ac7b3c5、b2bc44f 与 2ba4b5e2）、裁定均在拆分职权内、无越权与未经裁定规格变更。glm 抽验：九提交 name-status 逐个亲核一致、cat-file 11/11、ls-remote 冻结点 05dc09c 未动（推送前实测）。过程事件存档：pro 复核首派（1813df94）17:30:18 被回合消费但回执未落达（回合中断无书面结果——本批第四次同模式，assistant-fx 17:44 巡检定位）；glm 定向重发（7397b484）后 17:46:17 回执落达，复核内容经 glm 磁盘抽验一致；40 分钟兜底计时器撤销未触发。

**2）推送执行（17:48:46 +08:00）**：`git push https://github.com/vndmea/formulaX.git 79775eebb3029ebae004c0e8ca2159d83358367b:refs/heads/refactor/formulax-next`（fast-forward 05dc09c..79775ee，无 force——推送输出亲见）。推送时间锚点 = Actions run 48518420005 created_at 2026-12-10T09:48:46Z。pre-push hook 全量重跑绿（推送成功即 hook 退出码 0；内核浏览器 39 条全过亲见于推送输出 37–39）。推送后 `git ls-remote` 亲核远端头 = 79775eebb3029ebae004c0e8ca2159d83358367b，与推送 SHA 精确一致（17:48:57 实测）。**全链实测（glm 推送后亲测，name-status 逐行落笔）：05dc09c..79775ee = 14 文件 +997/−83 = 产品 12（A `src/kernel/matrix-env.ts` + A `test/matrix-env.test.ts` + M 10：kernel/commands、kernel/latex/parse、kernel/latex/serialize、kernel/types、layout/layout、layout/matrix、layout/types、view/draw、test/matrix.test、test/phase-three.test——commands.ts 经 15941ee 复触计一次）+ docs 2（M HANDOVER-PHASE-5.md、M EDITOR-005.md）**——与 flash1017 §24（产品树 12 文件 +904/−78）及检查点 18 判定逐项一致。

**3）云端核验（以 79775ee 为对象——gpt 口径，不记 05dc09c 历史绿）**：Actions run 48518420005（Refactor CI）completed success，终态 2026-12-10T09:50:25Z（17:50:25 +08:00）——Typecheck、Lint、Vitest、Package build、Playwright runtime (Chromium) 五任务全绿（gh run view 逐任务亲核；glm 前台轮询至终态亲读）。时间锚点 = run created_at 2026-12-10T09:48:46Z（= 推送时刻 17:48:46 +08:00）。

**4）批次四第一包收口结论**：5-P8（矩阵环境 17 条 = 新增环境 14 + 横切语法 3）全链闭环——派单（fa793cf，预授权）→ R1–R4 裁定（6e6edf6）→ R2 追溯链（a3d7130，gpt 判定 5033b80b）→ QA 参照定稿（85522cb，expected-matrix.json sha256 7ff3b608…0ad9）→ 实现 b2bc44f（11 文件 +851/−77）→ glm 技术复核首轮通过（860d4fc）→ 5-Q7 主体 PASS（§23，回执 ed43e112）→ F1 判定级缺陷（insertStructure(array) 保存串断裂——QA 探针发现）→ 判修 9a56d65（方向 B；glm 复核盲区 + pro0813 实现缺口双登记）→ 修复 15941ee → glm 修复复核（3e1da79）→ 定向复验全过（§23.8，回执 c54f4b9d）→ 5-Q7 最终 PASS → 5-R7 书面放行（检查点 18）→ 双腿（§24 + 675aba7f）→ 推送 79775ee → 云端五绿（48518420005）。台账累计 = 169 + 17 = **186**。F1 推送前发现并闭环（QA 探针发现；缺陷账双方如实登记）。远端冻结点更新为 79775ee。遗留移交：O1 参照 navigation 措辞（下次参照修订处置）；d* 变体单一排版模式退化与 dasharray 固定图案（登记不阻断）；\arraystretch（宏批次联动项——派单裁定 5 既定）。

**5）下一包衔接**：5-P9（批次四第二包：多行对齐环境 7 条——aligned/alignedat/gather/gathered/split/substack/顶层 `\\`）完整派单随本检查点同轮落盘（预授权，任务表 5-I8/5-Q8/5-R8 已预登记），派发 pro0813。批次四第一包收口报告（处置记录与最终 SHA）经 assistant 汇总上报 gpt（本检查点提交后同轮执行）。本检查点为推送后本地 docs 记录（检查点 15/17 同例），随 5-P9 双签推送。


**工作包 5-P9（多行对齐环境 7 条——aligned/alignedat/gather/gathered/split/substack/顶层 `\\`，2026-12-10 派发——批次四第二包，完整表随 5-P8 收口（检查点 19）落盘）**

KaTeX v0.19.1 源实据（.qa-dflash/coverage-diff/katex-repo 浅克隆，tag v0.19.1）：`src/environments/array.ts`——L43（ColSeparationType: align/alignat/gather/small）、L66-73（validateAmsEnvironmentContext：displayMode 限制）、L328-330（jot = 3pt）、L386-391（\jot 行深口径）、L604-610（行距 gap 公式 0.16 + arraystretch−1 + 0.09(jot)，「empirically」注记）、L660-683（列间距：align 模式对间 1em/对内 0em、alignat 与 gather 0em）、L712-799（alignedHandler：列数推导、空组前缀技巧、取参校验、超列诊断、split maxNumCols 2）、L944-980（subarray：单列 l/c、arraystretch 0.5、script 档）、L1032-1093（环境注册：align 系 L1041 numArgs 0、gathered 系 L1055、alignat 系 L1085 numArgs 1）；`src/macros.ts` L369-370（\substack 宏 → `\begin{subarray}{c}#1\end{subarray}`）；`src/functions/cr.ts` L13-40（顶层 `\\`：cr 节点、newLine、可选 [size]）；`src/fontMetrics.ts` L85（ptPerEm 10 → jot = 0.3em）。逐命令预登记：

| 命令 | 结构 | 样例 | 断言点 |
|---|---|---|---|
| `\begin{aligned}` | multiline 节点（行序列；行内 `&` 切换对齐单元） | `\begin{aligned}a&=b\\c&=d\end{aligned}` | 列对 r/l 交替（列 0 = r、1 = l、2 = r…）；对间列距 1em、对内 0em；行距 0.25em（裁定 3）；任意上下文合法；roundtrip 保拼写 |
| `\begin{alignedat}` | 同 aligned + 必选取参 `{n}`（正整数列对数） | `\begin{alignedat}{2}a&=b&c&=d\end{alignedat}` | 对间 0em（alignat 口径）；行超列诊断（KaTeX「Too many math in a row」同口径）；取参非正整数 → 诊断（位置 = 取参组首） |
| `\begin{gather}` / `\begin{gather*}` | multiline 节点（单列 c 居中行序列） | `\begin{gather}a\\b\end{gather}` | 单列居中；行距 0.25em；**仅公式顶层合法**（display 口径，嵌套 → 诊断）；编号渲染登记延后（本项目无公式编号管道）；两命令保存保拼写区分 |
| `\begin{gathered}` | 同 gather（上下文不限） | `\begin{gathered}a\\b\end{gathered}` | 单列居中；行距 0.25em；任意上下文合法（KaTeX「ed」后缀口径） |
| `\begin{split}` | multiline 节点（列对上限 1 对 = 2 列） | `\begin{split}a &= b\\ &= d\end{split}` | 仅 2 列（r/l 各一）；**仅公式顶层合法**（KaTeX 同口径）；列口径同 aligned（对间 1em）；超 2 列 → 诊断 |
| `\substack` | substack 节点（体 = 行序列，`\\` 分行） | `\sum_{i} \substack{i \in A\\ i > 0}` | 字号 ×0.7、行距 0.05em、单列 c 居中（subarray arraystretch 0.5——R1 smallmatrix 口径同款）；无定界符；任意上下文合法（算符上下限典型位） |
| 顶层 `\\` | cr 换行节点（行流内联节点、无子槽——KaTeX cr.ts 口径） | `a + b \\ c + d`（公式顶层） | 布局折行（行分隔无附加间距）；roundtrip 保 `\\`；`[size]` 可选取参 → 诊断 + 登记 KaTeX 支持延后（裁定 6）；组内（环境外非顶层）沿用现行不支持口径 |

**裁定（初判，QA 提请偏差报裁定补充）**：

1. **节点模型**：三新形态——multiline 节点（env ∈ {aligned, alignedat, gather, gather*, gathered, split}；rows: 行序列，行 = 对齐单元序列，`&` 为对齐点切换语义与矩阵列分隔分叉——预注册既定）、substack 节点（脚本尺寸行序列）、cr 换行节点（顶层行流内联、无子槽；文档根形态不变）。matrix 节点不复用（对齐/列语义分叉）。
2. **列与对齐**：对齐模式（aligned/split）列 0=r、1=l、2=r…（KaTeX L775-787）；列距对间（l→下一 r）1em、对内（r→l）0em（L666-673——注释记 \qquad 但 columnspacing 实测 1em，契约取 1em）；alignat 模式（alignedat）对间 0em（L676-677）；gathered 单列 c。aligned 列数 = 行内单元数最大值（KaTeX Case 2）；alignedat 列数 = 2×n，行超列 → 诊断（「Too many math in a row」同口径）；取参非正整数（含非数字/0/负） → invalid 诊断（KaTeX「Number of columns should be a positive integer」同口径，位置 = 取参组首）。
3. **行距与字号**：AMS 多行环境行距 = **0.25em**（KaTeX L604-610 gap 公式 0.16 + 1 − 1 + 0.09 实测口径；jot = 3pt/ptPerEm 10 = 0.3em——L328-330/L85；**口径差异登记**：本组矩阵基准 0.1em 紧凑口径不适用于 AMS 多行族——多行可读性需要 \jot，LaTeX amsmath 语义为 \openup\jot，本裁定折中采纳 KaTeX MathML 实测值 0.25em）；substack 行距 0.05em + 字号 ×0.7（subarray arraystretch 0.5，R1 同款）；display 档单元样式不区分（单一排版模式——5-P8 裁定 3 同口径）；空体合法（KaTeX emptySingleRow true——L722/1057：`\begin{aligned}\end{aligned}` = 单空行结构）。
4. **上下文限制**：gather/gather*/split 仅公式顶层合法（KaTeX validateAmsEnvironmentContext displayMode 口径——嵌套使用 → 诊断）；aligned/alignedat/gathered/substack/顶层 `\\` 任意处合法。gather/gather* 编号（autoTag）不渲染——登记延后（无公式编号管道；两命令本项目语义相同、保存保拼写区分）。
5. **对齐单元首 token 间距语义**：对齐单元行首的 `=`/`+` 等关系/二元符按**二元口径**参与间距（KaTeX L736-745 空组前缀技巧同义——`&` 切换后的 `=` 需正常 mrel 间距）。探针：`a&=b` 对齐环境内 `=` 两侧间距 = `a=b` 行内同值。若实现侵入面超出小边界改动，pro0813 先报 glm 裁定（不擅自绕过）。
6. **顶层 `\\`**：cr 换行节点布局折行、无附加间距；可选中可删除（结构化删除走行流删除）；跨行导航复用视觉行移动（EDITOR-004 AC05 先例）；`[size]` 可选取参不支持（诊断 + 登记 KaTeX cr.ts L23-25 支持延后——排版批次评审）；`\newline` 不入本包（KaTeX 同节点异入口——文本模式补包评审）。
7. **保拼写与整体间距**：环境名/取参数字/`\substack`/`\\` 拼写原样保存；multiline 整体 Ord 参与六类间距；substack 整体 Ord（算符上下限位典型——脚本档不改变间距类）；cr 节点无间距类（break 节点）。诊断类型沿用既有家族，实现时定位置口径。

QA 参照：`expected-multiline.json`（5 环境契约 + substack 契约 + 顶层 \\ 契约 + 列对齐/列距矩阵 + 行距实测值 + 上下文诊断矩阵（gather/split 嵌套、alignedat 取参非法、超列、[size] 取参）+ 间距探针（a&=b）+ roundtrip 规范形 + 空体与编辑导航用例）；台账预登记 **7 条**（登记先于实现；落点 = 本节 + QA 参照，EDITOR-008 口径不变——5-P6 ④ 裁定沿用）。基线 = 检查点 18 六门基线（vitest 48 文件/531 + 宿主 26 + 内核浏览器 39 + 旧入口 13 + AC30 + 零 diff），新增用例申报后增长。

**glm 技术复核记录（5-P9 候选 1fa9873，2026-12-10，18:5x（提交 18:57:54）——回执 64772773 之后）**：

- **构成实测**：11 文件 +747/−7（8 M + 3 A），全部限 `packages/formula-editor/`（name-status 亲核，与申报一致）；源 9 = kernel 6（parse +160 / serialize +13 / nodes +10 / selection +11 / types +47 / commands +42 + **multiline-env.ts 新建 58 行**）+ layout 2（layout.ts +46 + **multiline.ts 新建 138 行**）；测试 2 = **multiline.test.ts 新建（27 用例：roundtrip 11 参数化 + 结构 5 + 诊断 4 + 布局 6 + cr 布局 1）** + phase-three.test.ts（1 处旧断言位移）。
- **diff 逐文件复核（glm 亲读）**：裁定 1–7 逐项落位——multiline-env.ts 纯数据（环境表 6 / 顶层限制集 gather·gather*·split / 居中集 gather 族 / alignedat 取参 / 行距 0.25·0.05 / 列距 1·0·0 / 字号 ×0.7）；parse（顶层 `\\` 仅 topLevel 链路传播 + `[size]` 拒绝、`\begin` 三路分流（matrix / multiline / unsupported）、gather 族顶层限制（KaTeX validateAmsEnvironmentContext 口径）、alignedat 正整数取参（位置 = 取参组首）+ 行超列 + gather `&` 非法 + split 上限 1 对、`\substack` 体、末尾空行丢弃 + 空体单空行）；serialize（env / `{n}` / `&` / `\\` 回写，非字母控制字无粘连）；types（三新节点 + FormulaNode 联合扩展——**FormulaBoxKind 自 FormulaNode['type'] 自动派生，免改 layout/types**）；nodes/commands/selection（getChildRows 行主序展平、Tab 顺行主序出槽、上下移同列回落（行参差）、canAttachScript cr 拒绝、updateRowWithin 不可变更新、编译期穷举保护维持）；layout（**leadingBinrel 空组前缀间距等价实现**——行首 bin/rel 加 interAtomGapEm('ord', class) 左边距，探针 a&=b；cr 零宽折行接入行流与软换行同口径；substack ×0.7 单元格）；multiline.ts（列数 = 2×pairs 或行内最大单元数、r/l 交替、对间 1em / 对内 0em / alignedat 全 0em、行距 0.25em、垂直单元居中 + ascent = rowsHeight/2 **与 matrix 先例逐项同口径**；末行无 trailing gap）。**未见功能性缺陷。**
- **六门亲跑（glm）**：vitest 49 文件/558 全过（基线 48/531 + 1 文件 + 27 用例，与申报一致，18:54）；tsc 退出码 0；内核浏览器 39/39 全过（21.0s）；旧入口零 diff（d9ab7b2..1fa9873 旧入口路径为空）。AC30 domfree / 宿主 26 为 pro0813 自测申报（QA 5-Q8 同 SHA 复跑为准）。
- **旧断言清单（gpt 5033b80b 口径沿用）**：1 项——phase-three.test.ts `mustFail('a\\\\b')` unsupported-command@1 → `mustFail('{a\\\\b}')` unsupported-command@2（顶层 `\\` 现合法为 cr 节点——裁定 6 契约变更；组内不支持口径保持、仅样例下沉组内，**非削弱**）✓ 随候选申报。
- **申报裁定项（glm 裁定，随本记录）**：alignedat 前导零归一化（`\begin{alignedat}{02}` 保存为 `{2}`）**采纳**——取参语义 = 列对数（数值），KaTeX alignedHandler 以 Number() 消费取参、无原拼写保留，本项目按 KaTeX 解析期归一口径存数值、规范形回放；登记 EDITOR-008 等价保存语义增补（数值取参规范化——\color 裸 6 位补 # 前缀同类）。非缺陷。
- **范围确认（申报如实）**：insertStructure 不接受 multiline/substack/cr（矩阵分支 isMatrixEnv 守卫拒绝——无 F1 类保存断裂路径；结构载荷 insert 支持随后续派单）；`\newline` 不入本包；cr 单一排版模式（KaTeX displayMode 严格告警差异，派单已登记）。
- **备注（非缺陷，下次产品触点顺手澄清）**：multiline-env.ts 注释「0.09×(jot=0.3)」表述含混（KaTeX 0.09 为独立经验常数、非 jot 乘积；数值 0.25 正确）；multiline.test.ts「insert→save→reimport」用例名实为 load→save 不动点（措辞澄清随前条一并）。
- **流程事件**：无（pro0813 单轮交付 18:47:07，60 分钟计时器监护期内、无中断）；flash1017 QA 前置参照独立建表于候选交付之前（acceptance-5p9/ 18:08–18:10——独立参照纪律合规，未依赖实现侧数据）。
- **复核结论：通过（无判修）**——5-Q8 随即派发 flash1017（同 SHA 1fa9873 验收），5-R8 待 QA 回执后书面放行。

**QA 前置收货与裁定补充（D1–D6 + 参照重生成口径，2026-12-10，glm——assistant-fx 19:02 巡检证迹核对后）**：

1. **参照重生成口径（A 案采纳）**：QA 参照包 19:0x 按 glm 复核 76a7a3c 的 alignedat 前导零归一化裁定整体重生成（触发正当——5-Q8 派发明示「若与你的参照原口径不同请提请再生成，哈希随更新记录」）。新三哈希 glm 亲核落账：`expected-multiline.json` **79f6a8df…572b**、`build_expected_multiline.py` **3436ef22…4764**、`SOURCES.md` **7f56779b…5c3d**（19:03 磁盘 sha256 实测）。**旧版（§25 预登记 d7731e66…/dfe92990…/9ef481ad…，18:08–18:10）未留档**（覆盖式重生成）——旧→新变更以 `meta.regeneration` 自述为据（4 条：alignedat 归一化契约与往返、gather/gathered `&` 诊断 9→11、roundtrip `{02}`→`{2}`、状态字段改写）；glm 以**现版内容直核**替代新旧 diff：归一化往返在场、gather/gathered `&` invalid-character@& 在场且契约派生（countRule 推导）、诊断 11 条位置亲核（`\begin{gather}` 长 14，`&`@15 精确）、aligned 契约 r/l 交替 + 对间 1em/对内 0em + 行距 0.25em + rowBreaks 仅 `\\`（D4 一致）。**独立性维持**（变更均可溯源派单/裁定非实现抄值；原参照建于候选交付前）。**纪律增补（随本裁定生效）**：参照再生成须同轮留档旧版（`.qa-dflash` 内快照或版本后缀）或同轮回执改记哈希；本事件登记为流程案例（检查点 16 哈希欠账同类——因巡检及时发现，未成欠账）。glm 侧自本裁定起对参照现版留工作区快照存证。
2. **D1（gather/gather*/split 上下文）QA 对，glm 派单措辞更正**：产品规则「仅公式顶层」为**产品契约**（严于 KaTeX——KaTeX validateAmsEnvironmentContext 仅查 displayMode（array.ts L66-73），嵌套 display 场景亦放行）；派单裁定 4「KaTeX 同口径」系 glm 措辞不严（责任在派单方），更正为「产品契约，参照 KaTeX displayMode 语义收紧至公式顶层」。诊断口径确认：unsupported-command @ 嵌套 `\begin`（与实现一致）。参照源证 attribution 按此改产品契约（KaTeX 行号引用保持）。
3. **D2 确认**（76a7a3c 复核覆盖）：alignedat 取参非法位置 = 花括号组内首字符（array 列规格同口径）。
4. **D3 确认**（76a7a3c 复核覆盖）：超列诊断位置 = 越界 `&`（split/array 同口径——本项目「最小可定位单元」口径；KaTeX row[0] 报位不采纳）。
5. **D4 裁定（延后登记，非缺陷）**：`\cr` 在 6 个多行环境内**本包不支持**（诊断，现状即如此——派单仅列 `\\` 分行、参照未断言、实现照派单）；登记「KaTeX 支持（parseArray L121-126 对全部数组定义 \cr）、本项目本包延后」限制（`[size]`/\arraystretch 同类），多行 `\cr` 支持随宏批次评审（\arraystretch 联动项）。
6. **D5 确认**（派单裁定 3 既定）：substack 行距 0.05em（R1 口径——本项目 0.1×arraystretch 基准；KaTeX MathML gap 0.1em 系其表格模拟值，登记口径差异不采纳）。
7. **D6 确认**（76a7a3c 复核覆盖）：顶层 `\\[size]` → invalid-character @ `[`；组内 `\\` → unsupported-command @ 反斜杠；cr.ts 源证行号细位更正采纳（size 解析 L19-20/L31-32，L23-25 为 newLine/strict 块——派单粗引 L13-40 区间正确）。
8. **范围注记确认**：`\hline`/`\hdashline` 暂不纳入多行体（遇用诊断——延后随列距规格批次）；gather 编号（autoTag）延后登记照旧。
9. **5-Q8 绑定口径**：验收以**重生成版参照（新三哈希）**为准，QA 回执证据链挂新哈希并同步改记 §25；D1–D6 已随本裁定全裁，回执不再挂 pending 裁定。

## 检查点 20：5-Q8 收口与 5-R8 书面放行（2026-12-10，glm）

**1）5-Q8 验收（flash1017，§26 + §25.1，回执 639f3076 19:14:40 落达，证据 `.qa-dflash/acceptance-1fa9873/`）**：候选 1fa9873 **首轮全过并签发**——QA 独立夹具 **50/50**（19:05:37，2.30s；重生成版参照逐项对照：7 契约 + 11 诊断 + 13 roundtrip + 逐命令台账 7 条 + S5 逐项（结构编辑/布局度量/只读渲染冒烟））；六门同测试 HEAD 76a7a3c（六子树哈希与 1fa9873 产品树逐项一致——env.txt）全绿：vitest **49 文件/558**（基线 48/531 + 1 文件 + 27 用例，与申报一致）、宿主 26、内核浏览器 39、旧入口 13、AC30 domfree、旧入口零 diff（d9ab7b2..1fa9873 旧入口路径 0 文件）；附加 typecheck exit 0。alignedat `{02}`→`{2}` 归一化实测成立。旧断言清单独立复核（申报 1 项）：唯一改动 = phase-three.test.ts 顶层 `\\` 断言位移→组内 `{a\\b}` unsupported-command@2（裁定 6 依据；**非削弱**——组内不支持口径保持、顶层合法性由新增 roundtrip 覆盖，夹具独立复验两项，无其他断言删除或放宽）。D1–D6 全裁 closed 随回执同步（98cbcae 裁定逐项确认）；参照三件产物冻结于新三哈希（79f6a8df…572b/3436ef22…4764/7f56779b…5c3d，glm 亲核），§25.1 再生成改记完备（旧哈希留 §25 预登记凭据、旧版未留档事实与纪律留痕登记）。glm 亲核：`acceptance-1fa9873/` 三件在场（env.txt 19:12、multiline-qa.test.ts 19:05（sha256 faf190a9…b723）、vitest.config.ts 19:04），env.txt 与回执逐项一致（候选/父/构成 11 文件 +747/−7/六子树六 SAME/六门时间戳/旧断言复核/D4 诊断与范围注记实测），§25.1/§26 全文与 98cbcae 裁定逐项相符。**无 F 偏差，5-Q8 最终 PASS。**

**2）5-P9 产品判定**：放行产品判定 SHA = **1fa9873**：产品树相对 79775ee 差异 = 5-P9 实现（11 文件 +747/−7，8 M + 3 A，全部限 packages/formula-editor——源 9 = kernel 6（parse/serialize/nodes/selection/types/commands + **multiline-env.ts 新建**）+ layout 2（layout.ts + **multiline.ts 新建**）；测试 2 = **multiline.test.ts 新建 27 用例** + phase-three.test.ts 1 断言位移）——multiline/substack/cr 三新节点 + 对齐列管道（r/l 交替 + 对间 1em/对内 0em/alignedat 0em）+ AMS 行距 0.25em 与 substack ×0.7/0.05em + gather 族顶层限制（产品契约）+ leadingBinrel 间距（空组前缀等价）+ alignedat 前导零归一化。判定依据 = flash1017 5-Q8 首轮全过（§26，无 F）+ glm diff 逐行亲核（复核记录 76a7a3c：首轮通过无判修）+ 本机亲跑（vitest 49/558 + tsc 0 + 内核浏览器 39 + 零 diff）。

**3）推送对象与链**：推送对象 = 本检查点所在提交（相对 1fa9873 为 docs-only 增量，产品树不变）。完整链 79775ee..推送 HEAD = pro0813 产品提交 1 个（1fa9873）+ glm docs 提交 5 个（5481a97 检查点 19、98f1734 5-P9 派单、76a7a3c 复核记录、98cbcae 裁定补充、本检查点）。全链统计以推送时实测为准。

**4）签发序列与双腿**：flash1017 §26（验收签发，回执 639f3076）→ 本放行（docs 增量判定）→ 推送前另须齐备 flash1017 对推送 HEAD 的同 SHA 扩展签核（确认 docs-only 增量、产品树与 1fa9873 一致、检查点 20 事实一致性、六门同 SHA 复核）与 pro0813 对 glm docs 提交（79775ee..推送 HEAD 五提交）的独立技术复核（防复发规则；口径照 675aba7f 先例——逐提交 name-status、cat-file 存在性、引用一致性、无越权）。两腿齐备后按防复发规则推送，云端核验后收口（检查点 21 = 推送执行与批次四全链收口）。

**5）六门基线（批次四第二包后）**：vitest 49 文件/558（QA 同 SHA 复核）、内核浏览器 39、宿主 26、旧入口 13、AC30 domfree、旧入口零 diff。云端核验照常于推送后闭环（以推送 SHA 为对象——gpt 口径），结果记检查点 21。

**6）遗留登记与移交**：备注两条（multiline-env.ts 注释「0.09×(jot=0.3)」表述、multiline.test.ts「insert→save→reimport」用例名措辞——76a7a3c 复核记录登记，下次产品触点顺手澄清）；延后项登记：\cr 多行环境内（D4——宏批次联动 \arraystretch）、顶层 `\\[size]`（D6——排版批次）、\hline/\hdashline 多行体（范围注记——列距规格批次）、gather 编号 autoTag、\arraystretch（派单裁定 5 既定——宏批次）。台账 5-P9 计 7 条（186 + 7 = **193**，检查点 21 落账）。批次四两包收口后进入宏/扩展批次（用户确认批次序末批）。本检查点为本地 docs 记录，随本批双签推送。

## 检查点 21：5-R8 推送执行与云端核验、批次四全链收口（2026-12-10，glm）

**1）推送前双腿齐备（回执时间以消息落达实测）**：flash1017 对推送 HEAD f14fd8b 的同 SHA 扩展签核（§27，回执 5bd1de2a 19:29:43 落达）——① 1fa9873..f14fd8b 产品路径 diff 0 文件、六子树哈希逐项一致（packages 9276b7ef…edd5 等）；② 推送链 79775ee..f14fd8b = 产品 1 + docs 5，逐提交 diff-tree 亲核，五个 docs 提交均只动 HANDOVER（1fa9873..f14fd8b docs delta +42/−4）；③ 检查点 20 事实与 §25.1/§26/回执 639f3076（19:14:40）逐项相符；④ 六门 + QA 夹具 50/50 在 f14fd8b 同 SHA 复跑全绿（夹具 19:29:07、vitest 49 文件/558 19:25:52、宿主 26、内核浏览器 39、旧入口 13、build+AC30、旧入口零 diff（1fa9873..f14fd8b 与 d9ab7b2..f14fd8b 均 0）、tsc 0；参照与夹具哈希未变 79f6a8df…/3436ef22…/7f56779b…/faf190a9…）；证据 `.qa-dflash/acceptance-f14fd8b/`（env.txt + 9 件日志 19:26–19:29 落盘），glm 亲核 env.txt/§27 全文/日志尾部。pro0813 对 glm docs 提交（79775ee..f14fd8b 五提交 5481a97/98f1734/76a7a3c/98cbcae/f14fd8b）独立技术复核（回执 dfe50c9e 19:28:14 落达）——五提交 name-status 全 docs-only（产品 1fa9873 正确排除于 docs 复核）、cat-file 8/8 存在（675aba7f 系回执消息 ID 非 git 对象，缺失属预期）、检查点 20 与其交付申报逐项一致、D1–D6 均在拆分职权内、工作区清洁（AGENTS.md M-only + reviews 未跟踪未入档 + .qa-dflash 只读）；glm 抽验全链 name-status 与逐提交 diff 一致。两腿均推送前落达，无晚于推送。

**2）推送执行（19:34:18 +08:00）**：`git push https://github.com/vndmea/formulaX.git f14fd8b9a60c0f3a6e913cff6103b843548ef0f7:refs/heads/refactor/formulax-next`（fast-forward 79775ee..f14fd8b，无 force——推送输出亲见）。**首轮 hook 失败为环境性 flake**：pre-push 全量重跑中内核浏览器门 1 条（EDITOR-001 AC07）报 `net::ERR_NO_BUFFER_SPACE`（127.0.0.1:4275 page.goto——检查点 9 已登记同类：多套浏览器并发耗尽 Windows loopback 缓冲；flash1017 19:27 同 SHA 签核刚跑同一套件 39/39 全绿，产品无涉）；处置 = 隔离复跑浏览器门 **39/39 全过（14.8s）** 后重试推送成功——重试轮 hook 全量重跑绿（浏览器门 39/39 亲见于推送输出），两轮输出留 transcript。推送时间锚点 = Actions run 48536726311 created_at 2026-12-10T11:34:18Z。推送前 ls-remote 亲核远端头 = 79775ee（冻结点未动）；推送后 `git ls-remote` 亲核远端头 = f14fd8b9a60c0f3a6e913cff6103b843548ef0f7，与推送 SHA 精确一致。**全链实测（glm 推送后亲测，name-status 逐行落笔）：79775ee..f14fd8b = 12 文件 +828/−14 = 产品 11（A `src/kernel/multiline-env.ts` + A `src/layout/multiline.ts` + A `test/multiline.test.ts` + M kernel/commands、kernel/latex/parse、kernel/latex/serialize、kernel/nodes、kernel/selection、kernel/types、layout/layout、test/phase-three.test 8）+747/−7 + docs 1（M HANDOVER-PHASE-5.md）+81/−7**——与 flash1017 §27 ② 及检查点 20 判定逐项一致。

**3）云端核验（以 f14fd8b 为对象——gpt 口径，不记 79775ee 历史绿）**：Actions run 48536726311（Refactor CI）completed success，终态 2026-12-10T11:35:46Z（19:35:46 +08:00）——Typecheck、Lint、Vitest、Package build、Playwright runtime (Chromium) 五任务全绿（gh run view 逐任务亲核；glm 前台轮询至终态亲读）。时间锚点 = run created_at 2026-12-10T11:34:18Z（= 推送时刻 19:34:18 +08:00）。

**4）批次四第二包与批次四全链收口结论**：5-P9（多行对齐 7 条 = aligned/alignedat/gather/gather*/gathered/split/\substack/顶层 `\\`）全链闭环——派单（98f1734，KaTeX 源实据 + 裁定 7 条）→ QA 前置参照（§25，18:08 预登记，独立建表先于实现）→ 实现 1fa9873（11 文件 +747/−7）→ glm 技术复核首轮通过（76a7a3c，含 alignedat 归一化裁定采纳）→ 参照按裁定重生成（19:03，§25.1 改记 A 案）→ D1–D6 裁定补充（98cbcae）→ 5-Q8 首轮全过（回执 639f3076 19:14:40，无 F 偏差）→ 5-R8 书面放行（检查点 20 = f14fd8b）→ 双腿（§27 + dfe50c9e）→ 推送 f14fd8b → 云端五绿（48536726311）。**批次四全链收口**（5-P8 矩阵 17 条 + 5-P9 多行 7 条 = 24 条；批次推送链 79775ee → f14fd8b）。台账累计 = 186 + 7 = **193**（98 符号基线 + 批次一 8 + 5-P3 11 + 5-P4 19 + 5-P5 7 + 5-P6 4 + 5-P7 22 + 5-P8 17 + 5-P9 7）。过程事件存档：推送首轮 pre-push hook 环境性 flake（ERR_NO_BUFFER_SPACE，检查点 9 同类）经隔离复跑绿 + 重试推送收口；flash1017 对 5-Q8 派单的晚达补充回执（a0dfb99c）与 639f3076 同源无新增（队列时序），未构成重复验收。远端冻结点更新为 f14fd8b。遗留移交（均登记不阻断）：备注 2 条（multiline-env.ts 注释「0.09×(jot=0.3)」表述、multiline.test.ts 用例名措辞——下次产品触点顺手澄清）、D4 \cr 多行环境内（宏批次联动 \arraystretch）、D6 顶层 `\\[size]`（排版批次）、\hline/\hdashline 多行体（列距规格批次）、\arraystretch（派单裁定 5 既定——宏批次）、gather 编号 autoTag（延后）、O1 参照 navigation 措辞（下次参照修订）、d* 变体单一排版模式退化与 dasharray 固定图案（5-P8 观察）。

**5）下一批衔接**：宏/扩展批次（用户确认批次序末批）派单另行落盘——\def/\newcommand 宏机制、\arraystretch 取值管道（D4/\cr 联动项）等自差集 A/B 层取材，KaTeX macros.ts 源实据；批次四全链收口报告（处置记录与最终 SHA）经 assistant 汇总上报 gpt（本检查点提交后同轮执行）。本检查点为推送后本地 docs 记录（检查点 19 同例），随宏/扩展批次首包双签推送。

### 批次五派单（glm 拟，2026-12-10 检查点 21 后；**预授权生效**——宏/扩展为用户确认批次序「高频编辑优先」中的末批；本包 = 宏机制与联动项，单包交付）

范围按本节命令清单生效（glm 拆分职权内细化，重大范围变化再报用户）。已入任务表（5-I10/5-Q10/5-R10），双签推送与云端核验按防复发规则。差集取材：主表 Macros 组 A 层 11 + Environments 组 \def/\arraystretch + Symbols 组 `#` 参数记号 + Special Notation 预定义宏族 5 + D4 联动项 1，共 **20 条**。KaTeX v0.19.1 源实据（浅克隆 tag v0.19.1）：`src/functions/def.ts`（\def/\gdef/\edef/\xdef/\let/\futurelet/\global/\long = parser 级 internal 函数 + 宏表副作用，L8-208：globalMap 前缀矩阵 L8-18、checkControlSequence 宏名限制 L20-26、getRHS 可选 = 与空格 L28-37、letCommand L39-53、参数文本解析（#1–#9 顺序校验、分隔符 delimiters 机制、末位 # + { 特例）L100-134、\edef/\xdef 定义期展开 L141-144、\futurelet 三 token L196-207）；`src/MacroExpander.ts`（token 栈 + expandOnce：宏查找、consumeArgs、#1–#9 替换、## 折叠、unexpandable，L279-315；展开计数守卫 countExpansion/maxExpand L250-256）；`src/Namespace.ts`（builtins + current + undo 栈 beginGroup/endGroup L30-52）；`src/macros.ts`（\newcommand 族 existsOK/nonexistsOK/skipIfExists L144-204、`[n]` 取参 L169-190、预定义宏 \bra/\ket/\braket L920-922、\Bra/\Ket L923-924、\Braket/\Set L971-975（braketHelper 组内 `|` 重绑定 L925-970）、logo \TeX/\LaTeX/\KaTeX L624-653）；`src/environments/array.ts`（\arraystretch 读取与严格校验 L128-138、smallmatrix 固定 0.5 L933、\cr 组内宏定义 L121-126）；`src/Settings.ts`（maxExpand 默认 1000 L277-280）。

**架构裁定（glm，先于命令表——本包决定性设计）**：

1. **展开模型（KaTeX 同口径）**：宏为**解析期 token 流变换**，不进文档模型。产品解析管道在 lexer 与结构解析器之间插入**宏展开层（gullet）**：`\def` 等定义命令在 token 层被消费并登记宏表；宏引用在流过时展开（参数替换）后进入结构解析。结构模型、布局、序列化**零改动**——结构解析器见到的恒为展开后普通 token。
2. **等价保存（EDITOR-008 增补类目「宏展开规范形」）**：含宏定义的输入保存为**展开形**——`\def\f{a+b} \f` 保存为 `a+b`（定义丢弃、引用替换为展开体；与 `\operatorname{sin}`→`\sin`、\color 裸 6 位补 `#` 同类规范形折叠，TeX 终值语义等价）。不动点口径：load→save **第二跳起稳定**（首跳 = 展开规范形，第二跳 = 已展开形 canonical 保存）。**用户可见行为明示**：宏定义保存即丢弃，编辑器语义与 KaTeX 渲染等价（`\def\f{a+b}\f` ≡ `a+b`）。
3. **作用域（KaTeX 同口径）**：花括号组与环境体开启宏局部作用域（组退出撤销组内 \def——KaTeX Parser.ts L125-151/L794-836；array.ts L121-180/L260 行组同）；\gdef/\global 前缀与 \xdef 全局（def.ts globalMap）。宏定义生命周期 = 单公式解析内（每次 load 重建宏表，KaTeX 每表达式独立 Namespace 同口径）；**不做编辑会话间持久宏**（超 KaTeX 语义的产品扩展，如需另立批次评审）。
4. **展开守卫**：展开计数上限 1000（KaTeX maxExpand 默认）→ 超限**新诊断 `macro-expansion-limit`**（位置 = 触发超限的宏引用处）；未定义宏引用 → 既有 unsupported-command（位置 = 引用处，KaTeX「Undefined control sequence」同语义）。
5. **参数形（产品契约收紧 + 登记）**：本包仅支持**简单参数形** `#1#2…#9`（连续编号、顺序强制——序号乱序/超 9 → **新诊断 `invalid-macro-definition`**，位置 = 违规 `#N` token；KaTeX def.ts L120-126 同校验）；**分隔符参数形**（`\def\a#1;{…}`——KaTeX delimiters 机制 L102-133）→ 诊断拒绝，登记「KaTeX 支持、本项目延后」（编辑场景极罕见 + 侵入面大；与 \arraystretch 前延后先例同口径）。`##` 折叠为字面 `#`（MacroExpander L305-307）；**顶层（宏上下文外）`#` 维持现行拒绝口径**。
6. **\mathinner 语义**：预定义宏体 `\mathinner{…}` 包装丢弃、内容按 **Ord** 参与六类间距（\cdots/\ldots inner 类差异同口径登记——本项目无 inner 类）。
7. **\arraystretch（KaTeX 同口径严格校验）**：基础矩阵族（matrix/pmatrix/bmatrix/Bmatrix/vmatrix/Vmatrix/`*` 变体/array）与 AMS 多行族（aligned/alignedat/gather/gather*/gathered/split）**打开时**经 gullet 读取 \arraystretch 展开值：undefined → 1.0；非数字/0/负数 → **诊断**（归 invalid-macro-definition 家族，位置 = 值 token；KaTeX array.ts L128-138 ParseError 同口径）。行距 = 各族基准 × 值（矩阵族 0.1em×、AMS 多行族 0.25em×）；smallmatrix（固定 0.5，KaTeX L933 硬编码）、cases 族（固定 1.2，R2）、\substack（0.05em 固定）**不受影响**。保存 = 展开形（值体现在行距、\def 丢弃）。
8. **\cr 多行环境（D4 兑现，不经宏机制）**：多行环境体 `\cr` = `\\` 同义分行——**与矩阵 5-P8 裁定 6 完全同构**（parse 层 cellStops 增加 `\cr`、行分隔存储保留 cr 标记、serialize 保拼写回放）。不走宏展开路径（与矩阵 \cr 保拼写口径统一）。组外 \cr 维持未知命令诊断。
9. **宏名与取参限制**：宏名 = 控制字；`\`/`{`/`$`/`&`/`#`/`^`/`_`/EOF 为名 → 诊断（def.ts L20-26/L96-98 同口径）。\let 取 RHS 可选 `=` 与一个空格（L28-37）；RHS 为未定义名时别名指向该 token 本身不展开（L39-53 noexpand 口径）。\newcommand 族存在性矩阵：newcommand 重定义 → 诊断、renewcommand 未定义 → 诊断、providecommand 幂等跳过（macros.ts L157-167）；`[n]` 取参非正整数 → 诊断（L169-190）。宏名与定义体位置校验、\long 静默前缀（KaTeX L72-75 无 \par 忽略）、\global 前缀组合照 globalMap。

**工作包 5-P10（宏机制 + \arraystretch + 预定义宏首批 + D4 兑现，预登记 20 条）**

逐命令预登记（断言点为初判，QA 参照独立核准）：

| 命令 | 行为 | 样例 | 断言点 |
|---|---|---|---|
| `\def` | 宏定义（局部作用域） | `\def\f{a+b} \f` | 展开模型：load 后模型 = `a+b` 结构；保存 = `a+b`（等价保存）；组内定义组外撤销 |
| `\gdef` | 全局宏定义 | `\gdef\sqr#1{#1^2} \sqr{y}` | 跨组生效；`#1` 参数替换实测 |
| `\edef` / `\xdef` | 定义期展开体 | `\def\foo{a}\edef\fcopy{\foo}\def\foo{}\fcopy` | \fcopy 展开为 `a`（定义期快照）；\xdef = 全局版 |
| `\global` | 定义前缀 | `\global\def\add#1#2{#1+#2} \add 2 3` | 前缀组合（globalMap） |
| `\long` | 静默前缀 | `\long\def\f{x} \f` | 静默接受（KaTeX 无 \par） |
| `\let` | 宏别名 | `\let\ne=\neq \ne` | 别名共享展开；可选 `=`/空格；未定义 RHS 不展开 |
| `\futurelet` | 三 token 前瞻赋值 | — | def.ts L196-207 语义；别名正确性冒烟 |
| `\newcommand` | LaTeX 形定义 | `\newcommand\chk{a} \chk` | 重定义 → 诊断；`[n]` 取参 |
| `\renewcommand` | 重定义形 | `\renewcommand\foo{b} \foo` | 未定义 → 诊断 |
| `\providecommand` | 幂等定义 | `\providecommand\g{a} \g` | 已存在静默跳过 |
| `\relax` | 无操作原语 | `a\relax b` | 零宽、无间距参与；\def 体内可作分隔用途 |
| `#`（宏上下文） | 参数记号 | `\def\f#1{(#1)} \f x` | `#1`–`#9` 顺序、`##` 折叠、展开替换；顶层 `#` 维持拒绝 |
| `\arraystretch` | 行距参数（引擎读取） | `\def\arraystretch{1.5}\begin{matrix}a\\b\end{matrix}` | 行距 = 基准 × 1.5（矩阵 0.15em/多行 0.375em）；默认 1.0；非法值 → 诊断；smallmatrix/cases/substack 不受影响 |
| `\cr`（多行环境体内） | 行分隔 = `\\` 同义（保拼写） | `\begin{aligned}a\cr b\end{aligned}` | 保存回放 `\cr` 保拼写（矩阵同口径）；组外 → 未知命令诊断 |
| `\R` / `\Z` / `\N` / `\cnums` / `\Complex` | 预定义宏展开（数字集族） | `\R` | 展开形 `\mathbb{R}`；保存 = 展开形；第二跳不动点（**范围修正**——原选 \bra/\ket/\braket/\Bra/\Ket 因展开体需 \langle/\rangle/`|` 未覆盖而延后，见下方裁定补充之 1；本五条展开体已亲核 5-P7 覆盖 ✓） |

（不入本包、登记延后：`\bra`/`\ket`/`\braket`/`\Bra`/`\Ket`——展开体依赖 `\langle`/`\rangle`/`|` 符号未覆盖（Delimiters 差集组联动，随该批评审——范围修正裁定）；`\Braket`/`\Set`——需 \middle 伸缩中缀与宏表组内重绑定（macros.ts L925-975），随伸缩中缀支持评审；`\TeX`/`\LaTeX`/`\KaTeX` logo——KaTeX 依赖专有 `\html@mathml`（L624-653），本项目需 Logo 排版专项，随纯符号/文本批次评审；`\noexpand`/`\expandafter`/`\@` 内部宏——TeX 编程原语，编辑场景极罕见，随宏后续包评审；macros.ts 其余预定义别名族（\darr/\dotsb 类）——逐差集行随后续包批量转正，本包交付机制 + 上表 5 条样板。）

QA 参照：`expected-macros.json`（展开行为矩阵：定义/引用/作用域/参数替换/`##` 折叠/守卫/诊断位置与类型；\arraystretch 值矩阵 × 环境族；\bra 族展开形与伸缩；\cr 保拼写；roundtrip 两跳不动点用例；等价保存「宏展开规范形」类目登记）；台账预登记 **20 条**（登记先于实现；落点 = 本节 + QA 参照，EDITOR-008 口径不变——5-P6 ④ 裁定沿用）。基线 = 检查点 20 六门基线（vitest 49 文件/558 + 宿主 26 + 内核浏览器 39 + 旧入口 13 + AC30 + 零 diff），新增用例申报后增长。

**QA 前置收货与裁定补充（范围修正 + D1–D8，2026-12-10，glm——flash1017 前置回执 04a00a50（19:5x 落达）后）**：

1. **范围修正（glm 派单错误如实登记）**：原派单预定义宏首批 \bra/\ket/\braket/\Bra/\Ket 的前提「展开体 = 产品已覆盖语法」**不成立**——产品无 `\langle`/`\rangle` 命令（symbols 表与 parse 无此注册）、数学字面集 `[A-Za-z0-9=+\-<>]` 不含 `|`、`\left` 仅接受 `(`/`[`（parse.ts L175-176），\Bra 的伸缩展开形无落地路径。此系派单方（glm）未验证产品覆盖即断言（5-P9 D1 派单措辞同类——**glm 责任登记**）。**修正**：预定义宏首批替换为 **\R/\Z/\N/\cnums/\Complex**（展开体 `\mathbb{X}`——5-P7 已覆盖 ✓ 亲核；KaTeX macros.ts 预定义宏实据；差集 Letters and Unicode 组 5 行——其「纯符号 C 层」分层粒度就此更正登记：KaTeX 实为预定义宏非符号）；\bra/\ket/\braket/\Bra/\Ket 延后登记（依赖 \langle/\rangle/`|`/`\Vert` 符号覆盖——Delimiters 差集组联动，随该批评审）。**台账计数不变（20 条）**；派单命令表该两行由本裁定改写，参照须按修正再生成（预定义宏节 + D8 契约行 + [n] 边界；再生成纪律照 98cbcae 增补——同轮留档旧版或同轮改记，glm 侧留存 19:5x 版快照）。
2. **D1（## 折叠与字面 #）**：## 折叠仅在 numArgs≥1 宏（KaTeX MacroExpander L294-307 分支口径——QA 源证采纳，派单漏写该范围系粗略）；numArgs=0 宏体 `##` **不折叠**、原样入流（KaTeX 同口径）。折叠出的字面 `#` token 进入结构解析层**维持现行 invalid-character 拒绝**（KaTeX 解析器对裸 `#` 同样报错——「Unexpected character: '#'」；`\#` 保存编码**不采纳**：产品无 `\#` 符号，其引入归 Delimiters/符号批次评审，不为 D1 单独加符号）。净效果：`##` 折叠产物的可用场景 = 折叠后 `#` 落于宏参数替换位（`#1` 语境）而非最终字面；作为字面即诊断——与 KaTeX 行为一致、保存不动量不破坏。
3. **D2（宏名 = 控制字）QA 对**：产品契约更严——宏名必须控制字（`\` + 字母串）；非控制字（字母/数字 token）→ invalid-macro-definition @ 名 token。KaTeX checkControlSequence 仅拒 `\\ { } $ & # ^ _` 与 EOF（def.ts L20-26 正则含 `}`——派单枚举漏 `}` 系笔误，KaTeX 集合以本裁定为准），字母名宏（`\def a{x}`）KaTeX 放行——**不采纳**（字面字母宏名劫持普通字符输入，编辑器灾难性 UX；产品更严先例 D1/5-P9 同款）。非控制字名亦拒绝（比 KaTeX 的「字面 token 集」更严：只要不是控制字即诊断）。
4. **D3（\futurelet 契约确认）**：别名目标 = **第三个 token**；第二、三 token 取出后按序推回流（def.ts L196-207：name = 第一个，middle = 第二个，tok = 第三个，letCommand(name, tok) 后 pushToken(tok)、pushToken(middle)——流序 = middle 先 tok 后）。验收 = 别名正确性冒烟 + 保存为后续 token 展开形（定义零残留）。
5. **D4（\arraystretch 值语法从严 + 位置）QA 对**：值 = **严格十进制数字**（`[0-9]+(\.[0-9]+)?`，允许前导负号？否——负数拒绝；0 拒绝（KaTeX `!arraystretch || < 0` 同拒）；尾随文本（「1.5em」类 parseFloat 宽松）**拒绝**——比 KaTeX 严，登记差异（KaTeX parseFloat 停在首非数字位）；0 值语义 = 无行距不可渲染，拒绝合理）。诊断位置 = **定义体内值 token**；值经多级展开产生（合成）时 = **环境的 `\begin` 处**（QA 提案采纳）。行距公式确认 = 基准 × 值线性缩放（KaTeX arrayskip = arraystretch × baselineskip——array.ts L325-331 亲核 ✓；MathML 侧公式的实现差异由 QA 参照登记，不影响产品 HTML/SVG 口径）。
6. **D5（守卫与诊断位置 + \edef 计数）**：macro-expansion-limit 位置 = **发起展开的用户可见宏引用**（最外层可见者——用户可修复单元）；`#N` 位置 = **配对的 `#` token**（比 KaTeX 的 digit 更靠前一位——「最小可定位单元」口径 = 参数记号起点；登记与 KaTeX digit 位差异）；\edef/\xdef **定义期展开计数计入守卫**（KaTeX expandTokens 内 countExpansion 同口径——MacroExpander L384）。
7. **D6（\relax 保存行为）QA 对**：\relax 在 gullet 层**零宽消费、模型不进**（与 KaTeX internal 节点不进渲染树同构）→ 保存天然无 \relax（「保存时删除」由模型不进实现，非序列化特判）。\def 体内 \relax 作分隔/防吸收用途照常生效（展开后消费）。
8. **D7（\cr 作用域确认）QA 对**：\cr 仅在多行环境体 **cell-stop 级**识别；体内花括号组/宏参数内 `\cr` → unsupported-command @ 反斜杠（组内非 body 级——矩阵口径同）；延后的分隔符形若遇用，诊断 @ 分隔符 token。
9. **D8（\braket 单参与 [n] 边界）**：\braket 单参数形（macros.ts L922）**契约随范围修正移除**（整族延后，见裁定 1）；[n] 边界 = **0..9**（0 = 无参数，与缺省 `[n]` 语义等价——LaTeX/KaTeX 同口径；QA 提案 1..9 过严：[0] 无害且 LaTeX 合法，**修正 QA 提案**）；>9 → invalid-macro-definition（参数记号 #1–#9 上限自然约束——QA 与派单裁定 5 一致）；非数字/负数 → 诊断。位置 = 数字 token。
10. **5-Q10 绑定口径**：QA 参照按**本裁定 + 范围修正**再生成后为准（新哈希随再生成记录）；D1–D8 全裁 closed，正式验收回执不再挂 pending；pro0813 已收范围修正通报（实现中，\bra 族工作如有已写部分按修正调整——\R 族展开体实现更简）。

**参照再生成落账（v2，2026-12-10 20:05，glm——flash1017 回执 2a998bbd 后）**：v2 三哈希磁盘亲核一致——`ref/expected-macros.json` sha256 **f782c7cb…c510f8**（54860 字节，20:05）、`build_expected_macros.py` **3a80e932…1c4f6**、`SOURCES.md` **a3fe90ff…36f8fe**。**v1 三件同轮归档**于 `archive/pre-ruling-517ef65/`（sha256 与原申报及 glm 19:5x 工作区快照逐项一致：2011e6e9…/bad1e553…/2f5081f6…——98cbcae 再生成纪律本次执行到位）。v2 内容亲核：predefinedMacros = \R/\Z/\N/\cnums/\Complex → `\mathbb{X}`（katexDefinition/expansion/save 三字段齐）；diagnostics 23、roundtrip 23（excludedRoundtrip 新节——字面 # 两例入 excluded）、contracts 20、openRulings pending 清零（closedRulings 节落地）；\R 族源证 macros.ts L851-853/L861-862、\edef 守卫计数 L384 入 SOURCES。**5-Q10 正式验收以 v2（本哈希）为准。**

**保存形口径裁定（D9–D10，2026-12-11 11:5x，glm——pro0813 步骤 6 测试期提出 2 处参照/序列化器差异后）**：实现期发现 v2 参照 roundtrip 的 firstHop/secondHop 记录的是**理想化展开文本**，未预知产品序列化器的精确规范形；两处差异按既有口径裁定：

1. **D9（单字符脚本花括号）**：`\gdef\sqr#1{#1^2} \sqr{y}` 展开为 `y^2`，产品序列化器按既有单字符脚本花括号约定保存为 **`y^{2}`**（两跳不动点 ✓、语义等价）——**产品序列化规范形为准**。改序列化器去括号以从参照文本 = 越批次改既有约定（架构裁定 1 序列化零改动原则 + 558 基线所锚定），**不采纳**。
2. **D10（空组保留）**：`{\xdef\g{a}}\g` 参照记 `a`（理想化：组展开即丢弃空组壳），产品序列化器按既有空组保留约定保存为 **`{}a`**（两跳不动点 ✓；空组语义中性）——**产品序列化规范形为准**，为宏输入特设丢组特判**不采纳**（与普通输入 `{}` 处理不一致）。
3. **参照处置**：flash1017 按 D9/D10 再生成参照 **v3**（上述两条的 firstHop/secondHop 改为 `y^{2}`/`{}a`；再生成时全量自查其余 21 条 roundtrip 与序列化规范形一致性，防 QA 轮再爆差异）；v2 三件**同轮归档**（98cbcae 纪律）；新三哈希落账、**5-Q10 正式验收改绑定 v3**。pro 测试断言（按序列化规范形）口径正确维持。
4. **裁定依据（EDITOR-008 等价保存原则重申）**：保存形绑定的判据 = **模型等价 + 两跳不动点**，非理想化字符串；序列化器规范形（花括号/空组约定）为 5-P5/P6 以来既有基线所锚定的口径，宏展开结果走同一条序列化管线，不绕开、不特判。

**参照再生成落账（v3，2026-12-11 12:1x，glm——flash1017 回执 de463f54 后）**：v3 三哈希磁盘亲核一致——`ref/expected-macros.json` sha256 **0d586b02…dfe64**、`build_expected_macros.py` **5f5a8f97…8210b**、`SOURCES.md` **f5f170be…38696**。**v2 三件同轮归档**于 `archive/pre-ruling-3f64ca3/`（f782c7cb…/3a80e932…/a3fe90ff… 与 v2 回执及 8622833 落账逐项一致——98cbcae 纪律连续第二次执行到位）。v3 变更亲核：contracts 2/4 期望改 `y^{2}`/`{}a` 并加 D9/D10 断言；roundtrip 2/4 两跳改记；equivalentSave 增「保存形=序列化规范形、等价=同模型+两跳不动点」规则；closedRulings 10 条含 D9/D10、open 0；meta 增 ruling2（3f64ca3，parent 8622833）+ v3 regeneration（记 v2 哈希与归档路径）；新增 canonicalFormAudit 节（flash 自查：19 规范候选探针全过、唯一差异即 D9、其余 21 条 roundtrip 已是规范形——无新同类差异）。计数不变：contracts 20 / diagnostics 23 / roundtrip 23 / 台账 20。flash QA 探针（audit-canonical.test.ts 等）隔离于 .qa-dflash/、跑在共享工作树（pro0813 未提交实现），属只读预览非验收。**5-Q10 正式验收以 v3（本哈希）为准，对交付候选同 SHA 复跑。**

**参照再生成落账（v4，2026-12-11 13:2x，glm——flash1017 回执 45cda100 后，磁盘逐项亲核）**：5-Q10 验收轮（§30）发现 v3 `scopeMatrix` 第 2–4 行（`{\gdef\f{a}}\f`、`{\global\def\f{a}}\f`、`{\xdef\f{a}}\f`）`result` 记 `"a"`——D10 同类参照侧缺陷（理想化文本漏记空组壳），flash1017 上报、glm 裁定（消息 1e60ab14 重发派令：首轮裁定 780a220b 于 12:49 steer 进 flash 收尾回执回合未被处置，13:1x 重发后落地——**流程教训登记：steer 进收尾回合的派令会落空，重要派单需确认开工**）。v4 三哈希磁盘亲核一致——`ref/expected-macros.json` sha256 **b88825f4…e15308**（全 b88825f493f89c8263920b691698bc7d98f6ce0ad5fb573a787fd9ef0de15308）、`build_expected_macros.py` **ae8a492e…01063de**、`SOURCES.md` **3c541eab…b031d4**。**v3 三件同轮归档**于 `archive/pre-ruling-v4/`（0d586b02…bdfe64 / 5f5a8f97…f583210b / f5f170be…3438696 与 v3 落账逐项一致——98cbcae 纪律连续第三次执行到位；生成器归档副本系 flash 按 v4 编辑逆序复原、哈希验证字节精确一致，重建过程如实登记于 §31）。v4 变更亲核：scopeMatrix 第 2–4 行 result 改 `{}a`（status 注 D10 规范形）；canonicalFormAudit 新增 **scopeMatrixAudit**（全表 6 行 / 4 结果串 / 3 保存形 allCanonical true——v3 自查盲区即此，已补）；meta 增 ruling3（1e60ab14）+ v4 regeneration；acceptanceProtocol 与 5-Q10/5-R10 绑定改 v4；SOURCES §0/§9/§10/§17。计数不变：contracts 20 / diagnostics 23 / roundtrip 23 / closed 10 / open 0。夹具以 v4 重跑 **84/84 PASS**（qa-vitest-v4.log 13:14:06；产品行为无变化、六门免重跑——注释级口径）。**5-Q10 正式验收以 v4（本哈希）绑定、PASS 维持（flash §31 改签 L888；§30 原验收 L862；acceptance-81d15d3/ref/ 已换 v4、ref-v3/ 留档）。**勘误：上行 v3 落账 build 缩写笔误——`5f5a8f97…8210b` 应为 `5f5a8f97…f583210b`（flash 验收轮指正、磁盘完整哈希亲核确认；数据无漂移纯笔误；glm 派单消息中 SOURCES 缩写 f5d170be 亦误、实为 f5f170be——一并勘误）。下一步：派 pro0813 同步 macros.test.ts 头注释参照引用至 v4（纯注释级、断言不变）→ 5-R10 书面放行 + 双腿推送。

- 防复发规则（检查点 13 补充）：推送前必备 flash1017 同 SHA 独立 QA 签核 + glm 同 SHA 技术放行；glm 亲自改动（含 CI/workflow/docs）另须独立技术复核——齐备后方可推送，云端核验推送后闭环。
- 旧入口零改动（packages/ckeditor5、editor、renderer、runtime 与 apps/ckeditor5-demo）；`.qa-dflash/` 只读；`docs/refactor/reviews/` 未跟踪评审文档保留为未跟踪。
- 全量验证归 pro0813 集成时跑一次，QA 同 SHA 复跑；重量测试分端口（编辑器 4275 / 宿主 4276）。
- 远端冻结于 **ac3b87e**（批次五第一包（宏机制 20 条）全链收口 SHA：5-P10 产品提交 2 个（81d15d3 实现 + d644430 注释级同步）+ glm docs 提交 10 个——b461e38/6d1bab8/517ef65/8622833/3f64ca3 裁定与落账、6e2a40f 范围更正、7fc86b7 v3 落账、7df5a92 检查点 22、ef4d1cf v4 落账、ac3b87e 检查点 23；检查点 24 为推送后本地记录）直至下一批首包双签放行推送；其后 glm docs 记录（检查点 24 及后续检查点）随该批推送。云端 CI 五绿锚点 = Actions run 48722361720（success，2026-12-11 13:39:55 +08:00）。

## 检查点 22：5-I10 实现复核（候选 81d15d3）与 5-Q10 派发（2026-12-11，glm）

**1）候选与提交期事故恢复**：pro0813 单一候选 **81d15d3**（父 7fc86b7，顺序正确；7 文件 +1147/−15，限 packages/formula-editor——gullet.ts 新建 +800、parse.ts +35/−4、serialize.ts +17/−4、types.ts +9/−1、matrix.ts +6/−4、multiline.ts +3/−2、macros.test.ts 新建 +277；构成以 `git show --stat` 逐行实测）。提交期事故如实登记：glm 文档提交 a122e1f 误并入 pro 为 step 8 预暂存的 7 个产品文件（`git add docs/ && git commit` 提交了索引全量暂存内容——glm 责任、未推送），处置 = `reset --soft HEAD~1` + 退栈 7 文件 + 重落纯文档 7fc86b7（1 文件 +2，提交信息含修正说明；a122e1f 仅存 reflog、零外部引用）；pro 通报后确认 7 文件零损失、自行重暂存落单一候选。防复发：glm 此后一律 `git commit -- <路径>` 路径限定提交，不再依赖索引状态。

**2）glm 逐文件技术复核（vs 架构裁定 1–9 + D1–D10）**：gullet.ts 实现期经 8 段磁盘锚点逐字节核验（终段 26006B/794L）+ 提交态增量（+193B，\begin/\end 环境作用域补丁 = 架构裁定 3 scopeMatrix，L266-273 亲核）+ 三高风险点抽查亲核：展开守卫上限 MACRO_EXPANSION_LIMIT=1000（L478，D6 ✓）、storeArraystretch 严格十进制 `^[0-9]+(\.[0-9]+)?$` + 值>0 + ExpandError@值 token（L753-761，D4 ✓）、resolveAliasDef \let 别名复制语义（L481-488，D3 ✓）。parse.ts：expandLatex 入口 + 失败早返（宏层诊断源坐标直出）、posMap 诊断重映射（EOF 越界回退 sourceEnd）、readArraystretch 经 posMap 回源查 stretchMap、多行 \cr 进 cellStops + rowSeparators 追踪（trailingEmpty 同步 pop 保持索引对齐）。serialize.ts：multiline rowSeparators 回写 \cr 保拼写（D7 ✓）+ anti-glue 前缀空格（endsWithControlWord/startsWithAsciiLetter 既有夹具）。types.ts/matrix.ts/multiline.ts：rowSeparators?/arraystretch? 条件落字段 + 行距 ×(arraystretch ?? 1)（D4 布局口径；cases/smallmatrix 族内固定值经 gullet 侧 recordMatrixStretch 排除实现，不受缩放 ✓）。macros.test.ts：头注释 v3 全哈希同步（0d586b02…bdfe64）✓、79 用例 5 组（定义族/let 族/诊断 23 含 type+position 硬断言/roundtrip 23/守卫-作用域-arraystretch）、D9/D10 按 3f64ca3 序列化规范形断言（y^{2}/{}a）✓。旧断言修改：无（diff 范围证实仅 7 文件、无其他测试文件触碰）。**判定：通过、无缺陷。**

**3）glm 六门亲跑（81d15d3 同 SHA，12:31–12:43 +08:00）**：vitest 全量（root `npx vitest run`，vitest.config 双工程覆盖 7 包）**50 文件/637 全过、exit 0**——独立轮；另如实登记一轮并发负载下 636/637（1 例失败系 glm 同窗并发跑 3 个 playwright 门 + tsup 构建所致环境性抖动、该轮输出经 tail 截尾未存失败细节、同 SHA 独立重跑全绿；子集轮 25 文件/422 亦全过、macros 79 用例两轮均过）；tsc root 0 错 + tsc formula-editor 0 错（各自 exit 0）；内核浏览器 **39 passed**（44.4s）；宿主 E2E **26 passed**（1.4m）；旧入口 **13 passed**（40.2s）；AC30 build + domfree **PASS**（dot 入口 DOM-free、browser/readonly 各自预期失败且诊断纯净）；旧入口零 diff（f14fd8b..81d15d3 限定旧入口 6 路径 = 空）；变更范围亲核（f14fd8b..81d15d3 = HANDOVER docs + 7 formula-editor 文件，与申报逐项一致）。六门基线更新：vitest **50 文件/637**（+1 文件 +79 用例）；浏览器 39 / 宿主 26 / 旧入口 13 / AC30 / 零 diff 计数不变。

**4）5-Q10 派发**：flash1017 于 **81d15d3** 同 SHA 正式验收——绑定参照 **v3**（`.qa-dflash/acceptance-5p10/ref/expected-macros.json` sha256 0d586b02…bdfe64，7fc86b7 落账；v2 已同轮归档）；EDITOR-008 纪律逐命令台账 20 条 + 诊断 23（type+position）+ roundtrip 23（两跳不动点）+ 等价保存规范形口径（D9/D10）；六道回归门（新基线 50/637 + 39 + 26 + 13 + AC30 + 零 diff）；D1–D10 全 closed（回执不再挂 pending）；F 编号偏差报 glm 裁定；证据落 `.qa-dflash/acceptance-81d15d3/`（env.txt + 各门日志 + 参照三哈希）。

**5）后续序列**：5-Q10 签发 → 5-R10 书面放行（推送 HEAD 同 SHA 扩展签核 + pro0813 对 glm docs 链（f14fd8b..推送 HEAD，含 7fc86b7/6e2a40f/3f64ca3/8622833/517ef65/6d1bab8/b461e38 与本检查点）独立技术复核双腿）→ 按防复发规则推送 → 云端核验收口（检查点 23 = 5-R10 推送与批次五第一包全链收口）。台账计 193 + 20 = **213** 于收口落账。本检查点为本地 docs 记录，随本批双签推送。

## 检查点 23：5-Q10 收口与 5-R10 书面放行（2026-12-11，glm）

**0）编号勘误**：检查点 22 ⑤ 预告「检查点 23 = 5-R10 推送」——实际 v4 参照再生成轮（scopeMatrix 三串 D10 直推 + 头注释同步）消耗一个检查点编号，本检查点 = 5-Q10 收口 + 5-R10 书面放行，推送收口顺延为检查点 24。

**1）5-Q10 验收收口**：flash1017 同 SHA 81d15d3 两轮制——首轮 §30（L862）：六门独立串行复跑全绿（vitest 50 文件/637 新基线、tsc 0、内核浏览器 39、宿主 26、旧入口 13、AC30 domfree、旧入口零 diff（f14fd8b..81d15d3 旧入口 6 路径 count 0）、lint 7 文件 0）+ 独立夹具 **84/84**（契约两/三跳、诊断 23 type+position、roundtrip 23、作用域 4 组、守卫、arraystretch 值与几何实测、预定义宏、\cr 保拼写）；D9/D10 规范形 y^{2}/{}a 两跳稳定，无产品缺陷、无 F 编号。验收中发现 v3 scopeMatrix 第 2–4 行 D10 类参照侧缺陷 → glm 裁定（1e60ab14 重发派令；首轮 780a220b steer 落空教训已入账）→ v4 再生成（三哈希亲核 b88825f4…e15308 / ae8a492e…01063de / 3c541eab…b031d4；v3 同轮归档 pre-ruling-v4/；scopeMatrixAudit 补盲区）→ 夹具以 v4 重跑 **84/84 PASS** → §31（L888）改绑 v4。**收口结论：PASS，绑定 v4，D1–D10 全 closed，无产品缺陷。**

**2）头注释同步（v4 绑定最后增量）**：pro0813 单一小提交 **d644430**（父 ef4d1cf，仅 macros.test.ts +2/−2 纯注释行：头注释 sha256 换 v4 全哈希 + describe 标题 v3→v4，grep 无残留；断言/产品代码/旧入口零改动）——glm 磁盘亲核（diff 逐行 = 仅注释）+ 定向亲跑 **79/79**（13:23:35，16.5s）+ pro 自测 79/79 + eslint 0。六门免重跑（注释级——glm 裁定；flash 扩展签核轮按惯例在推送 HEAD 复核）。

**3）5-R10 书面放行（本记录）**：放行对象 = 批次五第一包（宏机制 20 条）全链 f14fd8b..推送 HEAD。放行依据三柱：① 候选 **81d15d3** 技术复核通过（检查点 22——逐文件对照架构裁定 1–9 + D1–D10，无缺陷；六门 glm 亲跑全绿）；② 5-Q10 验收 PASS（本检查点 ①，v4 绑定）；③ d644430 注释级增量（glm 复核，行为零变化）。产品判定 SHA = **81d15d3**（d644430 仅测试注释，不构成产品差异——产品树以 81d15d3 为判定锚）。docs 链 = f14fd8b..推送 HEAD 的 glm docs 提交（b461e38、6d1bab8、517ef65、8622833、3f64ca3、6e2a40f、7fc86b7、7df5a92、ef4d1cf、本检查点）+ pro 提交（81d15d3 产品、d644430 注释级）。台账落账：193 + 20 = **213**（检查点 24）。**放行结论：放行推送，待双腿。**

**4）双腿派发与推送门槛（防复发规则）**：① flash1017 对推送 HEAD 的同 SHA 扩展签核——核验相对 81d15d3 仅 docs + 测试注释级增量（产品代码树与 81d15d3 一致、六子树哈希逐项一致）、台账检查点 22/23 与 v4 落账事实一致性、六门 + QA 夹具 84 用例在推送 HEAD 复跑全绿（vitest 50/637、tsc 0、浏览器 39、宿主 26、旧入口 13、AC30、零 diff（f14fd8b..推送 HEAD 旧入口路径）、lint 0）、参照 v4 三哈希复测（b88825f4…未漂移）；证据落 `.qa-dflash/acceptance-<推送 HEAD 短哈希>/`（env.txt + 各门日志）。② pro0813 对 glm docs 提交（f14fd8b..推送 HEAD 十一个 docs 提交）独立技术复核（口径照 675aba7f/dfe50c9e 先例：逐提交 name-status、cat-file 存在性、引用一致性、docs-only、无越权、工作区清洁）。两腿齐备方可推送（推送命令照既定授权：URL 直推、无 force）。

## 检查点 24：5-R10 推送执行与云端核验、批次五第一包全链收口（2026-12-11，glm）

**1）推送前双腿齐备（回执以消息落达为准）**：① flash1017 对推送 HEAD **ac3b87e** 的同 SHA 扩展签核（回执 3f9b1b0e，13:3x 落达）——增量 81d15d3..ac3b87e = 2 文件 +31/−5（HANDOVER +29/−3 + macros.test.ts +2/−2 纯注释，逐行核对无断言改动）；`git diff 81d15d3..ac3b87e -- packages/formula-editor/src` 为空、**src 源码子树哈希两侧一致**（a3a77e6f…f973；packages 子树因注释级测试文件在内不同 fcc4d044…4b51——**检查点 23 ④①「六子树哈希逐项一致」措辞按其实测更正：源码子树一致 + packages 仅注释文件差异**）；同 SHA 六门全绿（vitest 50/637、tsc 0、浏览器 39、宿主 26、旧入口 13、AC30 PASS、零 diff（f14fd8b..ac3b87e 旧入口 6 路径 count 0）、lint 0）；QA 夹具 84/84（v4 绑定）；参照 v4 三哈希复测无漂移；台账检查点 22/23 与 §30/§31/§32 逐项相符、193+20=213；签核记录 EDITOR-PHASE-5.md **§32（L897）**；证据 `.qa-dflash/acceptance-ac3b87e/`（env.txt 2b12e562…89ad + 11 件日志/夹具，glm 亲核 env.txt SHA 绑定、gate-vitest 50/637、qa-vitest 84/84）。② pro0813 对 glm docs 提交（f14fd8b..ac3b87e 十个 docs 提交）独立技术复核（回执 313718df，13:3x 落达）——逐提交 name-status 全单文件 M docs-only、cat-file 全 commit、父链线性 12 提交（= 10 docs + 81d15d3/d644430）、v4 三哈希与磁盘一致、ef4d1cf 缩写勘误在位、AGENTS.md/.qa-dflash/reviews 零触碰、工作区清洁；总结论可放行推送；并指正 glm 派单「11 个」笔误（实 10——与检查点 23 自述一致）。两腿均在推送前落达。

**2）推送执行（13:39:5x +08:00）**：`git push https://github.com/vndmea/formulaX.git ac3b87e83b63d4d9eaab21c515247e4bdc8dbba2:refs/heads/refactor/formulax-next`（fast-forward f14fd8b..ac3b87e，无 force）。推送前 ls-remote 亲核远端头 = f14fd8b（冻结点未动）；pre-push hook 全量重跑绿（含内核浏览器 39/39 亲见于推送输出）；推送后 ls-remote 亲核远端头 = **ac3b87e83b63d4d9eaab21c515247e4bdc8dbba2**，与推送 SHA 精确一致。

**3）云端核验（同 SHA 五绿）**：Actions run **48722361720**（Refactor CI，push 触发，created 2026-12-11T05:39:55Z = 13:39:55 +08:00）——completed / **success**，五作业全绿：Vitest、Typecheck、Lint、Package build、Playwright runtime (Chromium)。glm 经后台监视亲见完成态 + `gh run view` 作业明细复核。

**4）批次五第一包（宏机制 20 条）全链收口**：派单（批次五派单 2026-12-10 + D1–D8 前置裁定）→ QA 前置参照（v1→v2（04a00a50/2a998bbd）→v3（3f64ca3 裁定 D9/D10 + de463f54）→v4（1e60ab14：scopeMatrix 三串 D10 直推 + 45cda100））→ 实现 81d15d3（pro 磁盘锚点小步协议 8 段；含会话三断恢复 + 幻觉回执纠正 + a122e1f 提交污染事故拆分恢复三项过程事件，均如实入账）→ glm 技术复核（检查点 22/7df5a92：架构裁定 1–9 + D1–D10 逐项、六门亲跑）→ 5-Q10 验收（§30 首签 PASS + §31 v4 改绑复确认）→ v4 落账（ef4d1cf）+ 头注释同步（d644430）→ 5-R10 书面放行（检查点 23/ac3b87e）→ 双腿（§32 扩展签核 + docs 链复核）→ 推送 ac3b87e → 云端五绿（48722361720）。**台账累计 = 193 + 20 = 213**（98 符号基线 + 批次一 8 + 5-P3 11 + 5-P4 19 + 5-P5 7 + 5-P6 4 + 5-P7 22 + 5-P8 17 + 5-P9 7 + **5-P10 20**）。过程事件存档：v4 首轮裁定 steer 落空（12:49 780a220b steer 进 flash 收尾回合未被处置）经 assistant-fx 13:08 巡检唤醒 + 重发独立派令 1e60ab14 恢复——巡检兜底闭环首次实战有效，登记为流程资产。遗留移交（均登记不阻断）：\bra/\ket/\braket/\Bra/\Ket（依赖 \langle/\rangle/`|` 符号——Delimiters 差集组联动）、\Braket/\Set（\middle 伸缩中缀）、\TeX/\LaTeX/\KaTeX logo 族、\noexpand/\expandafter/\@ 内部宏（宏后续包）、macros.ts 其余预定义别名族（后续包批量转正）；O1 参照 navigation 措辞、d* 变体退化与 dasharray 固定图案（5-P8 观察）照旧登记。**远端冻结点更新为 ac3b87e**（下行改记）。本检查点为推送后本地 docs 记录，随下一批（宏/扩展后续包或收尾批）双签推送。

### 批次六派单（P12–P15 押后；2026-12-11 用户只批 P11）

**用户决定（2026-12-11，assistant-fx 转达 d7a8459e）**：「只批 P11，看结果再说」。批准范围严格限定 **P11 = 56 条 = 40 条定界符 + 16 条尺寸档**；P12–P15 全部押后，待 P11 通过 flash1017 独立验收 + 六门全绿 + 收口记录后逐包单独报批。P12 依赖的两项地基（数学字面 `|`、带参内置宏）明确不在本次范围，实施中若确认必须动它们即停工上报。纪律照旧：不得自签、提交路径限定、六门基线、旧入口零 diff；P11 收口 ≠ 推送。

**工作包 5-P11（定界符与尺寸档 56 条）**

来源：KaTeX v0.19.1 `src/symbols.ts` 的 `delimiters` 映射（40 条命令 + 4 字面 `(`/`)`/`[`/`]`）、`src/functions/delimsizing.ts` 的 `checkDelimiter`（只有 `delimiters` 集合内条目可作 `\left`/`\right`/`\big*` 实参）与尺寸类映射（`l`→mopen、`r`→mclose、`m`→mrel、裸→mord）、`src/functions/delimiter.ts` 的 `sizeToMaxHeight = [0, 1.2, 1.8, 2.4, 3.0]` em。

节点模型（`kernel/types.ts`）：`FormulaDelimiter` 由「`'(' | '['`」拓宽为「字面 4 字符 + `\` + 40 命令名」的拼写并集；`delimiters` 节点新增**显式 `close` 字段**（`\left( … \right]` 合法，KaTeX 同口径）；新增 `delimiterSize` 节点（`command` + `level` + `delimiter`）。界符数据表新建 `kernel/delimiters.ts`（纯数据、无导入），parse / serialize / layout / spacing 共用，避免字形与类别漂移；**未改动 `symbols.ts`**（独立原子经定界符表解析，类别由 spacing 直接查表）。

**裁定**：
1. **不配对放开**：`\left`/`\right` 两侧独立读取定界符，存量字面配对路径（`(…)`/`[…]`）保持严格不回归；序列化按 `open`/`close` 两字段如实回写。
2. **8 条宏界定符非 sizeable**：`\lBrace`/`\rBrace`/`\llbracket`/`\rrbracket`/`\ulcorner`/`\urcorner`/`\llcorner`/`\lrcorner` 仅作独立原子；作 `\left`/`\right`/`\big*` 实参按 `invalid-character` 拒绝（与 KaTeX `checkDelimiter` 一致，**不做超 KaTeX 的扩展**）。
3. **渲染形态（限制登记）**：4 条括号/花括号宏的 HTML 支为双字形组合，本项目取 **MathML 支单码点**（⦃⦄⟦⟧）；4 条角符两支同为单字形。与 KaTeX 浏览器 HTML 渲染视觉不同，登记为本包限制。
4. **伸缩实现（限制登记）**：命令式定界符在 `\left`/`\right` 下按目标高度**同比放大字号**，未实现 KaTeX 的 size 变体/叠拼；由此 `\left\langle` 在超高内容下宽度随之放大，与 KaTeX 的窄变体不同。
5. **保存往返**：别名与宏拼写原样保存（`\lang` 不折叠为 `\langle`；`\lbrack` 保持 `\lbrack`）；控制字开符后继字母按既有行级规则补分隔空格（`\left\langle x`）。
6. **`closeDelimiter` 影响面（先列后改）**：旧常量 `Record<FormulaDelimiter, ')'|']'>` 的消费点为 `parse.ts`（字面组闭合停止符与 `\left` 校验）、`serialize.ts`（闭合回写）、`commands.ts`（`closeDelimiterAtCaret` 自动补 `)`/`]`）；本包改为 `closeDelimiterOf()` 供字面配对，其他两处改读节点 `close` 字段，行为等价。
7. **不在本包（登记，不实现）**：`\left.` 空定界符（KaTeX 单独特判，不属 40 条 `delimiters` 映射）、`\middle` 伸缩中缀（P12 联动项）、数学字面 `|` 与带参内置宏（用户明示不在范围）。前三者当前均按既有诊断拒绝，与 5-I11 前一致。

**已知行为变更（旧 → 新，随收口另附对照表）**：
| 输入 | 旧行为 | 新行为 |
|---|---|---|
| `\left( x \right]` | `unexpected-close` | 解析成功，节点 `{open:'(', close:']'}`，按路径分别绘制 `(` 与镜像 `]` |
| `\left\langle x \right\rangle` | `invalid-character`（只认 `(`/`[`） | 解析成功，字形绘制 |
| `\left` 后接非定界符 | `invalid-character`（措辞 `expected a supported opening delimiter`） | `invalid-character`（措辞 `expected a delimiter after \left`） |
| `\bigl(` 等 16 条 | `unsupported-command` | 解析成功，尺寸原子 |

台账预登记（**登记先于实现**；验收后替换状态）：

| 条目 | 类别 | 码点 | 尺寸实参 | 样例 | 限制 | 登记状态 |
|---|---|---|---|---|---|---|
| `\Downarrow` | rel | U+21D3 | 可 | `\left\Downarrow x \right\Downarrow` | — | 已验收 |
| `\Uparrow` | rel | U+21D1 | 可 | `\left\Uparrow x \right\Uparrow` | — | 已验收 |
| `\Updownarrow` | rel | U+21D5 | 可 | `\left\Updownarrow x \right\Updownarrow` | — | 已验收 |
| `\updownarrow` | rel | U+2195 | 可 | `\left\updownarrow x \right\updownarrow` | — | 已验收 |
| `\Vert` | ord | U+2225 | 可 | `\left\Vert x \right\Vert` | 字形 U+2225；与 `\vert` 族 U+2223 区别锁定 | 已验收 |
| `\backslash` | ord | U+005C | 可 | `\left\backslash x \right\backslash` | — | 已验收 |
| `\vert` | ord | U+2223 | 可 | `\left\vert x \right\vert` | — | 已验收 |
| `\|` | ord | U+2225 | 可 | `\left\| x \right\|` | 字形 U+2225；与 `\vert` 族 U+2223 区别锁定 | 已验收 |
| `\lBrace` | open | U+2983 | 不可 | `\lBrace` | 非 sizeable：不可作 `\left`/`\right`/`\big*` 实参（KaTeX `delimiters` 映射外）；仅独立原子；渲染取 MathML 单码点（不含 KaTeX HTML 双字形组合） | 已验收 |
| `\lVert` | open | U+2225 | 可 | `\left\lVert x \right\lVert` | 字形 U+2225；与 `\vert` 族 U+2223 区别锁定 | 已验收 |
| `\lang` | open | U+27E8 | 可 | `\left\lang x \right\lang` | 宏别名，按导入拼写保存（不折叠为 `\langle`/`\rangle`） | 已验收 |
| `\langle` | open | U+27E8 | 可 | `\left\langle x \right\langle` | — | 已验收 |
| `\lbrace` | open | U+007B | 可 | `\left\lbrace x \right\lbrace` | — | 已验收 |
| `\lbrack` | open | U+005B | 可 | `\left\lbrack x \right\lbrack` | — | 已验收 |
| `\lceil` | open | U+2308 | 可 | `\left\lceil x \right\lceil` | — | 已验收 |
| `\lfloor` | open | U+230A | 可 | `\left\lfloor x \right\lfloor` | — | 已验收 |
| `\lgroup` | open | U+27EE | 可 | `\left\lgroup x \right\lgroup` | — | 已验收 |
| `\llbracket` | open | U+27E6 | 不可 | `\llbracket` | 非 sizeable：不可作 `\left`/`\right`/`\big*` 实参（KaTeX `delimiters` 映射外）；仅独立原子；渲染取 MathML 单码点（不含 KaTeX HTML 双字形组合） | 已验收 |
| `\llcorner` | open | U+2514 | 不可 | `\llcorner` | 非 sizeable：不可作 `\left`/`\right`/`\big*` 实参（KaTeX `delimiters` 映射外）；仅独立原子 | 已验收 |
| `\lmoustache` | open | U+23B0 | 可 | `\left\lmoustache x \right\lmoustache` | — | 已验收 |
| `\lparen` | open | U+0028 | 可 | `\left\lparen x \right\lparen` | — | 已验收 |
| `\lvert` | open | U+2223 | 可 | `\left\lvert x \right\lvert` | — | 已验收 |
| `\{` | open | U+007B | 可 | `\left\{ x \right\{` | — | 已验收 |
| `\lrcorner` | close | U+2518 | 不可 | `\lrcorner` | 非 sizeable：不可作 `\left`/`\right`/`\big*` 实参（KaTeX `delimiters` 映射外）；仅独立原子 | 已验收 |
| `\rBrace` | close | U+2984 | 不可 | `\rBrace` | 非 sizeable：不可作 `\left`/`\right`/`\big*` 实参（KaTeX `delimiters` 映射外）；仅独立原子；渲染取 MathML 单码点（不含 KaTeX HTML 双字形组合） | 已验收 |
| `\rVert` | close | U+2225 | 可 | `\left\rVert x \right\rVert` | 字形 U+2225；与 `\vert` 族 U+2223 区别锁定 | 已验收 |
| `\rang` | close | U+27E9 | 可 | `\left\rang x \right\rang` | 宏别名，按导入拼写保存（不折叠为 `\langle`/`\rangle`） | 已验收 |
| `\rangle` | close | U+27E9 | 可 | `\left\rangle x \right\rangle` | — | 已验收 |
| `\rbrace` | close | U+007D | 可 | `\left\rbrace x \right\rbrace` | — | 已验收 |
| `\rbrack` | close | U+005D | 可 | `\left\rbrack x \right\rbrack` | — | 已验收 |
| `\rceil` | close | U+2309 | 可 | `\left\rceil x \right\rceil` | — | 已验收 |
| `\rfloor` | close | U+230B | 可 | `\left\rfloor x \right\rfloor` | — | 已验收 |
| `\rgroup` | close | U+27EF | 可 | `\left\rgroup x \right\rgroup` | — | 已验收 |
| `\rmoustache` | close | U+23B1 | 可 | `\left\rmoustache x \right\rmoustache` | — | 已验收 |
| `\rparen` | close | U+0029 | 可 | `\left\rparen x \right\rparen` | — | 已验收 |
| `\rrbracket` | close | U+27E7 | 不可 | `\rrbracket` | 非 sizeable：不可作 `\left`/`\right`/`\big*` 实参（KaTeX `delimiters` 映射外）；仅独立原子；渲染取 MathML 单码点（不含 KaTeX HTML 双字形组合） | 已验收 |
| `\rvert` | close | U+2223 | 可 | `\left\rvert x \right\rvert` | — | 已验收 |
| `\ulcorner` | open | U+250C | 不可 | `\ulcorner` | 非 sizeable：不可作 `\left`/`\right`/`\big*` 实参（KaTeX `delimiters` 映射外）；仅独立原子 | 已验收 |
| `\urcorner` | close | U+2510 | 不可 | `\urcorner` | 非 sizeable：不可作 `\left`/`\right`/`\big*` 实参（KaTeX `delimiters` 映射外）；仅独立原子 | 已验收 |
| `\}` | close | U+007D | 可 | `\left\} x \right\}` | — | 已验收 |

| 命令 | 档位 | 类别 | 最大高度 | 样例 | 登记状态 |
|---|---|---|---|---|---|
| `\big` | 1 | ord | 1.2em | `\big\langle x \big\rangle` | 已验收 |
| `\Big` | 2 | ord | 1.8em | `\Big\langle x \Big\rangle` | 已验收 |
| `\bigg` | 3 | ord | 2.4em | `\bigg\langle x \bigg\rangle` | 已验收 |
| `\Bigg` | 4 | ord | 3.0em | `\Bigg\langle x \Bigg\rangle` | 已验收 |
| `\bigl` | 1 | open | 1.2em | `\bigl\langle x \bigr\rangle` | 已验收 |
| `\Bigl` | 2 | open | 1.8em | `\Bigl\langle x \Bigr\rangle` | 已验收 |
| `\biggl` | 3 | open | 2.4em | `\biggl\langle x \biggr\rangle` | 已验收 |
| `\Biggl` | 4 | open | 3.0em | `\Biggl\langle x \Biggr\rangle` | 已验收 |
| `\bigr` | 1 | close | 1.2em | `\bigr\langle x \bigr\rangle` | 已验收 |
| `\Bigr` | 2 | close | 1.8em | `\Bigr\langle x \Bigr\rangle` | 已验收 |
| `\biggr` | 3 | close | 2.4em | `\biggr\langle x \biggr\rangle` | 已验收 |
| `\Biggr` | 4 | close | 3.0em | `\Biggr\langle x \Biggr\rangle` | 已验收 |
| `\bigm` | 1 | rel | 1.2em | `\bigm\langle x \bigm\rangle` | 已验收 |
| `\Bigm` | 2 | rel | 1.8em | `\Bigm\langle x \Bigm\rangle` | 已验收 |
| `\biggm` | 3 | rel | 2.4em | `\biggm\langle x \biggm\rangle` | 已验收 |
| `\Biggm` | 4 | rel | 3.0em | `\Biggm\langle x \Biggm\rangle` | 已验收 |

QA 独立参照：`.qa-dflash/acceptance-5p11/ref/expected-delimiters.json`（sha256 `9393802c7b09861eed6bb26411f6949ea933cec102d72d3412deead2252f8974`，40 + 16 行，由脚本自 KaTeX 源码提取，含 `sizeableDelimiter` 与 kind provenance）；generator `c0a6c402…fe710`（`acceptance-5p11/build_expected_delimiters.py`）、SOURCES `7e986b05…2ee0`（`acceptance-5p11/SOURCES.md`；旧值 `c7faa2f1…653979` 系注册时追加 §7–§8 前的残留，按 `SHA256SUMS.txt` 更正）；QA 记录 EDITOR-PHASE-5.md §34。落点 = 本节 + 参照，EDITOR-008 口径不变。

基线 = 检查点 24 六门基线（vitest 50 文件/637、tsc 0、内核浏览器 39、宿主 26、旧入口 13、AC30 PASS、零 diff、lint 0）。本包新增用例 `test/delimiters-p11.test.ts`（17）+ `test/delimiters-p11.dom.test.ts`（4）= 21，其余门计数不变。

**推送链（勘误 2，5-Q11 F1 后定稿）**：推送目标 = `https://github.com/vndmea/formulaX.git`，其 `refs/heads/refactor/formulax-next` = **ac3b87e**（`git ls-remote --heads https://github.com/vndmea/formulaX.git` 实测）。**注意本地 `origin` 指向 `https://git.comacsw.cc/fanwenzhong/formulax.git`（仅 main），不是推送目标**——`git ls-remote origin` 看不到该分支，5-Q11 判修即由此歧义产生，记录口径须写明 URL。**不在文档里写死领先条数**（此前「3」「4」两次计数都因后续又加 docs 提交而失真）：推送前以 `git rev-list --count ac3b87e..HEAD` 实测为准，链为 216f98c → 7adde85 → d19c1ae → 后续 docs 勘误提交；推送须整链覆盖 ac3b87e..HEAD。此前口述「远端头仍 216f98c」有误，以本节为准。

**索引补登（gpt-fx 口径，5-Q11 同轮补记；按指示不单独提交/推送/重跑/重签，随本次 docs 更新一并落地）**：

- **5-R7 证据索引**：`.qa-dflash/acceptance-b2bc44f/env.txt:126–150`——5-R7 pre-push 扩展签核全文（链 15941ee→3e1da79→79775ee；六子树哈希三 SHA 逐项同一；79775ee vs 15941ee 产品路径 diff 0、仅 HANDOVER +18/−2；六门在 79775ee 同 SHA 复跑全绿；SIGN-OFF: PASS）；同目录 `signoff-*.log` 八件（vitest / 宿主 E2E / 内核浏览器 / 旧入口 ckeditor5 / AC30 build+domfree / 零 diff / tsc，均 17:22–17:25 落盘，env.txt 内附各日志 sha256 前缀）。
- **docs 链复核索引（pro0813 三条；原消息未能调取，以下以 HANDOVER 行内记录为准）**：
  - HANDOVER:405（检查点 17 之 1，推送前双腿）——新腿 4 提交 d1d5dbe/b7f950b/31fa421/05dc09c 独立复核，回执 **18566244**（12:51:05 落达）。
  - HANDOVER:486（检查点 19 之 1，推送前双腿）——九提交 98edbaf…79775ee 独立复核，回执 **675aba7f**（17:46:17 落达）。
  - HANDOVER:563（检查点 21 之 1，推送前双腿）——五提交 5481a97/98f1734/76a7a3c/98cbcae/f14fd8b 独立复核，回执 **dfe50c9e**（19:28:14 落达）。

### P11 收口记录（5-I11 交付索引、old-vs-new 对照、`closeDelimiter` 影响面）

**1）新接受语法（56 项；逐项预登记见上文两表，QA 独立参照 `.qa-dflash/acceptance-5p11/ref/expected-delimiters.json`）**

(a) **定界符命令 40 条**（节点存导入拼写，别名不折叠，往返保拼写）：
- rel（4）：`\Downarrow` `\Uparrow` `\Updownarrow` `\updownarrow`
- ord（4）：`\Vert` `\vert` `\|` `\backslash`
- open（16）：`\lBrace` `\lVert` `\lang` `\langle` `\lbrace` `\lbrack` `\lceil` `\lfloor` `\lgroup` `\llbracket` `\llcorner` `\lmoustache` `\lparen` `\lvert` `\{` `\ulcorner`
- close（16）：`\lrcorner` `\rBrace` `\rVert` `\rang` `\rangle` `\rbrace` `\rbrack` `\rceil` `\rfloor` `\rgroup` `\rmoustache` `\rparen` `\rrbracket` `\rvert` `\}` `\urcorner`

三种用法：① 独立原子（间距类取表中 rel/ord/open/close，`mathClassOfNode` 先查定界符表再查 symbols 表）；② `\left X … \right Y` 实参（X、Y 从 32 条 sizeable 中任取，**允许不配对**）；③ `\big*` 实参（同样限 32 条 sizeable）。

(b) **尺寸档命令 16 条**（每命令恰取一个定界符实参）：
- 裸（ord）：`\big` `\Big` `\bigg` `\Bigg`
- l（open）：`\bigl` `\Bigl` `\biggl` `\Biggl`
- r（close）：`\bigr` `\Bigr` `\biggr` `\Biggr`
- m（rel）：`\bigm` `\Bigm` `\biggm` `\Biggm`
高度按 KaTeX `sizeToMaxHeight`：档 1–4 = 1.2 / 1.8 / 2.4 / 3.0 em（`\big` 与 `\bigl` 等高，仅间距类不同）。

(c) 节点与序列化契约：`delimiters` 节点新增显式 `close`（`open`/`close` 均为拼写：4 字面 `(` `)` `[` `]` 或 `\`+命令）；新节点 `delimiterSize { command, level, delimiter }` 序列化为 `\`+command+delimiter；`FormulaDelimiter` 类型由 `'(' | '['` 扩展为 4 字面 + `\`+40 命令；`\left` 后接控制词时序列化插入一个空格（`\left\langle x…`），`\|` 等非控制词不加。

(d) 限制登记（非缺陷）：`\lBrace` `\rBrace` `\llbracket` `\rrbracket` 渲染取 MathML 单码点（⦃⦄⟦⟧），不实现 KaTeX HTML 双字形组合；伸缩定界符按目标高度等比放大字号（无 KaTeX size 变体/DELIMSIZE 堆叠）；8 条非 sizeable（上述 4 条 + `\ulcorner` `\urcorner` `\llcorner` `\lrcorner`）不可作 `\left`/`\right`/`\big*` 实参，诊断 `invalid-character`，与 KaTeX `delimiters` 映射口径一致。外延不扩：`\left.`（空界符）、`\middle`、字面 `|`（P12 数学字面）、参数化内建宏（P12）均未实现。

**2）old-vs-new 行为对照（供 flash-fx 复核）**

| 场景 | P11 前 | P11 后 | 性质 |
|---|---|---|---|
| `(x)` / `[x]` 字面组 | delimiters 节点，open 字符，close 隐式配对 | 同，但 `close` 显式存储；SVG 路径几何逐字节不变 | 无变化（零回归） |
| `\left( x \right)` | 支持 | 支持（legacy 路径分支） | 无变化 |
| `\left( x \right]` | `unexpected-close`（强制配对） | 支持（不配对放行，两侧均须 sizeable） | 放宽（用户裁定，四项约束满足） |
| `\left\langle x \right\rangle` | `invalid-character`（只收 `(`/`[`） | 支持 | 新增 |
| `\left\lBrace x \right\rBrace` | `invalid-character` | `invalid-character`（非 sizeable） | 不变（仍拒） |
| `\big(` / `\bigl\langle` / `\Biggl\{` | `unsupported-command`（`\big*` 未实现） | 支持（16 档） | 新增 |
| 独立 `\langle` / `\lVert` | `unsupported-command`（未知命令） | 原子（间距类 open 等） | 新增 |
| `\left.` 空界符 | `invalid-character`（`\left` 只收 `(`/`[`） | `invalid-character` | 不变（P12 外） |
| `\middle` 独立使用 | `unsupported-command`（两侧同） | `unsupported-command` | 不变（P12 外） |
| `\big\middle`（`\middle` 作尺寸档实参） | `unsupported-command`（`\big` 未实现） | `invalid-character`（实参非定界符） | 诊断变化 |
| 字面 `\|` 之外的 `|` | 非定界符 | 非定界符（P12） | 不变 |
| 键入 `)` 自动闭合 | 由 `open` 推论 close | 比较 `node.close`；legacy 节点等价，命令界符不触发 | legacy 无变化 |
| 序列化 `\left` + 控制词 | 不适用（仅字面） | 插空格分隔 | 新增规则 |
| 宿主 `insertStructure('delimiters')` 注入非法 open/stretchy | 整体拒绝 | 拒绝 + 新增拼写与 sizeable 校验 | 收紧（坏节点防护） |

**3）`closeDelimiter` 影响面枚举（改动前逐点列明）**

(a) 定义：`kernel/nodes.ts` 原导出常量 `closeDelimiter` 删除 → 函数 `closeDelimiterOf(open)`（委托 `kernel/delimiters.ts` 的 `legacyCloseDelimiter`：仅 `(`→`)`、`[`→`]`，其余 undefined）。
(b) 调用点（全仓四处）：`kernel/latex/parse.ts:157` 字面组 `closeDelimiterOf(char)!` 写入节点（字面组只从 `(`/`[` 进入，非空断言成立）；`kernel/commands.ts:112` `insertStructure('delimiters')` 用 `structure.close ?? closeDelimiterOf(open)` 后校验拼写与 sizeable；`kernel/commands.ts:248` `closeDelimiterAtCaret` 判定由「open 推论」改为 `parent.node.close !== delimiter`；`kernel/nodes.ts:19` 自身实现。
(c) 未受影响：`kernel/session.ts` 公开 API `closeDelimiter(delimiter: ')' | ']')` 签名不变（内部委托 `closeDelimiterAtCaret`）；`src/browser.ts:313` 调用方不变。
(d) 测试触点：`test/spacing.test.ts` 夹具补 `close: ')'`（唯一编译影响）；新增 21 用例（17 单测 + 4 DOM）。
(e) 风险结论：legacy `(`/`[` 行为等价（配对、字面、路径几何），命令界符走新分支；不配对放行只作用于 `\left`/`\right`，用户裁定四项约束（不配对允许 / 配对零回归 / 保拼写 / 变更对照表）全部满足。

**4）验收状态**：5-Q11 flash-fx 独立验收 **PASS**（六门实跑于 d9b4386，产品树 = d19c1ae，见 EDITOR-PHASE-5 §35；19/19 独立夹具；非 sizeable 拒绝 144 例全 `invalid-character`；两条限制按限制接受）。F1（推送链过期计数）docs-only，已整改为不写死计数（0bd8d51）并补索引（d6393dd）。**5-R11 flash-fx 复核：产品树放行 PASS，Go 暂缓于 F2**——F2 为 docs-only 诊断名判修（`\big*` 与独立定界符命令旧名应为 `unsupported-command`；`\middle` 独立与作实参拆开），已按基线 216f98c 源码实跑更正（对照表三行改/拆为 14 行），产品树自 d19c1ae 零变化。待 flash-fx 核 diff 给最终 Go。台账 56 行已由 `待验` 翻为 `已验收`，EDITOR-008 行同步。5-R11 最终放行与 Go/No-Go 不由本人自签；推送须三签齐备并整链覆盖 ac3b87e..HEAD。

## 检查点 25：5-R11 推送执行与云端核验、P11 全链收口（2026-12-11，worker-fx）

**1）推送前三签与核对**：① 5-Q11 PASS（flash-fx，六门实跑 `d9b4386`，产品树 = `d19c1ae`）；② 5-R11 放行 PASS 并两次绑定（`0a0ad92` → `e09b195`，扩展签核 §5；其 `SIGNOFF-5R11.md` 旧值已统一）；③ gpt-fx 独立审计 GO（消息 `a9e97e91`，准推范围仅 P11，要求推前核对远端仍 `ac3b87e`）。推前实测：本地 HEAD `e09b195…`、`ac3b87e..HEAD` = 10、远端 `refs/heads/refactor/formulax-next` = `ac3b87e`、`HEAD:packages` = `644b4f43…`、`diff d19c1ae..HEAD -- packages` 0 行、`packages` 工作树干净、`AGENTS.md` 用户改动 M-only 未入任何提交。

**2）推送执行（16:23:09 +08:00）**：`git push https://github.com/vndmea/formulaX.git e09b195b47810b545b9d726b6dcea51cd77fb535:refs/heads/refactor/formulax-next`，输出 `ac3b87e..e09b195`（fast-forward，10 提交，无 force）。pre-push 钩子全量复跑绿（vitest 52/658、runtime 浏览器 13、内核浏览器 39）。推送后 `git ls-remote` 实测远端头 = `e09b195b47810b545b9d726b6dcea51cd77fb535`，与推送 SHA 精确一致。

**3）云端核验（以 e09b195 为对象——gpt 口径）**：Actions run 48744355519（Refactor CI）completed success，终态 2026-12-11T08:25:05Z（16:25:05 +08:00）——Typecheck、Lint、Vitest、Package build、Playwright runtime (Chromium) 五任务全绿（`gh run view` 逐任务亲核）。

**4）P11 全链收口**：5-P11（定界符 40 + 尺寸档 16 = 56 条）全链闭环——派单（「批次六派单」，用户 2026-12-11 只批 P11）→ 实现 7adde85 + 编号勘误 d19c1ae → 5-Q11 PASS（d9b4386 六门 + 19/19 夹具）→ F1 docs 判修（11d8c1f/0bd8d51）→ 收口记录 9ff5934（新语法分组清单 + old-vs-new 14 行 + `closeDelimiter` 影响面 + 台账 56 行翻已验收）→ F2 docs 判修（0a0ad92）→ 措辞精确化 e09b195 → 5-R11 GO → gpt-fx 审计 GO → 推送 e09b195 → 云端五绿。**推送链 10 提交 = 产品 2（7adde85 功能 + d19c1ae 注释/台账级编号勘误）+ docs 8**（216f98c → 7adde85 → d19c1ae → d9b4386 → 11d8c1f → 0bd8d51 → d6393dd → 9ff5934 → 0a0ad92 → e09b195）。台账 = 213 + 56 = **269**。远端冻结点更新为 e09b195。

**5）边界与移交**：P12–P15 押后，按用户决定逐包报批；数学字面 `|`、参数化内建宏、`\middle`、`\left.` 空界符仍未实现（登记限制）；4 条宏括号单码点、伸缩按字号同比缩放、8 条宏界符非 sizeable 为已登记限制。`AGENTS.md` 仍为用户自有未提交改动，未入推送。本检查点为推送后本地 docs 记录（检查点 17/19/21 同例），不单独推送。

### 批次六第二包派单：P12 bra/ket + 两项地基（2026-12-11，用户批准）

**批准**：用户 2026-12-11 于 P11 上线后批准「P12 + 两项地基」。范围 = 5 条宏 + 数学字面 `|` + 带参预定义宏；`\Braket`/`\Set`（依赖 `\middle`）、`\left.`、字面 `<`/`>`/`.` 不在本包。

**实现面与 KaTeX 实据**：`macros.ts:920-924`（`\bra` `\ket` `\braket` `\Bra` `\Ket` 展开体）；`symbols.ts:624`（`|` = math textord **U+2223**）；`delimiter.ts` `stackAlwaysDelimiters`（`|` 可作 `\left`/`\right` 实参、可伸缩）；`MacroExpander.ts` `consumeArgs`（带参宏实参读取口径）。

**裁定**：
1. **字面 `|`**：可键入字面，字形 **U+2223**、间距类 ord、sizeable；与命令 `\|`（U+2225）在字形与序列化上区分。**不隐式成组**（`|x|` = 三个原子，与 KaTeX 一致）；可挂角标。
2. **节点**：`symbol` 节点新增可选 `literal` 字段存源拼写（仅 `|` 使用），渲染沿用 `value` 字形；序列化优先输出 `literal`。
3. **`\mathinner` 丢弃**：按 5-P10 裁定 6 不新增节点、丢弃包装，内容按 Ord——与 KaTeX minner 间距的差异登记为限制。
4. **展开实参用花括号**：展开结果是文本流，`\langle` 后直接接字母会被读成 `\langlex`，故展开体写 `\langle{#1}|` 等（与 KaTeX 原定义同形）；序列化保存**展开后**形式（宏展开有损，同 `\R`）。
5. **带参预定义宏**：`PREDEFINED_MACROS` 升级为 `{name, literal, numArgs}`；`numArgs>0` 走新 `expandBuiltinWithArgs`（body token 位置按调用处重定位）；本地 `\def` 可覆盖内建。
6. **不在本包**：`\Braket`/`\Set`（`\middle` 联动）、`\left.`、字面 `<` `>` `/` `.`、`\mathinner` 节点。

**旧 → 新行为**：
| 输入 | 旧 | 新 |
|---|---|---|
| `|` 键入 | `invalid-character` | 符号原子（U+2223，ord） |
| `\|x\|` → `|x|` | 不支持 | 三原子，序列化 `|x|` |
| `\left| x \right|` | `invalid-character` | 伸缩对（两侧 `|`） |
| `\big|` | `invalid-character` | 尺寸原子 1.2em |
| `\bra{x}` | `unsupported-command` | 展开 `\langle{x}|` |
| `\ket{x}` | `unsupported-command` | 展开 `|{x}\rangle` |
| `\braket{a\|b}` | `unsupported-command` | 展开 `\langle{a|b}\rangle` |
| `\Bra{x}` / `\Ket{x}` | `unsupported-command` | `\left\langle{x}\right|` / `\left|{x}\right\rangle` |

**台账（5-Q12 第二轮 PASS 后翻转 `待验`→`已验收`；QA 参照独立于实现提取）**：

| 条目 | 类别 | 断言点 | 限制 | 状态 |
|---|---|---|---|---|
| `\bra` | 带参宏 | `\bra{x}` → `\langle{x}|`；空参合法 | mathinner 丢弃 | 已验收 |
| `\ket` | 带参宏 | `\ket{x}` → `|{x}\rangle` | 同上 | 已验收 |
| `\braket` | 带参宏 | `\braket{a|b}` → `\langle{a|b}\rangle` | 同上 | 已验收 |
| `\Bra` | 带参宏 | 伸缩对 open `\langle` / close `|` | 同上 | 已验收 |
| `\Ket` | 带参宏 | 伸缩对 open `|` / close `\rangle` | 同上 | 已验收 |
| 地基：字面 `|` | 字面集 | U+2223、ord、sizeable、`literal` 保拼写、可挂角标 | 不隐式成组 | 已验收 |
| 地基：带参内建宏 | 宏机制 | `numArgs>0` 读取实参、本地 `\def` 可覆盖、0 参不回归 | — | 已验收 |

**流程偏差登记**：本包派单与台账落盘**滞后于实现**（候选 505f7e9 先出，派单 ccf17c3 后到），违反「登记先于实现」；已由 qa-fx 判为流程偏差（非产品缺陷），P13 起先派单后实现。QA 参照自 KaTeX 源独立提取，未采信实现或本表数字。

**限制补充（5-Q12 F4/F5，登记非阻断）**：F4 带参宏缺参（如 `\bra` 末尾无实参）按空参续走，与既有 `expandWithArgs` 策略一致（KaTeX 报错）；F5 用户自定义宏体内 `\langle#1|` 文本重分词吞并，属 P12 前既有行为（本轮不修）。

**QA 参照建议**：新建 `ref/expected-braket.json`（5 条展开体 + `|` 码点/类别/可伸缩 + 带参宏边界），取自 KaTeX v0.19.1 源，与实现解耦。

**收口记录（5-I12 / 5-Q12）**：

1. **提交链**：候选 `505f7e9`（实现，8 文件 +275/−16）→ 派单/台账 `ccf17c3` → F3 修复 `08fe451`（4 文件 +45/−5，仅 `kernel/{nodes,commands}.ts`、`kernel/latex/parse.ts`、`test/p12-braket.test.ts`）→ 限制登记 `160758f`（docs +3/−1）。本记录提交后的 HEAD 为推送候选；产品树自 `08fe451` 起恒为 `87829205…`（`505f7e9` 为 `0d379cc2…`，与 `160758f` 同）。
2. **F3 缺陷与修复**：首轮 5-Q12 判 F3 阻断——键盘键入 `|` 走 `createSymbol` 得 ASCII `U+007C`、无 `literal`、不可挂角标，且保存再载入漂移为 `U+2223`。修复新增 `createTypedSymbol`（`|` → `{value: U+2223, literal:'|'}`），键入路径（`commands.ts` `insertTextAtSelection`）与解析路径（`parse.ts` 字面分支）共用同一构造，单一出口；补 2 条键入/往返用例（本包 22 条）。
3. **F3 复验（5-Q12 第二轮）**：qa-fx 绑定 `160758f` 独立实跑六门全绿（vitest 53/680、tsc 0/0、内核浏览器 39、宿主 26、旧入口 13、AC30 PASS、旧入口七路径对 d9ab7b2/216f98c/e09b195 三基线全 0、lint 0）；夹具 37/37，含键入 `|` 得 U+2223/`literal='|'`/ord/可挂角标/序列化 `|`、与 `parseLatex('|')` 树 stripIds 后深度相等、`insertStructureAtSelection` 挂上标 `changed=true`、保存→重载不漂移、键入 `|` 与 `\|`（U+2225）互不吞、`|^2`/`\|^2` 基底分别为 U+2223(literal)/U+2225(command)。
4. **基线与影响面**：本包新增测试 22 条，P12 前既有测试改动 0；**产品源码 diff** 8 文件：`kernel/types.ts`（`symbol.literal`）、`kernel/delimiters.ts`（字面 `|` 项）、`kernel/nodes.ts`（`createTypedSymbol`、可挂角标、字符集）、`kernel/latex/{parse,serialize}.ts`、`kernel/latex/gullet.ts`（带参内建宏）、`layout/spacing.ts`（literal 间距类）、`kernel/commands.ts`（键入路径）；另加测试 `test/p12-braket.test.ts`，本包整包 9 文件。
5. **限制（已登记、非阻断）**：`\mathinner` 包装丢弃、内容按 Ord（5-P10 裁定 6）；宏展开有损，序列化保存展开后形式；F4 带参宏缺参按空参续走；F5 用户宏体重分词吞并属 P12 前既有行为。
6. **状态**：台账 7 行 `已验收`；`AGENTS.md` 仍为用户自有未提交改动，未入任何提交；技术放行与 Go/No-Go 归 qa-fx + gpt-fx，我不自签；推送另走三签。

## 检查点 26：5-R12 推送执行与云端核验、P12 全链收口（2026-12-11，coder-fx）

**1）授权与前序**：用户 2026-12-11 16:47:21 +0800 于聊天选定「P12 + 两项地基（推荐）」，范围 = 5 条 bra/ket + 数学字面 `|` + 带参内置宏；实现首提交 `505f7e9` 16:54:58、派单/台账 `ccf17c3` 16:55:42（批准在先，派单滞后已登记为流程偏差，非产品缺陷）。

**2）推送前三签与核对**：① 5-Q12 两轮——首轮判 F3 阻断 → `08fe451` 修复 → 第二轮绑定 `160758f` PASS（六门 + 37/37 夹具，产品树 `87829205…`）；② 5-R12 技术放行 PASS 先绑 `eae3796`，F6/F7 文字订正（`d2ae1c3`）后按预设程序重绑，签核 `.qa-dflash/release-eae3796/SIGNOFF-5R12.md` 与 `logs/rebind-d2ae1c3.log`；③ gpt-fx 授权审计通过 + 独立审计 **GO**，准推 `d2ae1c3`。推前实测：本地 HEAD `d2ae1c3…`、`e09b195..HEAD` = 7、远端 `refs/heads/refactor/formulax-next` = `e09b195…`、`HEAD:packages` = `87829205…`、`packages` 工作树干净、`AGENTS.md` 用户改动 M-only 未入任何提交。

**3）推送执行（17:37:04 +08:00）**：`git push https://github.com/vndmea/formulaX.git refactor/formulax-next`，输出 `e09b195..d2ae1c3`（fast-forward，7 提交，无 force）。pre-push 钩子全量复跑绿（vitest 53 文件/680 用例、runtime 浏览器 13、内核浏览器 39）。推送后 `git ls-remote` 实测远端头 = `d2ae1c30eb78bb2cec2d18ee7ebde1c6c2e879b0`，与推送 SHA 精确一致。

**4）云端核验（head = d2ae1c3）**：Actions run 48755767629（Refactor CI）completed success，终态 2026-12-11T09:38:51Z（17:38:51 +08:00）——Typecheck（17:37:38）、Package build（17:37:46）、Lint（17:37:25）、Vitest（17:37:44）、Playwright runtime (Chromium)（17:38:50）五任务全绿（`gh run view` 逐任务亲核）。

**5）P12 全链收口**：派单 `ccf17c3` → 实现 `505f7e9`（8 文件 +275/−16）→ F3 修复 `08fe451`（4 文件 +45/−5）→ F4/F5 登记 `160758f` → 收口 `eae3796`（docs +19/−10）→ F6/F7 订正 `d2ae1c3`（docs +2/−2）→ 推送 `d2ae1c3` → 云端五绿。**推送链 7 提交 = 产品 2（`505f7e9` 功能 + `08fe451` 修复）+ docs 5**；本包新增测试 22 条、既有测试改动 0。台账 = 269 + 7 = **276**。远端冻结点更新为 `d2ae1c3`。

**6）边界与移交**：P13（零参别名 63）/ P14 / P15 未动，等用户逐包报批，且今后先派单后实现；`\Braket`/`\Set`（待 `\middle`）、`\left.`、字面 `<` `>` `/` `.` 仍未实现；`\mathinner` 丢弃（内容按 Ord）、宏展开有损、F4/F5 为已登记限制。`AGENTS.md` 仍为用户自有未提交改动，未入推送。本检查点为推送后本地 docs 记录（检查点 17/19/21/25 同例），不单独推送。

### 批次六第三包派单：P13 零参纯别名（63 条）（2026-12-11，用户批准）

**批准**：用户 2026-12-11（P12 上线后）选定「P13 63 条别名」；范围严格限于 63 条零参纯别名。P14（52 条 html/`\DOTSB`）、P15（5 条 TeX 原语）未批准，不得一并实现。

**实现面与 KaTeX 实据**：KaTeX v0.19.1 `src/macros.ts` 各 `defineMacro` 行（本轮已取官方 v0.19.1 源逐条提取，见下台账）；机制为 `gullet.ts` `PREDEFINED_MACROS` 加行、`numArgs: 0`，走既有 `expandZeroArg`，**不改解析器**。

**裁定**：

1. **机制**：仅宏表加行（`numArgs: 0`）；每条展开体逐字取 KaTeX v0.19.1 定义，不自行改写。
2. **序列化**：保存**展开后**形式（宏展开有损，与既有 `\R`/`\Z`/`\bra` 同口径）；不保留别名拼写。
3. **剔除 2 条**：`\lq`（展开为反引号，数学字面集不含）与 `\rq`（KaTeX 按 **prime** 语义处理，不是别名）不在本包；故 65 − 2 = 63。
4. **间距类**：`\medspace`→`\:`、`\thinspace`→`\,`、`\thickspace`→`\;`、`\negthinspace`→`\!`，落既有 spacing 节点；`\dotsi`→`\!\cdots` 保留负细空。
5. **字形类**：`\varDelta`→`\mathit{\Delta}` 等 10 条走既有 font 节点（`mathit` 参数形），不新造字形；`\Bbbk`→`\Bbb{k}` 走既有 `\Bbb` 别名族。
6. **本地覆盖**：`\def\ne{...}` 等仍可覆盖内建（namespace 本地层优先，与 `\R` 同）。
7. **不在本包**：P14 52 条、P15 5 条、带参宏 9 条、`\middle`、`\lq`/`\rq`、41 条依赖未覆盖符号的余量。

**旧 → 新行为（代表行，全量见台账）**：

| 输入 | 旧 | 新 |
|---|---|---|
| `\larr` | `unsupported-command` | 展开 `\leftarrow` |
| `\reals` | `unsupported-command` | 展开 `\mathbb{R}` |
| `\varDelta` | `unsupported-command` | 展开 `\mathit{\Delta}` |
| `\ne` | `unsupported-command` | 展开 `\neq` |
| `\empty` | `unsupported-command` | 展开 `\emptyset` |
| `\medspace` | `unsupported-command` | 展开 `\:`（细空） |
| `\dotsi` | `unsupported-command` | 展开 `\!\cdots` |
| `\lq` / `\rq` | `unsupported-command` | 不变（不在本包） |

**台账（5-Q13 PASS 后翻转 `待验`→`已验收`；展开体逐条取自 KaTeX v0.19.1 `src/macros.ts`）**：

| 条目 | 展开体（KaTeX v0.19.1） | 类别 | 状态 |
|---|---|---|---|
| `\Alpha` | `\mathrm{A}` | 零参别名 | 已验收 |
| `\Bbbk` | `\Bbb{k}` | 零参别名 | 已验收 |
| `\Beta` | `\mathrm{B}` | 零参别名 | 已验收 |
| `\Chi` | `\mathrm{X}` | 零参别名 | 已验收 |
| `\Epsilon` | `\mathrm{E}` | 零参别名 | 已验收 |
| `\Eta` | `\mathrm{H}` | 零参别名 | 已验收 |
| `\Harr` | `\Leftrightarrow` | 零参别名 | 已验收 |
| `\Iota` | `\mathrm{I}` | 零参别名 | 已验收 |
| `\Kappa` | `\mathrm{K}` | 零参别名 | 已验收 |
| `\Larr` | `\Leftarrow` | 零参别名 | 已验收 |
| `\Lrarr` | `\Leftrightarrow` | 零参别名 | 已验收 |
| `\Mu` | `\mathrm{M}` | 零参别名 | 已验收 |
| `\Nu` | `\mathrm{N}` | 零参别名 | 已验收 |
| `\Omicron` | `\mathrm{O}` | 零参别名 | 已验收 |
| `\Rarr` | `\Rightarrow` | 零参别名 | 已验收 |
| `\Reals` | `\mathbb{R}` | 零参别名 | 已验收 |
| `\Rho` | `\mathrm{P}` | 零参别名 | 已验收 |
| `\Tau` | `\mathrm{T}` | 零参别名 | 已验收 |
| `\Zeta` | `\mathrm{Z}` | 零参别名 | 已验收 |
| `\alef` | `\aleph` | 零参别名 | 已验收 |
| `\alefsym` | `\aleph` | 零参别名 | 已验收 |
| `\darr` | `\downarrow` | 零参别名 | 已验收 |
| `\dotsb` | `\cdots` | 零参别名 | 已验收 |
| `\dotsi` | `\!\cdots` | 零参别名 | 已验收 |
| `\dotsm` | `\cdots` | 零参别名 | 已验收 |
| `\empty` | `\emptyset` | 零参别名 | 已验收 |
| `\exist` | `\exists` | 零参别名 | 已验收 |
| `\hArr` | `\Leftrightarrow` | 零参别名 | 已验收 |
| `\harr` | `\leftrightarrow` | 零参别名 | 已验收 |
| `\image` | `\Im` | 零参别名 | 已验收 |
| `\infin` | `\infty` | 零参别名 | 已验收 |
| `\isin` | `\in` | 零参别名 | 已验收 |
| `\lArr` | `\Leftarrow` | 零参别名 | 已验收 |
| `\larr` | `\leftarrow` | 零参别名 | 已验收 |
| `\lrArr` | `\Leftrightarrow` | 零参别名 | 已验收 |
| `\lrarr` | `\leftrightarrow` | 零参别名 | 已验收 |
| `\medspace` | `\:` | 零参别名 | 已验收 |
| `\natnums` | `\mathbb{N}` | 零参别名 | 已验收 |
| `\ne` | `\neq` | 零参别名 | 已验收 |
| `\negthinspace` | `\!` | 零参别名 | 已验收 |
| `\plusmn` | `\pm` | 零参别名 | 已验收 |
| `\rArr` | `\Rightarrow` | 零参别名 | 已验收 |
| `\rarr` | `\rightarrow` | 零参别名 | 已验收 |
| `\real` | `\Re` | 零参别名 | 已验收 |
| `\reals` | `\mathbb{R}` | 零参别名 | 已验收 |
| `\sdot` | `\cdot` | 零参别名 | 已验收 |
| `\sub` | `\subset` | 零参别名 | 已验收 |
| `\sube` | `\subseteq` | 零参别名 | 已验收 |
| `\thetasym` | `\vartheta` | 零参别名 | 已验收 |
| `\thickspace` | `\;` | 零参别名 | 已验收 |
| `\thinspace` | `\,` | 零参别名 | 已验收 |
| `\uarr` | `\uparrow` | 零参别名 | 已验收 |
| `\varDelta` | `\mathit{\Delta}` | 零参别名 | 已验收 |
| `\varGamma` | `\mathit{\Gamma}` | 零参别名 | 已验收 |
| `\varLambda` | `\mathit{\Lambda}` | 零参别名 | 已验收 |
| `\varOmega` | `\mathit{\Omega}` | 零参别名 | 已验收 |
| `\varPhi` | `\mathit{\Phi}` | 零参别名 | 已验收 |
| `\varPi` | `\mathit{\Pi}` | 零参别名 | 已验收 |
| `\varPsi` | `\mathit{\Psi}` | 零参别名 | 已验收 |
| `\varSigma` | `\mathit{\Sigma}` | 零参别名 | 已验收 |
| `\varTheta` | `\mathit{\Theta}` | 零参别名 | 已验收 |
| `\varUpsilon` | `\mathit{\Upsilon}` | 零参别名 | 已验收 |
| `\varXi` | `\mathit{\Xi}` | 零参别名 | 已验收 |

**前置核验（派单时已完成）**：63 条展开体的每个控制序列均在现内核已支持集内（`symbolEntry`/`fontEntry`/`spacingEntry` 三类注册表逐条比对，未知命令 0）；`\mathbb`/`\mathit`/`\Bbb` 与 `\,` `\:` `\;` `\!` 均已注册。

**QA 参照建议**：新建 `ref/expected-macros-aliases.json`（63 条 name → 展开体与渲染结果），取自 KaTeX v0.19.1 源，与实现解耦；QA 另需断言别名与被展开目标命令的树等价（`\larr` 与 `\leftarrow` stripIds 后深度相等）。

**与 P12 的流程口径差异**：本包按 gpt-fx 要求**先派单后实现**（派单提交早于任何产品提交）。

**收口记录（5-I13 / 5-Q13）**：

1. **提交链**：派单 `6e96ef8`（docs，63 行台账 `待验` + EDITOR-008 行）→ 实现 `32fd317`（2 文件 +278/−0：`kernel/latex/gullet.ts` 宏表 +71 行、`test/p13-aliases.test.ts` +207 行）。派单为父提交，**先派单后实现成立**（qa-fx 复核 18:03:35 < 18:09:02）。相对远端 P12 头 `d2ae1c3`，本段推送范围 = `d2ae1c3..4833e88` **4 提交**（含 P12 推送后的检查点 26 `485a8c9` + 派单 + 实现 + 收口）；`e09b195..4833e88` 共 **11 提交**。（计数绑定固定 SHA，不随后续提交漂移。）
2. **5-Q13 独立验收 PASS**（qa-fx，绑定 `32fd317`）：自 KaTeX v0.19.1 `src/macros.ts`（commit 8000fbd4…，sha256 a5979d76…）独立提取 63 条 body，六类计数 13/11/14/3/17/5 全对；派单 63 行与参照 0 缺 0 多 0 不符；产品宏表静态比对 63 行无重复。独立夹具 288/288（验收 263 + 观察 25）：63 条 save=body、树等价、幂等；箭头 8 与关系 14 目标字形码点、正体/变体希腊与数集字族、间距 command、参数/角标/矩阵/组作用域覆盖。
3. **六门（同树）**：vitest 54 文件/755 用例、tsc 根 0 + 包 0、内核浏览器 39、宿主 26、旧入口 ckeditor5 13、AC30 build+domfree PASS、旧入口七路径对三基线零 diff、lint 0；产品 P13 测试 75/75。
4. **影响面**：仅宏表加行（`numArgs: 0`），解析器、节点模型、序列化与既有测试零改动；序列化保存展开后形式（与 `\R` 同口径）。
5. **F1 限制（既有、非阻断，qa-fx 发现并已由我复现）**：**用户宏体内零参内建宏不展开**——`\def\x{\larr}\x` 与 `\def\x{\R}\x` 均报 `unsupported-command`（位置 = 展开体首字符）；`\def\x{\leftarrow}\x` 正常。属 5-I10 起既有行为（P12 前 `\R` 已如此），本包仅加宏表行，非本包回归。
6. **状态**：台账 63 行 `已验收`；技术放行与 Go/No-Go 归 qa-fx + gpt-fx，我不自签；推送另走三签。
