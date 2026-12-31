# T11 公式编号、引导符、引用与智能折行总规格

本稿待独立规格复核，基线为 `3e4365551e567a437bf3d2afe9c553c3a510a943`。本稿覆盖 [T11 计划](T11-numbering-and-ref-plan.md) 的六项能力，含已合并的超长公式智能折行，实施以三签冻结所记录的原文件 SHA-256 为准。[ADR-0002](../../adr/0002-latex-only-formula-storage.md) 继续约束公式的持久化内容。

## 1. 编号口径与基线兼容

基线 `packages/formula-editor/src/kernel/multiline-env.ts` 有 12 个环境。`layout/layout.ts:112` 处的 `hasTag` 会将公式主体的折行宽度改为无穷，`layout/multiline.ts` 自行产生环境内局部号。CKEditor 现有 `formulaNext` 是行内对象，保存 `span[data-formula-next][data-latex]`。T11 以这三个入口为迁移起点。

| 用法 | 默认策略 |
| --- | --- |
| 接入文档协调器的块级公式 | `numbered` 缺省为 `true`。`mode: 'formula'` 下每个公式节点至多一个可见编号，自动占号为 0 或 1，显式标号占 0。 |
| 接入文档协调器的行内公式 | `numbered` 缺省为 `false`。显式开启时按同一序列编号，沿用行内尺寸和定位。 |
| 现有独立调用 `/layout`、`/readonly`、`/browser` 且未传 T11 字段 | 保留 T7-A 的局部编号策略、编辑与 SVG 输出契约。收到有限 `maxWidth` 时使用 §4 的智能折行，包含带编号或显式标号的公式。独立编辑器原有容器限宽仍适用。 |
| 独立调用且显式传入 `numbered` | `false` 隐藏全部编号；`true` 启用单公式本地计算，默认从 1 开始。跨节点编号由协调器提供。 |

文档内从视觉阅读顺序对应的宿主模型顺序计号。`startNumber` 默认 1，可用正安全整数（例如 3）；无效值回退 1 并报告诊断。最大安全整数可正常分配，超出后只停止后续自动号并报告诊断，显式标签仍可用。重排只改变派生结果。一个文档级协调器对应一个逻辑文档，独立文档互不影响，分段重新起号可用不同实例表示。

### 1.1 源码控制、显式标号与逐行模式

1. `numbered: false` 的优先级最高。它屏蔽自动号、`\tag`／`\tag*` 的可见标签和引导符，计号增量为 0，引用失效。它只影响计算与显示，标签槽、控制命令和序列化结果均保留。CKEditor 弹窗确认只回写宿主开关，不把 `\notag` 注入源码。
2. 有效 `\tag{A}` 显示 `(A)`，`\tag*{A}` 显示 `A`，基线的数学排版与标签解析继续生效。标签不经过 `formatNumber`，也不消耗自动序号。标签与同一源行的 `\notag`／`\nonumber` 并存且基线接受时，显式标签获胜；没有标签的抑制行不可取号。空编辑槽与解析失败不产生可引用的编号。
3. `mode: 'formula'` 优先选第一个有正文的显式标签源行；保留其余标签在源码中。没有有效标签时，如果至少一行有正文且允许自动取号，公式取一个自动号，锚在最后一个符合条件的源行；若该行发生视觉折行，锚在其最后一个视觉片段。所有候选行均为空、抑制或属于带星环境时，增量为 0。
4. `mode: 'rows'` 对顶层非星号 `align`、`alignat`、`gather` 的有效源码行按行发号。每行至多一个可见标签，显式标签和抑制行均不消耗自动序号。顶层 `align*`、`alignat*`、`gather*` 仍不自动发号，在基线允许显式标签的环境中逐行展示显式标签。`equation`／`equation*`、顶层 `split` 与一般公式维持单公式语义。嵌套 `aligned`、`alignedat`、`gathered` 和其他结构属于父行，不产生独立序列；普通公式的源码硬换行和视觉软换行也不扩展成逐行号。
5. 保留全部 12 个环境 `aligned`、`alignedat`、`gather`、`gather*`、`gathered`、`split`、`align`、`align*`、`alignat`、`alignat*`、`equation`、`equation*`，含现有取参、`&`、硬换行、行距、标签以及错误诊断。基线 `gather`／`gather*` 支持行结构，T11 只增加协调器的行编号政策，源码指令仍按现有语境校验；根级 `\notag` 及根级显式硬换行与 `\tag` 的非法组合保持基线诊断。有限宽度触发的视觉折行不属于源码硬换行。
6. 每个公式 ID 只有一个面向引用的主标签。逐行模式取首个可见标签（手工或自动均可）；其余行可以显示各自编号。引用列表按公式节点提供一项，不引入会随插删行而变化的行 ID。更改首个可见标签时引用原地更新。

**序列例**。从 3 起，块级 `x=1`、行内 `x`、两行 `align`（第 1 行 `\notag`）、块级 `y=2\tag{A}`、块级 `z=3`，依次显示 `(3)`、无、`(4)`、`(A)`、`(5)`。关闭第一式的编号后依次为无、无、`(3)`、`(A)`、`(4)`。两条均有正文且无抑制的 `align` 源行在逐行模式各取一个号。每个测试除文字外还验证实际占号数和后续编号。

### 1.2 格式化与诊断

- 自动号 `formatNumber` 默认 `'({n})'`。string 和函数返回值都将所有字面 `{n}` 替换为十进制自动序号，仅处理一次。没有 `{n}` 的字符串原样显示，例如 ``n => `公式（${n}）` ``。回调收到只读上下文，含公式 ID、行内／块级、源码行下标及本次模式；分配数字之后才格式化。
- 默认引用自动号用 `(${n})`，手工标号用原标签的文字形式（遵守 `\tag*` 的括号语义）。`formatRef` 单独配置，string 与函数返回值都支持 `{n}`（自动号数字或手工标签的无外层括号文字）和 `{label}`（最终右侧标签文字）；两种记号在原模板同一遍替换，插入的值不再解释为模板。数学标签的可读文字可用基线的规范 LaTeX 标签主体作确定性回退，右侧仍正常数学渲染。例：右侧 `(3)` 时，`formatRef: '公式({n})'` 得 `公式(3)`，`'公式{n}'` 得 `公式3`。失效状态固定 `[??]`。
- 格式化结果以纯文本插入，可包含 Unicode。当返回空白、非字符串或抛错，使用该字段默认格式并报告诊断，保留占号。自定义 `char` 也只作为文本。宿主回调异常隔离于当前回调，不中断编号、渲染或下一监听器。普通样式变动不修改数字和 LaTeX。

## 2. 公开 TypeScript 契约

以下 `ts` 块组成同一契约校验单元。`import` 从已发布的基线入口读取类型；`declare` 代表 T11 新增 API。字段使用加法扩展，现有签名仍可按原方式调用。

```ts
import type { FormulaEditorLayoutOptions, FormulaEditorHandle } from '@formulaxjs/formula-editor/browser';
import type { FormulaDiagnostic, FormulaDoc } from '@formulaxjs/formula-editor';
import type { FormulaLayoutResult, LayoutFormulaOptions } from '@formulaxjs/formula-editor/layout';
import type { MountReadonlyFormulaOptions, RenderFormulaOptions } from '@formulaxjs/formula-editor/readonly';
import type { FormulaHostModalInput, FormulaNextCKEditor5Options, FormulaNextPayload } from '@formulaxjs/ckeditor5-next';

// @formulaxjs/formula-editor/numbering/core（无 DOM）
export type FormulaDisplay = 'inline' | 'block';
export type FormulaNumberMode = 'formula' | 'rows';
export type FormulaNumberFormatter = string | ((n: number, ctx?: FormulaNumberContext) => string);
export type FormulaLeader = 'none' | 'dots' | 'dashed' | {
  readonly char?: string;
  readonly gap?: number;
  readonly color?: string;
};
export interface FormulaNumberContext {
  readonly id: string;
  readonly display: FormulaDisplay;
  readonly rowIndex: number;
  readonly mode: FormulaNumberMode;
}
export interface FormulaNumberingError {
  readonly code: 'invalid-start' | 'sequence-overflow' | 'invalid-id' | 'duplicate-id'
    | 'invalid-latex' | 'number-format' | 'ref-format' | 'callback';
  readonly id?: string;
  readonly diagnostics?: readonly FormulaDiagnostic[];
}
export interface FormulaNumberingOptions {
  readonly startNumber?: number;
  readonly mode?: FormulaNumberMode;
  readonly formatNumber?: FormulaNumberFormatter;
  readonly leader?: FormulaLeader;
  readonly onError?: (issue: FormulaNumberingError) => void;
}
export interface FormulaNumberingInput {
  readonly id: string;
  readonly latex: string;
  readonly display: FormulaDisplay;
  readonly numbered?: boolean;
}
export interface FormulaNumberingLabelBase {
  readonly rowIndex: number;
  readonly text: string;
}
export type FormulaNumberingLabel =
  | (FormulaNumberingLabelBase & { readonly kind: 'auto'; readonly number: number })
  | (FormulaNumberingLabelBase & { readonly kind: 'tag'; readonly number: null;
      readonly tagText: string; readonly starred: boolean });
export interface FormulaNumberingEntry {
  readonly id: string;
  readonly display: FormulaDisplay;
  readonly numbered: boolean;
  readonly consumed: number;
  readonly labels: readonly FormulaNumberingLabel[];
  readonly primary: FormulaNumberingLabel | null;
}
export interface FormulaNumberingSnapshot {
  readonly entries: readonly FormulaNumberingEntry[];
  readonly nextNumber: number | null;
}
export interface FormulaNumberingSourceRow {
  readonly rowIndex: number;
  readonly hasBody: boolean;
  readonly suppressed: boolean;
  readonly tag?: { readonly text: string; readonly starred: boolean };
}
export interface FormulaNumberingSource {
  readonly suppressedByHost: boolean;
  readonly rowEligible: boolean;
  readonly starred: boolean;
  readonly rows: readonly FormulaNumberingSourceRow[];
}
export declare function inspectFormulaNumbering(
  doc: FormulaDoc, options?: { readonly numbered?: boolean },
): FormulaNumberingSource;
export declare function computeFormulaNumbering(
  items: readonly FormulaNumberingInput[], options?: FormulaNumberingOptions,
): FormulaNumberingSnapshot;

// /layout（无 DOM，供既有渲染入口共用）
export interface FormulaSoftWrapOptions {
  readonly continuationIndent?: number;
}
export type FormulaSoftWrap = false | FormulaSoftWrapOptions;
export interface FormulaLayoutWrapOptions {
  readonly wrap?: FormulaSoftWrap;
}

// 既有 /layout、/readonly、/browser 的加法字段
export interface FormulaNumberingPlacement {
  readonly numbered?: boolean;
  readonly numberingLabels?: readonly FormulaNumberingLabel[];
  readonly leader?: FormulaLeader;
  readonly numberPlacement?: 'svg' | 'external';
}
export interface FormulaNumberingGeometryRow {
  readonly rowIndex: number;
  readonly bodyRight: number;
  readonly baseline: number;
  readonly mathAxis: number;
  readonly labelLeft: number | null;
  readonly labelBaseline: number | null;
  readonly labelOnSeparateLine: boolean;
}
export interface FormulaNumberingGeometry {
  readonly width: number;
  readonly placement: 'svg' | 'external';
  readonly rows: readonly FormulaNumberingGeometryRow[];
}
export interface T11LayoutOptions extends LayoutFormulaOptions, FormulaNumberingPlacement, FormulaLayoutWrapOptions {}
export interface T11FormulaLayout extends FormulaLayoutResult {
  readonly numberingGeometry?: FormulaNumberingGeometry;
}
export interface T11RenderOptions extends RenderFormulaOptions, FormulaNumberingPlacement, FormulaLayoutWrapOptions {}
export interface T11ReadonlyUpdateOptions extends FormulaNumberingPlacement, FormulaLayoutWrapOptions {
  readonly display?: FormulaDisplay;
  readonly observeWidth?: boolean;
  readonly maxWidth?: number;
}
export interface T11ReadonlyOptions extends MountReadonlyFormulaOptions, Omit<T11ReadonlyUpdateOptions, 'maxWidth'> {
  readonly onNumberingGeometry?: (geometry: FormulaNumberingGeometry) => void;
}
export interface T11BrowserLayoutOptions extends FormulaEditorLayoutOptions, FormulaNumberingPlacement, FormulaLayoutWrapOptions {}
export interface T11FormulaEditorHandle extends FormulaEditorHandle {
  setNumberingView(options: FormulaNumberingPlacement): void;
}

// @formulaxjs/formula-editor/numbering（浏览器入口，同时重导出 core）
export interface FormulaNumberingItem extends FormulaNumberingInput {
  readonly element?: HTMLElement;
}
export interface FormulaNumberingChange {
  readonly previous: FormulaNumberingSnapshot;
  readonly current: FormulaNumberingSnapshot;
  readonly changedIds: readonly string[];
}
export interface FormulaNumberingCoordinatorOptions extends FormulaNumberingOptions {
  readonly onMount?: (item: Readonly<FormulaNumberingItem>) => void;
  readonly onUnmount?: (item: Readonly<FormulaNumberingItem>) => void;
  readonly onNumberingChange?: (change: FormulaNumberingChange) => void;
}
export interface FormulaNumberingCoordinator {
  setOptions(options: FormulaNumberingOptions): void;
  setFormulas(items: readonly FormulaNumberingItem[]): void;
  getSnapshot(): FormulaNumberingSnapshot;
  getEntry(id: string): FormulaNumberingEntry | undefined;
  getElement(id: string): HTMLElement | undefined;
  subscribe(listener: (change: FormulaNumberingChange) => void): () => void;
  destroy(): void;
}
export interface FormulaRefContext {
  readonly id: string;
  readonly entry: FormulaNumberingEntry;
  readonly label: FormulaNumberingLabel;
}
export type FormulaRefFormatter = string | ((ctx: FormulaRefContext) => string);
export interface FormulaRefOptions {
  readonly formatRef?: FormulaRefFormatter;
  readonly onError?: (issue: FormulaNumberingError) => void;
}
export interface FormulaRefScanOptions extends FormulaRefOptions {
  readonly legacyType?: false | string;
}
export interface FormulaRefBinding {
  setTarget(id: string): void;
  destroy(): void;
}
export interface FormulaRefScanBinding {
  refresh(): void;
  destroy(): void;
}
export declare function createNumberingCoordinator(
  options?: FormulaNumberingCoordinatorOptions,
): FormulaNumberingCoordinator;
export declare function mountFormulaRef(
  element: HTMLSpanElement, targetId: string, coordinator: FormulaNumberingCoordinator,
  options?: FormulaRefOptions,
): FormulaRefBinding;
export declare function scanAndBindRefs(
  root: ParentNode, coordinator: FormulaNumberingCoordinator, options?: FormulaRefScanOptions,
): FormulaRefScanBinding;

// @formulaxjs/ckeditor5-next（保留现有导出）
export type FormulaHostNumberingOptions = FormulaNumberingCoordinatorOptions & FormulaRefOptions & {
  readonly referenceButtonName?: string;
  readonly defaultDisplay?: FormulaDisplay;
};
export interface FormulaHostWrapOptions {
  readonly block?: FormulaSoftWrap;
  readonly inline?: FormulaSoftWrap;
}
export interface T11CKEditorOptions extends FormulaNextCKEditor5Options {
  readonly numbering?: false | FormulaHostNumberingOptions;
  readonly wrap?: FormulaHostWrapOptions;
}
export interface FormulaNextExecuteOptions {
  readonly display?: FormulaDisplay;
}
export interface FormulaNextReferenceExecuteOptions {
  readonly targetId?: string;
}
export interface FormulaHostNumberedModalInput extends FormulaHostModalInput {
  readonly display: FormulaDisplay;
  readonly initialNumbered?: boolean;
  readonly numberedLabel?: string;
}
export interface FormulaHostNumberedModalResult extends FormulaNextPayload {
  readonly numbered: boolean;
}
export declare function openFormulaHostNumberedModal(
  input: FormulaHostNumberedModalInput,
): Promise<FormulaHostNumberedModalResult | null>;

// 宿主示例，仅通过公开类型与绑定接口
export function bindExample(root: HTMLElement, formula: HTMLElement, ref: HTMLSpanElement) {
  const coordinator = createNumberingCoordinator({
    startNumber: 3,
    formatNumber: (n) => n === 3 ? '公式（{n}）' : `公式（${n}）`,
    leader: { char: '·', gap: 4 },
  });
  coordinator.setFormulas([{ id: 'fx-a', latex: 'x=1', display: 'block', element: formula }]);
  const one = mountFormulaRef(ref, 'fx-a', coordinator, { formatRef: '公式({n})' });
  const rest = scanAndBindRefs(root, coordinator, { legacyType: 'fx' });
  return () => { rest.destroy(); one.destroy(); coordinator.destroy(); };
}
export const ckExample: T11CKEditorOptions = {
  numbering: { startNumber: 3, defaultDisplay: 'block', leader: 'dots', formatRef: '公式{n}' },
  wrap: { block: { continuationIndent: 16 } },
};
```

实际导出使用原名扩展既有 options 和结果（上面 `T11*` 用于展示与基线类型的相容性），CKEditor 导出新增 modal 与其输入／输出类型。独立 `openFormulaHostModal(input): Promise<string | null>` 原样保留，两条 modal 路径共用保存、取消、焦点与清理逻辑。`mountReadonlyFormula()` 成功结果的 `update(latex, options?: T11ReadonlyUpdateOptions)` 保留原返回联合类型；省略第二参数复用上次有效设置，传入时整体替换 T11 显示、折行与宽度设置；切换观测策略时替换相关监听。解析失败保留上次成功渲染和设置。同一 LaTeX 在有效宽度、字体或布局选项变化时仍重绘。`createFormulaEditor` 返回带 `setNumberingView()` 的子类型，旧 `FormulaEditorHandle` 别名和已有使用方仍可沿用原接口；新方法原地替换编号显示选项，复用 AST、选区和撤销历史。兼容 TypeScript 的 ESM 与 CJS 类型入口。

## 3. 分层、生命周期与刷新

| 层 | 输入与职责 | 验收约束 |
| --- | --- | --- |
| `kernel/` | 从既有 AST 提取编号元数据。`inspectFormulaNumbering` 提取正文行、源码控制与标签；显式 `numbered: false` 设置 `suppressedByHost`，各源码行元数据完整保留。 | AST、会话与保存值均不持有宿主 ID、外部编号开关或计数器；延用基线解析与诊断。内核不依赖排版、DOM 或观察器。 |
| `/numbering/core` | 独立解析／缓存编号输入，运行纯序列分配和文本格式化。`rowEligible` 表示 `align[*]`、`alignat[*]`、`gather[*]`；索引从 0 起，对应源码逻辑行。 | 无浏览器全局可导入并计算；不引入外部运行依赖。缓存以精确 LaTeX 和解释所需选项为键。 |
| `/layout`、`/readonly`、`/browser` | 可选接受已分配的 `numberingLabels` 和图形选项。`/layout` 按纯数值宽度排版，容器测量由 `/readonly`、`/browser` 及 CKEditor 宿主负责。`undefined` 保留独立规则，显式 `[]` 关掉本次全部标签；`numbered: false` 无条件优先。 | 存在显式标签时以原 AST 源行取其数学盒；自动号以 `text` 量测。布局只使用派生标签，绝不顺推文档序列。`numberPlacement` 默认 `'svg'`，布局几何使用布局坐标，不依赖 DOM。 |
| `/numbering`、CKEditor、Playground | DOM 绑定、宿主顺序与 ID、格式化错误展示、引用控制和视图同步。 | 四个默认入口及 `/toolbar` 不把协调器 DOM、扫描器、CKEditor 或新 CSS 带入现有调用。入口新增必须验证 ESM/CJS exports 和类型产物。 |

- `computeFormulaNumbering` 每次按输入顺序计算，保留有效唯一 ID 的无号条目（`labels: []`、`primary: null`、`consumed: 0`），以便区分存在但不编号与找不到目标。LaTeX 解析失败行为同无号条目，并附原诊断。非法 ID 不注册；同一批内所有重复 ID 都从索引和计数中排除并报告，避免引用错绑。快照与条目为只读，`primary` 是 `labels[0]` 或 `null`。
- `setFormulas` 按整批替换，移除和插入在同一提交中生效，不能让订阅方看见中间重号。移除或替换 DOM 绑定时先发对应 `onUnmount`，新增或替换时再发 `onMount`，最后按需发一次 `onNumberingChange` 与订阅通知。相同 ID 更换元素会发卸载、挂载；因旧元素已断开而失去跳转时引用仍可保留已解析显示。回调看到一致的最终快照。重入调用排到当前通知后合并，以最后一批为准。`changedIds` 包含增删、编号／显示状态、条目顺序或可跳转目标变化，按新顺序、再旧顺序中的已删除 ID 排列。
- `setOptions` 整体替换编号策略，未传的配置回到默认。创建时配置的三个生命周期钩子随实例保留。按新策略原地重算已有条目，不重复挂载；同一通知周期内多次重入，只应用最后一组输入和最后一组策略。`leader` 属几何配置，由宿主在提交选项后交给现有渲染实例，连接符样式变化无需发引用更新事件。
- 正文修改若编号输入摘要、元素身份与相对顺序不变，只更新该公式的普通渲染，复用编号标签及快照，不重排其他公式、不通知引用。占号不变但标签文字改变时，只更新该条与对应引用。输入靠宿主数据变更批次提交；通用网页调用 `setFormulas`，CKEditor 监听模型 `change:data`，按配置根顺序及每根模型文档顺序收集。光标、选区、字体和几何改变不作为编号变化。文档／根卸载释放清理函数及观察器，`destroy()` 幂等、每个已挂载项卸载一次、清空状态，销毁后的订阅与更新无副作用。
- 不依赖全局可变计数或 `document`。DOM 操作使用元素的 `ownerDocument`。观察器只为已绑定的相关容器管理尺寸、挂载和引用，解绑后工作队列丢弃失效任务；独立编号计算无需定时器。

## 4. 智能折行、标签与引导符

### 4.1 纯排版折行

1. 删除根级 `hasTag → Infinity` 旁路。排版使用传入的公式文档、字体度量和 CSS px 数值，`/layout` 可在无 DOM 环境计算。只有有限正数 `maxWidth` 启用自动折行，缺省、零、负数和非有限值按未限宽处理。`wrap: false` 关闭自动折行，依然执行源码硬换行。未触发软折行时保留基线的行首间距、字形与定位。
2. 逐个源码逻辑行独立确定视觉断点。源码 `\\` 始终结束当前行，续行缩进从下一个源码行重新计算。现有 `\allowbreak` 的显式机会优先，`\nobreak` 及不可拆连接仍能封锁边界。随后优先选能放下的最靠右顶层语义断点：在有效二元／关系运算符前断（如 `+`、`-`、`\pm`、`=`），在现有语法解析出的顶层标点后断，例如 `\cdotp`、`\ldotp` 及标点类 `\mathpunct{\text{,}}`。基线数学模式拒绝裸 `,` 和 `;`，本次沿用其诊断；逗号／分号的折行用合法的 `\mathpunct{\text{,}}`／`\mathpunct{\text{;}}` 写法验证。按现有数学原子分类和上下文识别一元正负号、运算数与透明指令；软折行不得孤立二元／关系运算符，标点跟着其前面的项，且不产生空视觉行。为保证安全兜底有定义，孤立条件按布局后的行首／行尾判定，无法合法分离的相邻运算符与操作数并为一个不可拆单元。保留显式文字和胶水的既有可断／不可断语义，行首不附加上一行的自动间距。
3. 没有可用的显式或语义断点时，在当前宽度内取最靠右的安全原子边界。将分式、根式、`\left…\right`、成对的顶层定界符及其内容、带脚本的基底、既有不可拆文字／胶水组视为完整单元。成对定界符依据解析结构或同层成对符号识别，单独出现的定界符保留正文。没有安全断点且一个单元已超宽时，该单元完整独占一行，记录实际几何后继续，确保排版前进。各片段沿用同一份已测盒、源码索引和命中映射，无需重新解析、序列化或从头量测每个候选；缩放也不会拆分 LaTeX、插入 `\\` 或更改撤销历史。
4. `wrap.continuationIndent` 的单位是 CSS px，默认 12，接受有限非负值，非法值回退默认值；`0` 表示不缩进。从软折行的第二个视觉片段起，每行使用同一缩进，不逐行累加。实际缩进不超过主体预算的四分之一，并进一步缩小以给该行首个不可拆单元腾出空间，必要时归零；首行和下一个源码逻辑行不缩进。行宽测量计入缩进、带符号的水平间距和实际墨迹范围。
5. 一个普通公式、`equation`／`equation*` 的单列正文，以及 `gather`／`gather*` 的每个单列源码行，均可在以上规则下折行。保留 `align`／`alignat` 等对齐栅格的列位置、源码行距和编辑路径，整行超宽时使用可达溢出策略。嵌套多行结构作为父行的完整单元。既有编号环境是否逐行取号仍由 §1 决定。重复用相同输入和宽度布局，得到相同断点和几何。

### 4.2 编号槽、锚点与引导符

1. `maxWidth` 是主体、标签和间隙合计的可用宽度。先用与正文一致的字体设置量测各可见标签，以最宽标签加最小 `0.5em` 间距形成共享右槽。有限宽块级将槽贴右；无限宽按实际正文加槽定宽。逐个源码行以剩余宽度排主体。若剩余宽度连该行最宽的不可拆单元或对齐行都放不下，且取消预留可让主体多用空间，则该标签单独续置在其锚定源码行之后并靠右，主体按全宽布局，其他行的共享右槽不受影响。标签自身超宽时保持完整并报告实际宽度。标签续置行无引导符、无可编辑插入点。
2. 单号归 §1 选定的源码行，正常同行时锚在该行最后一个视觉片段；逐行编号也只在每个有标签源码行的最后片段出号。自动号文字对齐该片段基线，显式 `\tag` 数学盒沿用基线数学轴语义；点线沿数学轴从最后片段的实际墨迹右缘延伸到标签左缘。独立续置使用标签自己的基线与轴。纯宽度变化时，可见标签、占号、主标签和引用文本保持一致，不发编号变化事件。
3. `leader` 默认 `'none'`，`'dots'` 绘制圆点，`'dashed'` 绘制短划，`{ char, gap, color }` 默认 `·`、4 CSS px、`currentColor`。`gap` 是标记之间的额外距离，接受 0 到 32 CSS px，越界取边界，非法值回到 4；自定义 `char` 使用单个可见非控制字素，非法值回退 `·`；颜色只接受 `currentColor`、`transparent`、安全十六进制颜色或命名颜色。从正文墨迹右缘与标签左缘各留至少 `0.25em`，放不下两个完整标记时隐藏。文本和颜色使用安全属性／文本写入。行内标签按行内布局显示，引导符仅对块级启用。
4. 有宿主外层的单视觉行块级公式可用 `'external'`，由外层依据同一布局的 `bodyRight`、`labelLeft`、`baseline` 和 `mathAxis` 放置自动号及引导符；显式标签数学盒仍由 SVG 绘制。普通公式自动折行、源码多行、标签续置及无外层宿主统一回到 SVG 布局，外层清掉自己的编号和引导符，避免重复。结果的 `numberingGeometry.placement` 报告实际采用的路径，每个源码行几何记录为最后正文片段和实际标签基线；标签续置时 `labelOnSeparateLine` 为真。SVG 视口包含所有标签和引导符墨迹。引导符 `aria-hidden="true"` 且无点击区域。宽窄切换时，SVG 与外层只能有一份可读标签。

### 4.3 宿主宽度、更新与溢出

- 普通网页的 `mountReadonlyFormula` 使用 `display: 'block'` 时默认 `observeWidth: true`。宽度来自调用方提供的容器内容盒，容器应由父布局分配宽度。CKEditor 编辑视图的块级公式 widget 默认使用其实际可用内容盒，编辑弹窗使用既有独立表面宽度。每处观察的是独立分配宽度的外层，输出的 SVG 或滚动内层不得参与决定被观察宽度；flex/grid 宿主及 widget 要允许收缩（如 `min-inline-size: 0`）。只读导出的 HTML 内容仍遵守 §5.1，页面有动态宽度需求时使用挂载 API。
- 独立挂载省略 `display` 时保留旧的固定宽度行为，`displayMode` 继续只决定数学字样式。显式行内挂载及 CKEditor 行内 widget 默认不观察、不折行、不编号。普通网页行内可显式传入有效 `maxWidth` 或 `observeWidth: true`；CKEditor 行内须显式配置 `wrap.inline` 为选项对象，编号仍独立按 §1。有效固定上限与观测值同时存在时取较小者，只存在其一时使用该值；`observeWidth: false` 保留固定上限但不观察。`wrap: false` 禁用软折行，不改变编号与源码硬换行。同步 `renderFormula` 只消费数值上限；独立交互编辑器清楚区分容器测量与源码，沿用其已有限宽入口。
- 首次绘制读取已分配的内容宽度；观察器取自相应元素的 `ownerDocument.defaultView`，使用内容盒宽度；读取回退值时扣除 padding，排除边框、滚动条与 CSS transform。转为正数 CSS px 后向下量化至 `1/64 px`。宽度为零或仍未布局时，复用最近的可用宽度，无记录时使用显式上限或无上限；首次得到正宽立即补排。观察器缺失时初次量测，并通过所属窗口的 `resize` 和只读挂载 `update()` 重测。尺寸与字体重测合并到同一动画帧，相同有效宽／字体代际／视图设置不重复布局，释放监听器、观察器和待执行帧。ResizeObserver 回调不回写模型也不重新分配 ID。
- 以实际 SVG 墨迹范围及编号为准，宿主随布局高度增长，不使用固定高度或裁切来藏超宽。只有不可拆原子、对齐行或标签超过可用宽度时，启用当前公式局部横向滚动；有溢出时提供可访问名称与键盘滚动入口，内容可从首端滚到末端，外页无横向滚动。正常软折行在容器内结束，增高的 SVG 保持全部行可见。CKEditor 超宽 widget 仍可完成选择、打开弹窗及返回光标。

## 5. 宿主持久化与引用

### 5.1 HTML 和稳定 ID

| 持久化对象 | 属性和文本 | 旧数据与无脚本行为 |
| --- | --- | --- |
| 行内公式 | 保留 `<span data-formula-next="true" data-latex="…">`，允许 `data-fx-id="fx-a"`、`data-fx-numbered="true"`／`"false"`。 | 缺模式标记的旧 `span` 仍是行内公式，缺编号属性按行内默认，正文文本仍为 LaTeX。 |
| 块级公式 | `<div data-formula-next="true" data-fx-display="block" data-latex="…">`，同样允许 ID 与编号属性。 | 只有已明确标记的 `div` 进入块级转换。保留块的 LaTeX 文本用于无脚本阅读和重新编辑。 |
| 公式引用 | `<span data-fx-type="ref" data-fx-target="fx-a">公式(3)</span>`。 | 数据输出的引用文本只是静态阅读回退；加载按目标 ID 重算。失效输出 `[??]`；导出不保留焦点、高亮或事件属性。 |

`data-latex` 为公式唯一内容字段，`FormulaNextPayload` 仍只有 `latex`；ID、显示模式、显式编号开关属于宿主元素元数据。派生数字、图像、布局、计数器和配置不写入文档，引用文本是宿主引用节点的独立内容。缺编号属性维持缺省，确认过的开关写精确小写布尔值；非法值按缺省处理。引用文本及属性分别使用 CKEditor writer 或标准 DOM 属性／文本 API。

- ID 为不透明、区分大小写的字符串，约束 `^[A-Za-z][A-Za-z0-9_-]{0,127}$`。创建新公式时在宿主分配 `fx-` 前缀的唯一 ID，保留已存在 ID，编辑、移动、保存、稳定撤销与重做都沿用原 ID。旧节点第一次需要持久化引用时，与引用插入在同一模型事务里补 ID。旧无 ID 的节点在本次运行使用宿主临时标识参与编号和预览，临时标识不导出、不当成持久化引用目标。DOM API 由调用方提供 ID，选择跳转使用映射，不根据用户 ID 拼选择器。
- CKEditor 粘贴为复制语义，公式节点分配新 ID，同批可唯一判定跟随复制目标的引用一并改指新 ID，仅复制引用则保留原目标。原生移动、撤销和重做按模型身份保留 ID。整文导入出现碰撞时，按模型顺序保留第一个合法 ID、其余生成新 ID；输入引用按原 ID 指向首个，记诊断。非法／缺失 ID 不作为导入引用的替代目标。重写在 CKEditor 数据变化批次内完成，编辑视图不向模型回写数字。

### 5.2 普通网页引用与交互

- `mountFormulaRef` 绑定调用方已有的行内 `span`，更新 `textContent`、类和必要无障碍属性。缺 ID、目标不存在、目标没可见标签时显示 `[??]` 并加 `.fx-ref--broken`。有效且可跳转时语义为 `role="link"`、`tabindex="0"`，支持点击、Enter；无可跳转目标时显示静态文本，失效态提供可读名称。已编号但无目标元素时显示有效文字，等待宿主提供元素后恢复可操作状态。更新不重建引用节点、不抢占焦点、不以实时播报打扰连续重排。
- 跳转只在同一 `ownerDocument`、目标仍连接时执行，滚到合适可视位置并给公式短暂高亮；保持页面焦点在引用。尊重 `prefers-reduced-motion`，关闭平滑滚动和动画，保留静态高亮提示。目标因删除、关闭编号而失效时，撤销恢复相同 ID 可自动复活。引用解绑清除监听器、定时器和仅由绑定写入的装饰，保留静态文本；解绑不得撤销其他绑定的高亮。
- `scanAndBindRefs(root, …)` 默认扫描 `span[data-fx-type="ref"][data-fx-target]`，允许传 `legacyType: 'fx'` 识别 `span[type="fx"][data-fx-target]`，不把公式或普通标签识别为引用。先同步扫描根及其后代，再按批处理子树内引用增删、目标属性和支持的标记变动，`refresh()` 可手动同步。直接绑定优先，重扫不重复监听，也不因自身写入文字回流。绑定所有权按元素区分，销毁 scanner 只清理自己拥有的绑定；销毁 coordinator 会停掉其关联的订阅及可跳转交互。

### 5.3 CKEditor 5 与 Playground

- 默认启用编号与引用功能，块级默认启号，行内默认关号；`numbering: false` 关闭新交互和动态编号，仍读写已存在的扩展属性和静态引用，使用模型中保存的导入回退文字。`DEFAULT_MODEL_NAME`、`DEFAULT_BUTTON_NAME` 保持 `formulaNext`；新块对象 `formulaNextBlock`，新行内引用对象 `formulaNextReference`。原插入命令选中已有公式时重编同一模型节点，新插入可通过 `editor.execute(buttonName, { display: 'block' })` 或 `numbering.defaultDisplay` 指定，默认新节点是行内。检查当前模型位置允许相应对象类型，插入失败保留模型。既有标题、选区定位和焦点恢复沿用当前 adapter。
- 公式弹窗底栏紧邻确认放置原生复选框，正向标签「显示编号」／`Show number`，取消勾选即不编号。默认值来自现有元数据或行内／块级政策；展示与首次焦点顺序保持一致，滚动视口内可操作。确认在同一模型事务提交 LaTeX 与元数据；仅切换复选框时保留导入 LaTeX 的原字节，编辑公式时沿用基线保存规范化。Escape、取消、校验失败、宿主销毁与目标中途删除都不得写错节点。进入弹窗时已有编号供预览，编辑时使用本地临时计算；最终数据批次决定正文真实序号。原独立 modal 调用继续返回纯字符串。
- 注册 `formulaNextReference` 工具栏组件和命令，宿主通过同名 toolbar item 配在原插入公式按钮之后；可改组件名。新命令无 `targetId` 时打开当前文档可引用公式列表，有 ID 时走同一校验并直接插入。列表每个有效 ID 一项，含主标签和复用当前字体设置的只读预览。当目标无有效标签、已删除或模型当前位置不允许引用时禁用选择，提交前再校验。无候选显示空态；列表按模型顺序，键盘可达且焦点可见，Enter 选择、Escape 恢复触发器。多面板按已有宿主生命周期互斥。编辑视图的引用组件由 RawElement 或既有 widget 边界写动态 DOM，数据 downcast 按模型派生文本，不能从渲染后的节点反读源码。
- Playground 演示同一协调器里块级和行内混排、从 3 开始、按公式／按行、不同 `formatNumber` 和 `formatRef`、引导符三态、在固定窗口宽度下拖动父容器以演示超长公式智能折行、开关编号、删除及撤销恢复、点击跳转。用普通网页 API 演示扫描／绑定；CKEditor demo 演示弹窗勾选、引用预览与实际 HTML 导入导出。

## 6. 验收与证据

| 场景 | 验收断言 | 证据 |
| --- | --- | --- |
| T11-01 从 3 开始与重排 | 增删、前插、移动、撤销／重做；无号增量 0；一式一号；非法起号、计数上限、双实例隔离。 | 纯计算单测与 Playground 集成序列。 |
| T11-02 T7-A 兼容与逐行策略 | 12 环境逐一恢复，现有 T7-A 浏览器及单测全过；`align`／`alignat`／`gather` 按行、星号、嵌套、标签优先、根级硬换行诊断；多显式标签保留源码，引用仍命中主号。 | 基线样例与新编号矩阵；原有测试断言如需调整须注明旧值、新值和依据。 |
| T11-03 源码标号折行 | 有限宽下 `\tag` 与自动号都可折行，编号槽、视觉锚点和标签续置正确；开启／关闭后布局、命中、导出校验；不可拆原子无裁切。 | Chromium 带号长公式、56 px 图与几何断言。 |
| T11-04 编号复选框与数据回写 | 行内、块级预设及覆写；确认才写值；重开、取消、无效式、删除目标、销毁、撤销、已有数据；源码逐字和 `data-latex` 往返。 | CKEditor 独立浏览器；检查模型、HTML 与编辑视图。 |
| T11-05 格式与引导符 | 字面模板、函数含模板、函数已拼数字、多记号、异常；`formatRef` 独立；`none`、点、虚线、自定义色与间距；单行轴对齐、多行逐行右边界、窄宽隐藏。 | 单测；真实 Chromium DPR 1/2、含基线 56 px 像素比对。 |
| T11-06 协调器生命周期 | 同批快照一致、顺序稳定、监听异常／重入、无号正文编辑无重排、跨宿主、重复 ID、异常 LaTeX、解绑与销毁。 | 纯模块、无 DOM 和浏览器探针；验证通知调用次数。 |
| T11-07 引用与持久化 | 静态文本／HTML 重开，失效 `[??]` 及撤销复活，稳定 ID、复制重映射、缺 ID、字符串安全；点击、Enter、减少动画、作用域及自动扫描清理。 | 网页与 CKEditor Chromium；检查 DOM、模型和无脚本导出。 |
| T11-08 CKEditor 引用选择器 | 已编号公式预览、空态、目标中途失效、键盘与焦点；插入及删除不破坏宿主上下文。 | Chromium 宿主测试和实拍。 |
| T11-09 兼容和包体 | 旧调用可编译、ESM/CJS 导出、内核及折行无 DOM、四入口及工具栏隔离、旧包与旧适配器目录 Git 差异核对。 | 三包构建、Lint、类型、无 DOM／入口依赖检查、本地 Pages、资产对账。 |
| T11-10 智能断点与原子边界 | 选择能容纳的最靠右显式或语义断点；在 `=`、`+`、`-`、`\pm` 前与已有标点类逗号后断，裸逗号和分号继续走基线诊断，并覆盖显式换行、禁止断点、一元负号、无优先断点、安全边界兜底、分式／根式／成对及嵌套定界符／脚本／不可拆文字；测默认、自定义、零和极窄收缩的缩进，断点重复稳定。 | 纯布局固定度量矩阵，断言源码范围、盒坐标、真实宽度与 LaTeX 往返。 |
| T11-11 容器缩放与编号联动 | 只读容器和 CKEditor 栏宽在同一窗口中由宽变窄再恢复；覆盖 padding、隐藏再显示、固定上限与无观察器回退、字体重测、解绑、默认／显式行内设置、超宽单元可键盘滚动且无裁切。比较折前折后主标签、占号、引用与快照通知次数；覆盖外层／SVG 边界只画一个编号、连接符与所锚片段对齐。 | 两套新版 Chromium 场景，检查内容盒、SVG 墨迹、滚动边界、基线、编号序列、模型与实拍。 |

**实拍清单**（候选 SHA、宿主、字体、CSS 宽度、DPR 记入清单）。宽容器录单行点线和字段格式；窄容器录编号保留及连接符隐藏、带显式标签折行；两到三行录逐行连接与未编号行；56 px DPR 1/2 对照 T7-A 与 T9；CKEditor 弹窗录行内未勾选和块级勾选；CKEditor 引用选择器录预览态和空态；普通网页与 CKEditor 各录 `[??]`、撤销复活及跳转高亮。重点覆盖 320、768、1280 CSS px，并用几何断言辅助目测。另在只读网页和 CKEditor 各录同一条长公式的宽、窄、恢复三态，画面同时展示编号和对应引用。补一张极窄不可拆结构局部滚动状态，记录滚动前后墨迹。

**产品阶段回归范围**。本地与独立 QA 只运行新版 `corepack pnpm exec vitest run packages/formula-editor packages/ckeditor5-next --reporter=dot`、Chromium `corepack pnpm test:browser:formula-editor` 与 `corepack pnpm test:browser:host-ckeditor5`。网页 Playground 交互走新版编辑器 Chromium 中的演示专项。继续做包构建、Lint、类型、无 DOM、专项诊断、56 px 视觉、Pages 本地构建和旧目录 Git 差异核对。阶段验收记录真实用例数、失败／重试、未实际覆盖的浏览器与辅助技术。

**冻结与排期**。本次规格门记录基线 SHA、Markdown 与严格 TypeScript 检查、基线解析／布局可行性探针以及规格文件 SHA-256，之后由 QA 一次性列出全面结论。产品源码、部署和发布操作进入各自后续放行阶段。本次 T11 冻结同时覆盖智能断行、续行缩进与只读／CKEditor 块级容器自适应。后续 T12 按已更新计划承接多富文本编辑器插件与旧代码清理。
