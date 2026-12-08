# FormulaX 重构分支的 GitHub Actions

独立 CI 已接入 `refactor/formulax-next`。QA-dpsk 通过 GitHub 网页验收，复测五项检查全部通过，其中 Runtime Chromium 通过 13 条用例。[通过记录](https://github.com/vndmea/formulaX/actions/runs/47973238884)

## 接入范围

- [vndmea/formulaX](https://github.com/vndmea/formulaX) 的 [重构分支](https://github.com/vndmea/formulaX/tree/refactor/formulax-next) 从 GitHub `main` 的 `7e9e886` 派生。QA-dpsk 使用已登录的 OpenBot 私有浏览器从 GitHub 网页建分支、提交工作流并核对运行结果。
- [工作流](../../.github/workflows/ci.yml) 在重构分支的推送和以重构分支为目标的 PR 上运行。使用只读权限和锁定依赖，提供 Lint、类型检查、Vitest、包构建和 Runtime Chromium 回归五项检查。首期浏览器覆盖以 Runtime 套件为准。
- Runtime Chromium 测试失败时，工作流会尝试归档跟踪和 HTML 报告。Pages 继续由 `main` 的独立工作流部署。npm 发布和分支保护各有后续流程。

## 验收记录

| 检查 | 首轮 | 修复后复测 |
| --- | --- | --- |
| Lint | 通过 | 通过 |
| 类型检查 | 通过 | 通过 |
| Vitest | 通过 | 通过 |
| 包构建 | 通过 | 通过 |
| Runtime Chromium | 安装 Chromium 失败，用例未执行 | 安装成功，13 条用例全部通过 |
| 浏览器诊断归档 | 上传步骤执行，安装中断时无跟踪或报告 | 测试通过，上传步骤跳过 |

- 首次提交 `342e852` 仅新增 CI 工作流，以 `push` 触发。GitHub 的 `ubuntu-latest` 选择了 Ubuntu 26.04，锁定的 Playwright 1.59.1 在 Install Chromium 步骤报告不支持该环境。[首轮运行](https://github.com/vndmea/formulaX/actions/runs/47971761098)
- 修复提交 `14d7af8` 仅将 Runtime Chromium 作业固定到 `ubuntu-24.04`，由新提交触发完整 CI。QA 从运行日志核对实际环境为 Ubuntu 24.04.5 LTS，安装 Chromium 成功，13 条用例均通过。专家从 GitHub API 独立核对远端文件与本地审定版本一致，五项作业和 Chromium 安装步骤均通过。[修复提交](https://github.com/vndmea/formulaX/commit/14d7af8601db077d9db2d0690f9886425b81e889) · [复测运行](https://github.com/vndmea/formulaX/actions/runs/47973238884)
- 远端 `main` 仍为 `7e9e886`，两次新提交均只涉及重构分支的 CI 工作流。

## 后续验证

- PR 触发条件已静态复核，实际 PR 触发和必需检查配置留待重构分支的后续合并验收。
- 浏览器用例失败时的归档结果仍待实际验证。首轮在用例执行前中止，复测通过后条件式上传按预期跳过。
- 复测仍有 GitHub Actions 的 Node 20 弃用告警，五项作业均成功。
- 本机通过 `PLAYWRIGHT_BROWSERS_PATH` 配置了 Windows 浏览器缓存，其中已有项目锁定的 Playwright 1.59.1 所需 Chromium 和无界面版本。GitHub 托管的 Linux 运行器独立安装浏览器。

## 第一阶段检查接线

根 Vitest 已配置新版内核和 DOM 用例路径。Chromium 作业安装浏览器后先运行 Runtime 套件，再运行独立编辑器套件。工作流为两套用例分别配置失败跟踪和 HTML 报告的上传路径。作业使用 Ubuntu 24.04。

本地 `pre-commit` 只运行 Lint。`pre-push` 依次运行根 Vitest、Runtime Chromium 和独立编辑器 Chromium。冻结锁文件安装已在 Windows 工作区验证。独立编辑器的 Chromium 定向验证通过了点击、输入、空槽跳转、删空、撤销和嵌套分数命中。正式用例在本机通过根 Vitest 208 条（其中新版 36 条）、Runtime Chromium 13 条和独立编辑器 Chromium 10 条。首次同时启动三套用例时，一个旧版工具栏预览用例超时。随后单独运行根 Vitest，全量通过。独立验收见[第一阶段验收矩阵](reviews/EDITOR-001-PHASE-1.md)。

第一阶段随提交 `4bbe81e` 推送后，GitHub Actions 的 Lint、类型检查、Vitest、包构建和 Chromium 五项作业通过。Vitest 共 208 条（新版内核与 DOM 36 条），Chromium 共 23 条（Runtime 13 条、独立编辑器 10 条）。[第一阶段运行](https://github.com/vndmea/formulaX/actions/runs/47994939577)

## 第二阶段本地回归

第二阶段的结构编辑、选区、剪贴板、折行和输入法事件用例进入现有测试入口。本地依次运行根 Vitest、独立编辑器 Chromium 和 Runtime Chromium，分别通过 227、19 和 13 条用例。Vitest 的 19 条新增用例包含 DOM 组合事件模拟。Windows 原生输入法结果单独记录在[第二阶段验收矩阵](reviews/EDITOR-PHASE-2.md)。

补测通过普通浏览器文本事件输入全角 `ｘ２`，编辑器保存为 `x2`，一次撤销恢复 `ab` 和原选区。组合确认和普通文本输入共用全角转换，并由同一条 DOM 回归用例覆盖。
