# T10 Kity 经典工具栏重构总规格

本版在冻结规格 `2172AB4C` 后纳入用户审图反馈，与候选增量一并送验收。总基线为 `ca0dd630a38c98ae8e578b075b7c94d213ef95cf`，微调基线为 `43781be599c5fc08160608f0dae54624d057fc44`。逐键覆盖见 [T10 KaTeX 目录账本](T10-katex-catalog-ledger.json)。

## 1. 默认完整工具栏与兼容

默认只提供一套完整 Kity 工具栏。省略 `preset`、传 `full` 或传 `standard` 使用相同的默认布局、动作、标签与行为。`ToolbarPreset = 'standard' | 'full'` 保留，`standard` 在默认布局中为兼容别名。完整显示时从左至右为预设、撤销／重做、两行符号速选盒、模板组、Style。需要溢出时，最右侧追加仅含「更多 / More」文字和小倒三角的紧凑触发器，保留完整可访问名称。预设公式居最左，撤销／重做同组固定在速选盒之前。Style 位于模板之后。Style 按 `\mathbf`、`\mathit`、`\mathrm`、`\mathsf`、`\mathtt`、`\mathbb`、`\mathcal` 排列；新增 ID `u.mathbb`、`u.mathcal` 遵循旧 Style 的单一数学范围规则。包装选中 LaTeX 并用已有插入命令替换；空选区、跨槽、非数学范围及输入法组合期间禁用。有效替换可单次撤销和重做。

- 默认布局省略 `frequent`、`p.size`、`p.color`、`p.multiline-edit`。字号、颜色、多行编辑的原有动作 ID 和执行契约保留。`createToolbarUsage`、显式 `frequent` 与共享 usage 继续支持。只有显式出现 `frequent` 才建立计数、读取 usage 存储。
- 显式 `layout` 继续决定原四类板块、组、弹层和顺序。该分支省略板块的 `children` 时，仍按 T8-B 基线和调用方的原 `preset` 选择旧 shorthand，缺省使用旧 standard 定义；例如自定义 `{ id: 'tools' }` 可继续取得旧工具组。显式符号布局沿用旧展示。`presets: {}` 可在显式布局最左启用预设，`presets: false` 总是停用。自动 More 只应用于内置 renderer 加内置 layout，显式布局及自定义 renderer 保持控制权。
- `register`、`overrides`、`exclude`、`slot`、`render`、`invoke` 兼容。完整布局呈现宿主明确注册的额外模板和工具，自定义符号进入「自定义」Tab。旧 renderer 仍可使用逻辑 `sections` 投影：既有可见动作、组和弹层 ID 保留，新增符号进入附加组，每个逻辑动作只出现一次；新 renderer 可通过可选 `symbolPicker` 使用分组引用。旧 renderer 默认不启动公式预设，显式 `presets` 后可使用控制器。内置 renderer 加内置 layout 自动启用。
- 继续使用原生作用域 CSS 和 `--fx-toolbar-*` 主题变量，保持 Kity 暖象牙白、白底嵌入式符号盒、暖灰分隔与绿系反馈。可缩短可见标签，完整名称供悬停和辅助技术读取。内置条带始终单行，布局依实际容器宽度测量，按第 8 节收起右侧溢出；不依赖固定视口断点或把主条带折行。

## 2. 预设公式与操作

原始来源 `main:packages/kity-runtime/src/legacy/toolbar-config.ts`。原版二项式定理左侧的 `^2` 统一为标准 `^n`，旧组合数写法等价迁移为 `\binom{n}{k}`。按下表顺序和稳定 ID 初始化。

| ID | zh_CN / en | LaTeX |
| --- | --- | --- |
| `quadratic` | 二次公式 / Quadratic formula | `x=\frac {-b\pm\sqrt {b^2-4ac}}{2a}` |
| `binomial` | 二项式定理 / Binomial theorem | `{\left(x+a\right)}^n=\sum^n_{k=0}{\binom{n}{k}x^ka^{n-k}}` |
| `pythagorean` | 勾股定理 / Pythagorean theorem | `a^2+b^2=c^2` |

- 预设触发器使用与模板同型的紧凑竖排，上为花体 fx 矢量图标，中为「预设 / Presets」，下为小倒三角。可访问名称保留「预设公式 / Formula presets」。展开后，每行有一张插入卡片。卡片右侧竖排两个 28 × 28 px 按钮，上方铅笔 SVG 用于编辑，下方垃圾桶 SVG 用于删除。SVG 为装饰，按钮的可访问名称和悬停提示使用当前语言的动作与公式名称。卡片使用 `/readonly` 的 `mountReadonlyFormula` 生成 SVG，透传编辑器真实 `font`、`metrics`（系统或宿主配置），遵循 reserve/swap。面板关闭、条目移除、编辑器重建或销毁时释放只读挂载和字体租约。预览超宽时限制在可独立查看的区域，单卡预览异常显示本地提示，其余项目继续使用。预览装饰语义由卡片吸收，卡片可访问名称使用公式名称。
- 按卡片用受控 `commands.insertLatex` 插入或替换当前选区。变更成功关闭面板、聚焦编辑器；失败或无变更可见反馈，保留面板，编辑器不受影响。插入预设不计入 `Frequent`。输入法组合期间不能插入或提取当前公式。
- 「新增」在面板内显示名称、LaTeX 和「带入当前公式」。带入整份当前公式 LaTeX，只填草稿 LaTeX 字段。没有读取能力或编辑器为空时保留手填并反馈。「修改」预填、保留 ID 和位置。「删除」和「恢复默认」就地确认。恢复单次保存替换整个列表，重建三条默认 ID、名称、内容、顺序。默认初始名称按 locale，保存快照存具体名称，之后切换语言不改用户数据。
- 名称 trim 后非空，LaTeX trim 判空并保留原文。LaTeX 依基线解析器语义校验，例如 `withFreshNodeIds(() => parseLatex(latex))`；解析失败定位字段并显示诊断及其位置，保留草稿。允许解析器接受的模板。名称可重复，ID 必须唯一；工具栏产生非冲突的新 ID。用户数据及消息均作为文本写入。只读预览失败不等同于语法无效。
- 预设增删改独立于宿主文档，CKEditor 文档仍仅在原确认流程后持久化公式 LaTeX。

## 3. TypeScript 契约

第一段为 `/browser` 的接口增量，第二段为 `/toolbar` 的增量。校验时以代码块标记名为文件名，第三段导入前两段并检查旧选项可赋值。公共入口名均为既有模块。

```ts browser-contract
import type {
  BrowserFontOptions, FormulaEditorPluginContext as BaseContext,
} from '@formulaxjs/formula-editor/browser';
import type { FormulaMetrics } from '@formulaxjs/formula-editor/layout';

export interface FormulaEditorPluginReadContext {
  getLatex(): string;
  readonly font?: BrowserFontOptions;
  readonly metrics?: FormulaMetrics;
}
export interface FormulaEditorPluginContext extends BaseContext {
  readonly editor?: FormulaEditorPluginReadContext;
}
```

真实编辑器挂载提供只读 `editor`，旧宿主自造上下文可省略。`getLatex` 转调已有序列化读取方法，销毁后返回空串。`font`、`metrics` 为编辑器已有构造选项；不提供内核、选区或额外写接口。现有 `commands`、`getState()` 保持。

```ts toolbar-contract
import type { FormulaDiagnostic } from '@formulaxjs/formula-editor';
import type {
  ToolbarInvokeResult, ToolbarOptions as BaseOptions,
  ToolbarRendererContext as BaseRendererContext, ToolbarViewSnapshot as BaseSnapshot,
} from '@formulaxjs/formula-editor/toolbar';

export interface ToolbarFormulaPreset {
  readonly id: string;
  readonly name: string;
  readonly latex: string;
}
export interface ToolbarPresetSnapshot {
  readonly version: 1;
  readonly entries: readonly ToolbarFormulaPreset[];
}
export interface ToolbarPresetStorage {
  load(signal: AbortSignal): unknown | Promise<unknown>;
  save(snapshot: ToolbarPresetSnapshot): void | Promise<void>;
}
export declare function createLocalStoragePresetStorage(
  storage: Pick<Storage, 'getItem' | 'setItem'>,
  key?: string,
): ToolbarPresetStorage;
export interface ToolbarApiPresetStorageOptions {
  readonly url: string | URL;
  readonly request?: typeof fetch;
}
export declare function createApiPresetStorage(
  options: ToolbarApiPresetStorageOptions,
): ToolbarPresetStorage;
export interface ToolbarFormulaPresetOptions {
  readonly storage?: ToolbarPresetStorage;
}
export interface ToolbarOptions extends Omit<BaseOptions, 'render'> {
  presets?: false | ToolbarFormulaPresetOptions;
  render?: ToolbarRenderer;
}
export type ToolbarPresetPersistenceState =
  | { readonly phase: 'loading' | 'ready' | 'saving' }
  | { readonly phase: 'error'; readonly operation: 'load' | 'save' };
export interface ToolbarPresetViewSnapshot {
  readonly entries: readonly ToolbarFormulaPreset[];
  readonly persistence: ToolbarPresetPersistenceState;
  readonly canInsert: boolean;
  readonly canCapture: boolean;
}
export interface ToolbarPresetDraft {
  readonly name: string;
  readonly latex: string;
}
export type ToolbarPresetMutation =
  | { readonly type: 'add'; readonly draft: ToolbarPresetDraft }
  | { readonly type: 'edit'; readonly id: string; readonly draft: ToolbarPresetDraft }
  | { readonly type: 'delete'; readonly id: string }
  | { readonly type: 'restore-defaults' };
export type ToolbarPresetMutationResult =
  | { readonly status: 'saved' | 'unavailable' | 'failed' | 'conflict' }
  | { readonly status: 'invalid'; readonly field: 'name' | 'latex';
      readonly diagnostics?: readonly FormulaDiagnostic[] };
export interface ToolbarPresetController {
  getSnapshot(): ToolbarPresetViewSnapshot;
  subscribe(listener: (snapshot: ToolbarPresetViewSnapshot) => void): () => void;
  load(): Promise<void>;
  captureCurrent(): string | null;
  insert(id: string): Promise<ToolbarInvokeResult>;
  mutate(mutation: ToolbarPresetMutation): Promise<ToolbarPresetMutationResult>;
}
export type ToolbarSymbolTabId =
  | 'basic' | 'greek' | 'operations' | 'relations' | 'sets' | 'arrows' | 'misc' | 'custom';
export interface ToolbarSymbolTab {
  readonly id: ToolbarSymbolTabId;
  readonly label: string;
  readonly ids: readonly string[];
}
export interface ToolbarSymbolPickerView {
  /** Quick symbols in blocks of twelve. A null entry leaves its slot empty. */
  readonly quickIds: readonly (string | null)[];
  readonly tabs: readonly ToolbarSymbolTab[];
}
export interface ToolbarViewSnapshot extends BaseSnapshot {
  readonly symbolPicker?: ToolbarSymbolPickerView;
}
export interface ToolbarRendererContext extends Omit<BaseRendererContext, 'getSnapshot' | 'subscribe'> {
  readonly presets?: ToolbarPresetController;
  getSnapshot(): ToolbarViewSnapshot;
  subscribe(listener: (snapshot: ToolbarViewSnapshot) => void): () => void;
}
export type ToolbarRenderer = (context: ToolbarRendererContext) => () => void;
```

`createFormulaToolbar(options?, lifetime?)` 保持原签名，options 指向更新后的类型。`subscribe` 不即时派发，先用 `getSnapshot` 读初值，回调异常与编辑器隔离；测旧 renderer 仍可赋值。预设管理草稿与确认由 renderer 管理，验证与持久化由控制器管理。自定义 renderer 可主动调用 `load()`，默认 renderer 于首次展开调用；`captureCurrent()` 无能力、输入法组合中或空文档时返回 `null`。公开快照与 adapter 的参数均不得给外部可变的内部数据。

```ts toolbar-example
import type { FormulaEditorMountPlugin } from '@formulaxjs/formula-editor/browser';
import type { ToolbarOptions as OldOptions } from '@formulaxjs/formula-editor/toolbar';
import { createApiPresetStorage, createLocalStoragePresetStorage } from './toolbar-contract';
import type { ToolbarOptions, ToolbarPresetStorage, ToolbarRendererContext } from './toolbar-contract';
import type { FormulaEditorPluginContext } from './browser-contract';

declare function createFormulaToolbar(options?: ToolbarOptions): FormulaEditorMountPlugin;
declare const oldOptions: OldOptions;
export const compatible = createFormulaToolbar(oldOptions);

export function demo(storage: Storage, request: typeof fetch) {
  const local = createLocalStoragePresetStorage(storage);
  const api = createApiPresetStorage({ url: '/api/formula-presets', request });
  const embedded: ToolbarPresetStorage = { load: () => null, save: () => {} };
  const render = (context: ToolbarRendererContext) => {
    const presets = context.presets;
    if (!presets) return () => {};
    const update = (view: ReturnType<typeof presets.getSnapshot>) => {
      context.container.dataset.presetsPhase = view.persistence.phase;
    };
    update(presets.getSnapshot());
    void presets.load();
    return presets.subscribe(update);
  };
  return [createFormulaToolbar({ presets: { storage: local } }),
    createFormulaToolbar({ presets: { storage: api }, render }),
    createFormulaToolbar({ layout: [{ id: 'frequent' }], presets: { storage: embedded } })];
}

export function current(context: FormulaEditorPluginContext): string | undefined {
  return context.editor?.getLatex();
}
```

## 4. 存储、异步与失败处理

| 场景 | 规定 |
| --- | --- |
| 首次打开 | 首次调用 load 前快照为 loading 且无请求、无条目；同次加载共用结果。加载期间提示并锁住管理，主编辑与其他工具栏动作正常工作。`null` 或 `undefined` 表示不存在，显示三条默认公式，无自动写入；`entries: []` 表示已保存的空列表。 |
| 读取校验 | 快照必须为版本 1，entries 为数组，每条记录按[第 2 节](#2-预设公式与操作)校验：名称去除首尾空白后非空，LaTeX 非空且通过基线解析器，ID 为非空字符串且在整份快照中唯一。损坏 JSON、未知版本、重复 ID、语法错误、存储异常进入读取失败。没有上次成功数据则显示可插入的经典默认公式；曾成功时用旧快照。读取失败必须重试成功才解锁管理，防止覆盖未读数据。 |
| 写入 | 增改删和恢复各写一次完整快照。写期间禁止并行变更，已确认卡片仍可插入；成功才更新列表。失败维持之前确认的列表及用户草稿或确认意图，显示可重试状态。重试同一新增保留拟提交 ID，写入目标不随重试改变。`load` 捕获失败并更新状态，`mutate` 以约定结果报告。 |
| 防竞态 | 同一 adapter 对象共享写入通道，默认 localStorage 按 Storage 对象与 key 共享。通道忙时另一挂载变更返回 `unavailable`。另一挂载若基于旧读版本写入返回 `conflict`，保留草稿并提示重新加载。读取等待同通道已经启动的保存结算；使用请求代次与生命周期信号忽略过时结果，迟到读取不得覆盖已确认写入。切换账号/数据源时重建 adapter 与挂载。 |
| 生命周期 | 面板关闭释放面板监听与预览，已提交保存可继续。工具栏销毁中止读取，停止 UI 和订阅通知，已经提交的持久化写入仍允许结算。新挂载等同通道写入结算后读取，公式编辑本身不阻塞。宿主可用注入的 transport 限定网络时长。 |
| 多设备 | 完整快照覆盖，不自动合并不同标签页或设备的数据。需要并发控制时宿主提供基于服务端版本的适配器；失败清晰提示，可重新加载后重试。 |

- 默认 localStorage 从挂载节点的 ownerDocument 取对应 window，默认 key `formulax.toolbar.presets.v1`，按同源共享。`getItem` 缺失返回 `null`，存储格式 JSON；storage getter、读取、JSON 解析、写入失败都走上表。宿主可传独立 key 或替换 adapter。导入或首次打开之前不读取预设数据。
- API 工厂使用注入 `request` 或 `globalThis.fetch`，同一个 URL 用 GET 读、PUT 完整替换。GET 200 读版本快照，204/404 表示无记录，其余状态为错误。PUT 带 `Content-Type: application/json`，2xx 成功，其余状态为错误。GET 接受 AbortSignal，PUT 不绑定挂载信号，不自动重试。鉴权、按账号存储及生产 API 由宿主负责，演示用可控异步接口演示成功、失败及重试。

## 5. 符号与无障碍

速选窗口固定为两行，每行六格。常用符号流由三页共 36 个格位组成，每次上下翻动一页。第一页第一行 `s.times`、`s.div`、`s.pm`、`s.cdot`、`s.le`、`s.ge`；第二行 `s.neq`、`s.approx`、`s.infty`、`s.pi`、`s.alpha`、`s.rightarrow`。第二页收录其余常用希腊字母、微分符号、关系和左箭头，第三页收录常用集合与逻辑。右侧竖排依次为实心上三角 ▲、实心下三角 ▼、短横线叠实心下三角。三个矢量图标共用 8 × 6 px 可视范围，横线、箭头相对居中。三个控件分别操作上一页、下一页、完整符号目录。第一页原生禁用上翻，末页原生禁用下翻，禁用图标灰置、降低不透明度、使用默认鼠标指针，悬停不改变边框或背景。键盘操作触及边界后，焦点移到相邻可用控件。展开后按完整目录选项卡导航。进入 More 的「符号」页时，分页控件与已展开的完整目录同处该页。排除动作后该格位为 `null`，无空按钮。同一 ID 在速选与 Tab 中共享唯一逻辑动作及禁用、忙碌状态。`exclude` 和 `overrides` 两处生效。空 Tab 省略，无 Tab 隐藏展开按钮，无符号省略整个控件。初始化选首个非空 Tab，重开保留有效选择。完整符号目录由第 9 节的覆盖账本生成，按下表呈现。

| Tab ID | zh_CN / en | 内容 |
| --- | --- | --- |
| `basic` | 基础数学 / Basic math | 速选中习惯归入基础数学的乘除、加减号、居中点、无穷，以及常用字面数学与微分符号。 |
| `greek` | 希腊字母 / Greek | 小写、变体、大写，保留具有区别的字形与语义。 |
| `operations` | 二元运算 / Binary operations | 基线二元运算，扣除基础数学及集合逻辑中的命令。 |
| `relations` | 关系与否定关系 / Relations | 比较、等价、序、比例、几何关系及独立否定子组。 |
| `sets` | 集合与逻辑 / Sets and logic | 集合、成员关系、集合运算、量词及逻辑连接。 |
| `arrows` | 箭头与鱼叉 / Arrows and harpoons | 独立短长箭头、方向、双线箭头、鱼叉及附加箭头。带参数的拉伸箭头归模板。 |
| `misc` | 杂项符号与标点 / Miscellaneous and punctuation | 其余数学字母、几何记号、定界符字面、标点、省略号等。 |
| `custom` | 自定义 / Custom | 宿主注册且可见的符号，按注册顺序。 |

- 沿用工具栏 roving tabindex，条带一个 Tab 停点，方向键及 Home/End 导航，速选上下键按实际格位，PageUp/PageDown 翻页并回到相同格位或首个可用格位。右侧按钮用上下方向键切换，Enter/Space 激活。分页按钮关联速选窗口的 `aria-controls`。图标为装饰，所有按钮有本地化名称及可见焦点环。
- 符号展开按钮有 `aria-expanded`、`aria-controls`。打开聚焦有效 Tab，`tablist` 内左右及 Home/End 切换并激活；`tab`/`tabpanel` 有唯一及相互关联 ID，隐藏未选面板。Tab/Shift+Tab 正常出入，面板内的符号按钮方向键导航，避免每个符号都成为全局 Tab 停点。成功插入聚焦编辑器，失败留面板并提示。
- 预设面板为有名称的非模态 `role=dialog`，与父级原生 `<dialog>` 同一范围。展开聚焦首有效操作或加载反馈；新增/编辑先聚焦名称，验证失败聚焦对应字段。管理成功/取消回当前卡片，删除回近邻、空列表回新增、恢复回首卡。表单不用嵌套 form，Enter 仅确认面板字段，输入法组合期间遵循原生键处理。状态用 polite live region，错误关联字段或动作。
- 同时只展开一个工具栏面板。Escape 优先取消编辑或确认，再关闭面板回触发器，随后才交宿主；输入法组合期间不抢占。外部指针或 Tab 离开可收起，不抢焦点；未提交草稿在本次工具栏生命周期内可重开继续编辑。定位限制在宿主 dialog 与视口的交集，沿用基线 manual popover 与回退，多个实例互不影响。

## 6. 双宿主与隔离

- Playground 默认启用 T10，选择只保留「默认完整工具栏 / 自定义精简（Minimal）」，保留显式 Frequent 示例与 T9 字体切换。Minimal 自定义布局保持。提供 localStorage 和可控异步 API 示例，演示加载、一次读写失败与重试，切换数据源保留当前编辑公式。
- CKEditor 保持 `editor.toolbar: ToolbarOptions | false`，沿既有编辑器字体透传，`slot` 须位于当前 dialog。仅显式 Frequent 建立 owned usage。确认、取消、销毁和反复开启均释放预览、订阅与事件资源。演示页展示默认存储及注入 API 的联动，库本身不依赖指定后端或字体包。
- `kernel/`、`layout/`、`view/` 零改动，`/readonly` 复用现状。运行时依赖只允许 toolbar → readonly，`.`、`/browser`、`/readonly`、`/layout` 均不可达 toolbar 实现、预设存储或样式。`/toolbar` 无额外 UI 库、CKEditor 或字体包依赖。入口导入时不访问 DOM、localStorage 或网络；默认字体集/度量资产继续保持隔离。旧包目录 Git 差异为零。

基线对照点为 `src/toolbar/catalog.ts` 的 `groups`/`presetLayout`、`src/toolbar/index.ts` 的 `mountToolbar`、`src/browser.ts` 的 `mountPlugins`、`src/readonly.ts` 的 `mountReadonlyFormula`，以及 CKEditor `src/modal.ts` 的 `resolveModalToolbar`。

## 7. 验收矩阵

| 编号 | 验收场景 | 证据 |
| --- | --- | --- |
| T10-01 | 经典三式、两语言名称、二项式 n 和组合数；系统/KaTeX 卡片字体、定位插入与选择替换，单次撤销、宿主确认后保存重开。 | 解析探针、Playground/CKEditor Chromium 与 SVG/字体检查。 |
| T10-02 | 手填、带入整式、修改、删除确认/取消、恢复。空名、空或坏 LaTeX、坏快照、重复 ID。空列表可跨重开保持；无效输入不写入、不改编辑器。 | 新版单测，浏览器表单、焦点及持久化。 |
| T10-03 | GET 200/204/404、坏响应和网络失败，PUT 成功与失败、重试、防重复点击、防旧响应覆盖、双挂载冲突、关闭保存中及重开、卸载和 localStorage 拒绝。 | 可控异步单测和宿主演示，核对故障下仍可核心编辑。 |
| T10-04 | 两行速选三页、首末翻页禁用、键盘换页、各 Tab 与录入动作一致，缺省、标准兼容别名和完整预设的条带与目录一致，新样式保存/撤销。旧显式 Frequent、Size、Color 和多行编辑兼容，覆盖自定义 renderer、覆盖/排除与禁用。 | catalog/layout/控制器单测、编辑器 Chromium、旧类型与旧配置示例。 |
| T10-05 | 两宿主、两语言的 1280/768/320 真实视口均单行；覆盖测得全显阈值及其上下、固定区降级、异步字体/语言/布局变化、溢出与恢复时焦点。弹层在可视范围，验证键盘、分层 Escape、输入法组合保护及双实例隔离。 | 真 Chromium 几何断言、默认和展开截图、56 px 视觉对照。实体输入法、读屏和非 Chromium 单独记录实际覆盖。 |
| T10-06 | 入口包隔离、无 DOM、核心三目录、readonly.ts 和旧包目录零 diff；导入无存储读取、网络访问或新增字体负载。 | 构建、Lint、Typecheck、依赖/载荷探针、Git 差异核对。 |
| T10-07 | 默认条带为预设、撤销／重做、速选、模板、Style。More 先收起 Style 和模板。320 px 保持三个固定区完整可用，继续收窄后仍可访问预设、历史与符号。左竖 Tab、嵌入面板、退出及重测时无横向页面滚动、抖动或焦点丢失。 | 实测布局边界预测、键盘与 ResizeObserver 专项、两宿主 320/768/1280 及足宽全显的截图。 |
| T10-08 | 可视化目录逐键分区，无漏项或错别名；每条新增可解析、只读 SVG 及实际点击插入/保存/重开；未展开分组不创建卡片。 | QA 支持清单与基线表差集、自动化全量结果、入口隔离和首屏 DOM/请求探针。 |

实现阶段回归使用 `corepack pnpm exec vitest run packages/formula-editor packages/ckeditor5-next --reporter=dot`、`corepack pnpm test:browser:formula-editor`、`corepack pnpm test:browser:host-ckeditor5`。Playground 以专项 Chromium 探针覆盖矩阵；使用本机 `D:\Program Files\Playwright`。旧包单测、旧运行时浏览器套件、旧 CKEditor 测试停跑。本轮仅规格类型自检及基线可行性验证，不代替实现验收。

## 8. 自适应 More

### 8.1 测量、顺序与窄宽降级

1. 内置 renderer 维护一个与同一条带样式、字体、语言、逻辑项目匹配的测量轨。测量节点不参与布局、滚动或键盘焦点，设为 inert，且从辅助树隐藏。用工具栏内容盒宽度对比各参与项的固有边框盒宽度、外边距和实际间隙，包含触发器自己的宽度；不从已隐藏项目或当前 flex 压缩后的宽度反推。完整条带可放下时不预留 More。测量只针对条带触发器、速选盒和历史按钮，数百个目录选项保持惰性。
2. 完整排不下时先保留 More 的空间。左侧预设、撤销／重做、符号盒优先固定，其余项目从最右侧开始移除，先 Style、再模板各组。成对撤销、重做与每个模板 palette 都分别作为一个组，默认不拆分内容卡片。保留项原序不变，More 永远是最右侧可见控件，收起内容按原逻辑顺序显示。每次用同一组测量数据从完整布局重新计算，直到可见宽度加 More 不超过可用宽度。宽度预算按设备像素向内取整，项宽向上取整；仅在结果改变时更新。不得靠横向滚动、文本裁切、双行或反复移动节点来量尺寸。
3. 固定区也放不下时依序将符号盒缩为单个带名称的「符号」展开按钮、再收入 More 的「符号」Tab；再将撤销／重做收入 More 的「历史」Tab，最后将预设收入「预设公式」Tab。极窄且仅剩 More 时保留倒三角和完整无障碍名称，宽度不超过容器；常规验收从 320 px 视口及宿主可用内容宽度起。降级恢复顺序相反，固定功能无丢失，布局可以直接从宽屏切换到窄屏而无需中间状态。
4. 首次挂载在测量完成前呈现可操作的紧凑 More，避免先发生横向溢出。用 `ResizeObserver` 观察容器与测量轨；语言、布局、覆盖标签、FontFaceSet 字体就绪或加载变化同样请求重算。每帧至多一次读批次后写批次，测量轨内容不随 overflow 结果改变；销毁取消帧、观察与字体监听。连续在组边界附近调整宽度时，同输入产生同一结果，切换也不可反过来改变内容盒宽度。遇到零宽或尚未连接不生成溢出 DOM，接入且尺寸出现时自动重算。

### 8.2 More 面板与焦点

- More 以单个非模态弹层显示。左侧是按收起组原序排列的 Kity 纵向 Tab，右侧是该组动作格或既有功能面板，只挂载活动内容。保留模板组的标签和组织、工具动作的可用状态及图标。历史组的撤销和重做沿用已有动作。收起的符号可在同一壳内打开符号 Tab 与速选，收起的预设可在同一壳内开展第 2–4 节操作；无需另建顶层 popup。面板不能比视口与父 dialog 交集更宽更高，左右区均可缩小，垂直列表独立滚动，窄屏纵向 Tab 仍在左侧。
- More 按钮具 `aria-expanded` 和 `aria-controls`。打开聚焦活动的左侧 Tab；左侧 `role=tablist` 且 `aria-orientation=vertical`，上/下、Home/End 切换并激活；左右方向留给右侧网格，Tab/Shift+Tab 进出内容正常。Tab 和 `tabpanel` 使用互相引用的唯一 ID，未选内容隐藏。激活收起动作仍走同一个 `invoke`，保留组成输入禁用、撤销历史、使用统计和焦点规则；局部校验失败留在原位。
- Escape 先撤消当前草稿或确认，再从 More 中的嵌入操作回到对应 Tab，然后关闭 More 回到触发器，最后交宿主；普通模板动作或工具内容无需额外退出一层。输入法组合及外部焦点行为沿用第 5 节。同一时刻仅一个顶层弹层，打开 More 关闭旧面板，不在原生 dialog 外创建第二个焦点范围。
- 依据逻辑 ID 保留聚焦和活动 Tab。resize 后仍可见时保留原焦点；当前聚焦的可见项被收起时转向 More。展开 More 时活动组被放回条带，则聚焦其对应条带控件并关闭面板；如果活动组消失但仍处于溢出区，则聚焦最近的剩余 Tab。无溢出时关闭 More，若 More 有焦点则回最近可见控件。除非焦点属于受影响的工具栏或弹层，不因测量移动焦点。

## 9. KaTeX 可视化目录

### 9.1 基线与覆盖口径

上游参考为 QA 留档 KaTeX v0.19.1（commit `8000fbd4e29cca2c0cb1e88b745af3ed2f436b66`）的 `docs/support_table.md`、`docs/supported.md`。用阶段 5 QA 归一化规则及收官记录确认默认支持范围；QA 版本来源见 `.qa-dflash/coverage-diff/refresh-2ad22218/SOURCES-2ad22218.md`。当上游示例与 FormulaX 基线能力不一致时，使用阶段 5 已验收的语义与样例，不把 KaTeX 解析成功等同于当前内核支持。

基线目录包括 `kernel/symbols.ts` 的 455 个 `SYMBOLS`、34 个 `FUNCTION_ATOMS` 和 37 个 `BIG_OPERATORS`。它们是实现时逐项核对的键集，计数代表原始数据，不是实际按钮数。环境、带参结构、上下文型命令由阶段 5 支持表、各批验收样例与基线的结构能力补齐，不能只扫描符号表来宣称全量。反过来，基础可直接键入的数字、拉丁字母、同义 Unicode 字面可以由已有按钮或键盘语义覆盖，账本仍须记录对应关系。已有的非 KaTeX 扩展动作沿用原有可见性，不冒充上游覆盖。

实现必须提交可机器检查的逐键覆盖账本，输入为独立 QA 支持清单加基线数据表的并集，记录键、类别、规范插入样例、最终动作 ID 或排除原因。每个键恰有一项归属：
- **可直接显示**：每个不同数学含义、数学类别、字号或限位语义的符号/结构均有可用动作。只在证实命令同义时合并，如 `\to` 归 `\rightarrow`、`\gets` 归 `\leftarrow`；同一码点不足以证明等义，`\dots` 的上下文行为、希腊变体、不同箭头长度、不同字族和布局参数都要区分。保留 T8-B 的既存 ID 与调用语义，别名有显式映射。
- **由结构覆盖**：上下文字面需绑定完整安全样例。例：`\left`/`\middle`/`\right` 由伸缩括号模板覆盖；`\limits`/`\nolimits` 由完整算子变体覆盖；`\tag`/`\tag*` 在可编号环境演示；数组分栏线、对齐控制、行分隔放在对应环境模板。上游按环境、变体计的项目允许共享同一卡片，但必须给出可选择变体或等价动作和样例。
- **只保留兼容 / 排除**：默认关闭的七项 trust 命令 `\href`、`\url`、`\includegraphics`、`\htmlClass`、`\htmlStyle`、`\htmlId`、`\htmlData`；宏编程和展开原语 `\def`、`\let`、`\edef`、`\gdef`、`\xdef`、`\global`、`\long`、`\newcommand`、`\renewcommand`、`\providecommand`、`\noexpand`、`\mathchoice`、`\begingroup`、`\endgroup`，以及内部控制令牌（例如 `\DOTSB`）；Size 与 Color 的数值、前景、背景色相关动作保留 catalog ID 或已有解析行为，但不形成默认组；上游标记不支持或需要默认范围以外扩展的项（如 `\sideset`、`subarray`、mhchem 专用项）不提供按钮。其它排除逐键列出可核对的原因，不设「其它」或未分类兜底。可视间距、盒、高度或宽度参数、与分数有关的固定显示样式不因隐藏 Size/Color 一并排除。
- **唯一归组**：优先速选中的基础项归基础数学，希腊表归希腊，箭头表归箭头鱼叉，再按 KaTeX 独立分类和阶段 5 已验收语义映射集合逻辑、二元运算、关系与否定关系，余下按实际字母/标点/几何分类进入杂项。特殊符号多义时冻结一处主归属；十二速选可再次引用。对同名候选必须在账本落唯一主键、保留原分类或记录重分类理由。

### 9.2 模板条带顺序

常用函数记号（如 `\sin`、`\log`）与零参数的精算角标 `\angln` 归符号 Tab。带编辑区域的算子、需传入内容的 `\textcircled`、显式布局控制及有上下文的结构示例归模板。新增大型算子样例自带可编辑限位，单次插入后可保存。既有显式布局可继续引用原函数动作 ID。会话和选区命令归工具，默认仅显示撤销／重做与 Style。

前七组沿用既有组 ID 及顺序。具体变体按第 9.1 节逐键追溯，下表例子用于冻结语义边界与样例形态。

| 模板组 | 默认动作边界与样例 |
| --- | --- |
| 分式与根号 | 分式、显示/文本分数、广义分数带必要实参、二项式各变体、连分式、平方根及带指数根式。例 `\cfrac[l]{1}{2}`、`\binom{n}{k}`、`\sqrt[3]{x}`。 |
| 上下标 | 上标、下标、并置、撇号相关表达与已支持的上下附标结构。例 `x_i^2`。 |
| 括号与定界符 | 已支持的定界符族、尺寸和方向、伸缩括号、中间记号和 bra-ket。例 `\left\langle x\middle\vert y\right\rangle`。 |
| 大型算子 | 基线大算子表的积分、求和、集积、限位和装饰算子，保留限位变体。例 `\sum_{i=1}^n i`、`\int_0^1 x\,dx`。 |
| 函数与算子 | 带参模运算、算子名称和数学类别。例 `\operatorname{rank}(A)`。 |
| 矩阵与分段 | 已支持矩阵、数组、左右分段及各自变体、对齐格式与横线关联样例。例 `\begin{array}{lr}a&b\\c&d\end{array}`。 |
| 多行与交换图 | 已支持 align、aligned、alignat、gather、equation、CD 等环境和已实现的星号、标签与终止换行规则。CD 示例使用顶点与基线箭头语法。 |
| 修饰与注记 | 固定与宽重音、上下线、括号、箭头修饰、顶置/底置注记、取消线和文本重音。例 `\widehat{xy}`、`\overbrace{x+y}^{n}`、`\underset{i}{X}`。 |
| 拉伸箭头 | 基线带标签的单线、双线、双向、鱼叉等。例 `\xrightarrow[t]{f}`、`\xleftrightharpoons{abc}`。 |
| 空白、盒与规则 | 语义间距、显式长度、占位、覆盖、抬升、框盒、规则和可视排版。例 `a\hspace{0.5em}b`、`\boxed{x}`、`\phantom{x}`、`\rule{1em}{0.06em}`。 |
| 文本与数学字形 | 已支持的文本和文本样式、其余可视化数学字族，用独立示例模板提供；不会新增工具区项或覆盖 Style 选区包装契约。 |

### 9.3 自动门禁与开销

每条新增符号/模板的规范样例必须用 `ca0dd63` 解析成功，调用新版 readonly 生成可用 SVG，并在新版真实浏览器通过点击插入、保存、重开及再保存的等价检验；每条至少做一次。空白/占位本身允许无墨迹，检查布局宽高或可观察的语义树，不能因无字形跳过。上下文类样例同时测相邻结构和合法完整参数；新增动作不能依赖用户补齐语法才通过。核对 action ID 唯一、alias 不重列、十二速选真实可用、账本未分类为 0，产出总键数、已呈现、归并、结构覆盖、排除计数和逐项失败记录。抽样评审可做高清截图，自动门禁逐条运行。

扩展目录数据只对 toolbar 入口可达，可复用基线的只读窄数据表；禁止在运行时抓取 KaTeX 清单或引入 KaTeX、字体包、存储运行库作为目录依赖。未展开的符号 Tab、模板及 More 不创建整库 DOM 或做整库 SVG 预览。CI 对比默认四入口可达依赖与未压缩/压缩构建体积，核对没有目录、预设或额外请求进入原入口。默认初始挂载验证只有条带及开启面板所用的节点数、没有全量卡片工作；目录增长只计到 opt-in toolbar。
