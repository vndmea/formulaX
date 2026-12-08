# FormulaX 开发与发布自动化

状态为讨论稿。目标是让项目负责人只处理产品取舍、账户权限和发布政策。专家负责设计、配置和验证自动化，程序猿-glm 落实代码与用例，QA-dpsk 独立验收。上线流程由 GitHub Actions 按确定的规则执行，任务派发、缺陷归类和方向调整由 OpenBot 团队负责。

## 当前条件

- 参考基线仅有 [Pages 部署流程](../../.github/workflows/deploy-pages.yml)。它在 `main` 变化后做类型检查、运行 Vitest、构建并部署演示，适合继续承担部署。需要单独为合并前的变更提供自动检查。
- 项目已有 [Changesets 配置](../../.changeset/config.json)、[发布和产物校验脚本](../../package.json)及 Playwright。根目录的 Playwright 配置和 Runtime 配置覆盖不同路径，首期 CI 应明确运行新独立编辑面的关键用例。[根配置](../../playwright.config.mjs) · [Runtime 配置](../../packages/runtime/test/playwright.config.ts)
- 公共 npm 能查到多个 `@formulaxjs/*` 包。例如 [`renderer` 的公开 `latest`](https://registry.npmjs.org/@formulaxjs%2Frenderer/latest) 为 `0.3.0`，基线的 [renderer 版本](../../packages/renderer/package.json) 为 `0.2.1`。公共 registry 暂未查到 `runtime` 和 `runtime-kity`。接发布前按所有目标包逐个核对公开版本、依赖关系、所有权和首次发布需求。
- 原工作区的本地 `main` 与 GitHub 有不同的参考提交，Git 配置中也有非 GitHub 地址。启用云端前，先明确哪类内容可推到 GitHub、哪条分支是合并与发布来源。

## 分三步启用

| 阶段 | 自动化范围 | 放行条件 |
| --- | --- | --- |
| 重构开始 · 自动验收 | 在重构 PR 自动安装锁定依赖，运行类型检查、Lint、Vitest、关键 Playwright 和包构建。失败保留浏览器跟踪和失败记录。用稳定的通过检查保护重构集成分支 | CI 已分别观察到真实失败和成功，再启用必需检查。按 GitHub 仓库权限设置 GitHub 合并条件。[分支保护](https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-protected-branches/about-protected-branches) |
| 有可交付切片 · 自动打包 | 保留 GitHub Pages 演示或提供构建产物下载。用 Changesets 生成多包版本和更新说明。打包后在干净环境安装，校验入口、类型、样式、字体与资产引用 | 目标包、版本、包间依赖和安装验证都有明确结果。只需验证集成时可使用 CI 生成的压缩包 |
| 新版验收通过 · 自动发布 | 从明确获准的发布计划，在 GitHub 托管运行器用 npm Trusted Publishing 执行发布并回读版本。预览版用预发行版本号和 `next` 标签，正式切换后再启用 `latest` 的日常发布政策 | 管理员授予指定 GitHub 工作流和 npm 包权限。首次发布、包名与正式标签切换按事先确认的计划执行。[npm Trusted Publishing](https://docs.npmjs.com/trusted-publishers/) · [npm 标签](https://docs.npmjs.com/adding-dist-tags-to-packages/) |

## Git 提交和推送

- `pre-commit` 只执行项目的 Lint 脚本。
- `pre-push` 执行所有纳入新版的自动化测试入口，起步覆盖单元与集成测试，以及 Runtime Chromium 浏览器回归。测试入口随新版包与用例迁移。
- GitHub Actions 执行完整检查，包括 Lint、类型检查、测试和包构建。Hooks 的实施验收核对每个触发点执行的命令，并观察失败是否阻止对应的 Git 操作。

同一个功能阶段可以有多个本地提交。阶段的 SPEC、测试和独立 QA 验收齐备后，一次推送该阶段到重构分支。远端 CI 绑定该次推送提交记录结果。

## 日常无人值守的分工

1. 专家从仓库中已确认的 SPEC 队列领取下一项，定依赖、接口和验收标准，派发给程序员。程序员在独立任务分支实现，关联 SPEC、测试和变更说明，并让 GitHub 对该提交执行检查。
2. QA 针对同一提交独立验收。GitHub Actions 校验所有提交，但原生输入法和辅助技术等场景仍需按既定环境执行。能在当前环境由 QA 代理验证时直接完成。缺少对应环境时记录受影响项。
3. 失败回到程序员修复，QA 复测，专家完成架构和兼容性评审。获得授权后，符合预定规则的 PR 进入合并流程。发布前使用相同版本的已验收产物做最终校验，发布后验证 registry 标签与干净安装。
4. 如需无人发消息也能继续领取已批准的工作，可以再接 OpenBot 的事件触发或定时队列。GitHub Actions 负责可重复的检查和发布，OpenBot 负责任务追踪和重试。判断持续失败、未确认的规格、权限或环境阻塞时汇总报告。

组织内的 QA 证据与 GitHub 所要求的批准分别记录。GitHub 不接受作者批准自己的 PR。若仓库要求独立批准，需要有合适权限的另一评审身份。使用工作流自带的 `GITHUB_TOKEN` 自动创建版本 PR 也可能引入人工启动 CI 的步骤。真需要无人值守时，先核对现有 GitHub App 权限，按官方方式验证事件能自动触发。[PR 审批规则](https://docs.github.com/en/pull-requests/how-tos/review-pull-requests/approving-a-pull-request-with-required-reviews) · [工作流触发规则](https://docs.github.com/en/actions/how-tos/write-workflows/choose-when-workflows-run/trigger-a-workflow)

发布作业只具备必要的发布身份和权限，日常 CI 则只读。接入前验证 npm CLI 和 Node 版本满足 OIDC 要求，使用与现有 Changesets 主版本相配的版本管理集成。公共 npm 尚不存在的包需要先解决包创建，再为其配置 Trusted Publishing。信任关系在已准备好验证发布时建立。新建关系目前需要在 2 天内完成首次成功发布。[npm 信任设置](https://docs.npmjs.com/trusted-publishers/) · [npm trust 前提](https://docs.npmjs.com/cli/v11/commands/npm-trust/) · [Changesets v1 维护分支](https://github.com/changesets/action/tree/maintenance/v1)

## 规则放在哪里

| 载体 | 内容 | 如何维护 |
| --- | --- | --- |
| [AGENTS.md](../../AGENTS.md) | 稳定协作规则、文档入口、职责、验证和权限约定 | 规则确认后更新。在模块有独特约定时增加局部规则 |
| [SPEC](specs/README.md)、[路线图](ROADMAP.md)与 ADR | 可观察行为和用例编号、任务阶段及架构决策。QA 验收证据与提交关联 | 实现前确认 SPEC，发现变化时对同一份文件提修订 |
| Skill | 可复用的检查方法，例如读 SPEC、沿接口审查、复现并归类缺陷 | 先用现有 `codebase-design`、`systematic-debugging` 和适用的框架技能。等 FormulaX 的多次交付形成稳定做法，再考虑项目专用 Skill |
| 脚本和 GitHub Actions | 可以实际执行和判定结果的检查、产物生成及发布 | 本地和 CI 尽量用同一组受版本控制的脚本。验证结果随提交保存 |

需由项目负责人决定的事项集中为首期公开范围及发布节奏、预发布与正式发布的授权规则、必须保留的外部兼容承诺。如果平台要求账号持有人确认身份或配置权限，集中到首次接入处理。常规开发、重复检查以及明确授权范围内的发布可以交给自动化。

已开始的工作范围与验收状态见 [重构分支 CI](CI.md)。
