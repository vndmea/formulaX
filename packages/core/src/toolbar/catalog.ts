import { BIG_OPERATORS, FUNCTION_ATOMS } from '../kernel/symbols';
import type { FormulaStructure } from '../kernel/types';
import { render } from '../readonly';
import { commandId, extraSymbols, symbolTab } from './catalog-symbols';
import { symbolExamples, templateExamples } from './structures';
import type {
  ToolbarActionContext, ToolbarActionResult, ToolbarIcon, ToolbarItem, ToolbarItemKind, ToolbarLocale,
  ToolbarPreset, ToolbarSection, ToolbarSymbolTab,
} from './types';

type Text = readonly [english: string, chinese: string];
type Structure = FormulaStructure;
const localize = (locale: ToolbarLocale, pair: Text) => pair[locale === 'en' ? 0 : 1];
const applied = (changed: boolean): ToolbarActionResult => ({ status: changed ? 'applied' : 'noop' });

export const sectionLabels: Record<ToolbarSection['id'], Text> = {
  frequent: ['Frequent', '常用'],
  templates: ['Templates', '预设模板'],
  symbols: ['Symbols', '单符号'],
  tools: ['Tools', '工具'],
};

function icon(glyph: string, color?: string): ToolbarIcon {
  return (document) => {
    const ns = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('viewBox', '0 0 28 28');
    svg.setAttribute('fill', color ?? 'currentColor');
    if (glyph === 'fraction') {
      const path = document.createElementNS(ns, 'path');
      path.setAttribute('d', 'M9 4h10v6H9zM9 18h10v6H9zM4 14h20');
      path.setAttribute('fill', 'none');
      path.setAttribute('stroke', 'currentColor');
      path.setAttribute('stroke-width', '1.5');
      path.setAttribute('stroke-linecap', 'round');
      svg.append(path);
    } else {
      const text = document.createElementNS(ns, 'text');
      text.setAttribute('x', '14');
      text.setAttribute('y', '14');
      text.setAttribute('text-anchor', 'middle');
      text.setAttribute('dominant-baseline', 'central');
      text.setAttribute('font-family', 'Cambria Math, Cambria, serif');
      text.setAttribute('font-size', glyph.length === 1 ? '22' : glyph.length < 4 ? '16' : '11');
      text.textContent = glyph;
      svg.append(text);
    }
    return svg;
  };
}

function insertLatex(context: ToolbarActionContext, source: string, focusFirstSlot = false): ToolbarActionResult {
  const result = context.commands.insertLatex(source, focusFirstSlot ? { focusFirstSlot } : undefined);
  if (result.ok) return applied(result.changed);
  return result.reason === 'invalid' ? { status: 'rejected', diagnostics: result.diagnostics } : { status: 'rejected' };
}

type ItemDefinition = {
  name: string;
  label: Text;
  glyph: string;
  color?: string;
  preview?: string;
  run: ToolbarItem['run'];
  enabled?: ToolbarItem['enabled'];
};

function structure(name: string, label: Text, glyph: string, value: Structure): ItemDefinition {
  return { name, label, glyph, run: ({ commands }) => applied(commands.insertStructure(value)) };
}

function latex(name: string, label: Text, glyph: string, source: string): ItemDefinition {
  return { name, label, glyph, run: (ctx) => insertLatex(ctx, source) };
}

function wrap(
  name: string, label: Text, glyph: string, prefix: string, suffix = '}',
): ItemDefinition {
  return {
    name, label, glyph,
    enabled: (state) => state.hasSingleMathRange || (state.mode === 'math' && state.selection === 'caret'),
    run(ctx) {
      const selected = ctx.commands.getSelectedMathLatex();
      if (selected !== null) return insertLatex(ctx, prefix + selected + suffix);
      return ctx.getState().selection === 'caret'
        ? insertLatex(ctx, prefix + suffix, true)
        : applied(false);
    },
  };
}

const templates: ItemDefinition[] = [
  structure('fraction', ['Fraction', '分式'], 'fraction', { type: 'frac' }),
  structure('root', ['Square root', '平方根'], '√', { type: 'radical', indexed: false }),
  structure('indexed-root', ['Indexed root', '带指数的根式'], 'ⁿ√', { type: 'radical', indexed: true }),
  latex('binomial', ['Binomial coefficient example', '二项式系数示例'], '(ⁿₖ)', '\\binom{n}{k}'),
  structure('sup', ['Superscript', '上标'], 'x²', { type: 'scripts', role: 'sup', allowEmptyBase: true }),
  structure('sub', ['Subscript', '下标'], 'xᵢ', { type: 'scripts', role: 'sub', allowEmptyBase: true }),
];

const delimiterItems = [
  ['parens', ['Parentheses', '圆括号'], '( )', '(', ')'],
  ['brackets', ['Square brackets', '方括号'], '[ ]', '[', ']'],
  ['braces', ['Braces', '花括号'], '{ }', '\\{', '\\}'],
  ['abs', ['Absolute value', '绝对值'], '|x|', '|', '|'],
  ['norm', ['Norm', '范数'], '‖x‖', '\\Vert', '\\Vert'],
  ['angles', ['Angle brackets', '尖括号'], '⟨ ⟩', '\\langle', '\\rangle'],
] as const;

const operatorItems = [
  ['int', ['Integral', '积分'], '∫'],
  ['iint', ['Double integral', '二重积分'], '∬'],
  ['oint', ['Contour integral', '围道积分'], '∮'],
  ['sum', ['Sum', '求和'], '∑'],
  ['prod', ['Product', '乘积'], '∏'],
  ['coprod', ['Coproduct', '余积'], '∐'],
  ['lim', ['Limit', '极限'], 'lim'],
  ['bigcup', ['Large union', '大并集'], '⋃'],
  ['bigcap', ['Large intersection', '大交集'], '⋂'],
] as const;

const functionItems = [
  ['sin', ['Sine', '正弦']], ['cos', ['Cosine', '余弦']], ['tan', ['Tangent', '正切']],
  ['log', ['Logarithm', '对数']], ['ln', ['Natural logarithm', '自然对数']], ['exp', ['Exponential', '指数函数']],
] as const;

const matrixItems = [
  ['matrix', ['Matrix', '矩阵'], '▦', 'matrix'],
  ['pmatrix', ['Parenthesized matrix', '圆括号矩阵'], '(▦)', 'pmatrix'],
  ['bmatrix', ['Bracketed matrix', '方括号矩阵'], '[▦]', 'bmatrix'],
  ['brace-matrix', ['Braced matrix', '花括号矩阵'], '{▦}', 'Bmatrix'],
  ['determinant', ['Determinant', '行列式'], '|▦|', 'vmatrix'],
  ['norm-matrix', ['Double-bar matrix', '双竖线矩阵'], '‖▦‖', 'Vmatrix'],
  ['smallmatrix', ['Small matrix', '小矩阵'], '⠿', 'smallmatrix'],
  ['cases', ['Cases', '分段'], '{▤', 'cases'],
  ['array', ['Array', '数组'], '☷', 'array'],
] as const;

const multilineItems = [
  ['aligned', ['Aligned example', '对齐示例'], '≡', '\\begin{aligned}a&=b\\\\c&=d\\end{aligned}'],
  ['gathered', ['Gathered example', '居中多行示例'], '☰', '\\begin{gathered}a=b\\\\c=d\\end{gathered}'],
  ['align', ['Numbered alignment example', '编号对齐示例'], '≡¹', '\\begin{align}a&=b\\\\c&=d\\end{align}'],
  ['align-star', ['Unnumbered alignment example', '无编号对齐示例'], '≡*', '\\begin{align*}a&=b\\\\c&=d\\end{align*}'],
  ['alignat', ['Paired alignment example', '成对对齐示例'], '≔', '\\begin{alignat}{1}a&=b\\\\c&=d\\end{alignat}'],
  ['gather', ['Gather example', '居中环境示例'], '☷', '\\begin{gather}a=b\\\\c=d\\end{gather}'],
  ['equation', ['Numbered equation example', '编号等式示例'], '=¹', '\\begin{equation}a=b\\end{equation}'],
  ['diagram', ['Commutative diagram example', '交换图示例'], '⇄', '\\begin{CD}A @>f>> B\\\\ @VVV @VVV\\\\ C @>>g> D\\end{CD}'],
] as const;

templates.push(
  ...delimiterItems.map(([name, label, glyph, open, close]) =>
    structure(name, label, glyph, { type: 'delimiters', open, close, stretchy: true }),
  ),
  ...operatorItems.map(([command, label, glyph]) => structure(command, label, glyph, { type: 'operator', command })),
  ...functionItems.map(([name, label]) => structure(name, label, name, { type: 'function', name })),
  ...matrixItems.map(([name, label, glyph, env]) => structure(name, label, glyph, { type: 'matrix', env, rows: 2, columns: 2 })),
  ...multilineItems.map(([name, label, glyph, source]) => latex(name, label, glyph, source)),
);

const oldTemplateNames = new Set(templates.map(({ name }) => name));
const extraOperators = BIG_OPERATORS.filter(({ command }) => !oldTemplateNames.has(command));
const extraFunctions = FUNCTION_ATOMS.filter(({ name }) => !oldTemplateNames.has(name));
const functionSymbols = [
  ...functionItems.map(([name, label]) => structure(name, label, name, { type: 'function', name })),
  ...extraFunctions.map(({ name }) => structure(name, [name, '函数 ' + name], name, { type: 'function', name })),
];
const functionNames = new Set(functionSymbols.map(({ name }) => name));
templates.push(
  ...extraOperators.map(({ command, glyph, limitsMode }) => {
    const sample = '\\' + command + (limitsMode === 'under' ? '_{i=1}' : '_{i=1}^{n}');
    return { ...latex(command, [command, '算子 ' + command], glyph, sample), preview: sample };
  }),
  ...functionSymbols.filter(({ name }) => !oldTemplateNames.has(name)),
  ...templateExamples.map(([, name, label, glyph, source]) => ({ ...latex(name, label, glyph, source), preview: source })),
);

const tools: ItemDefinition[] = [
  { name: 'undo', label: ['Undo', '撤销'], glyph: '↶', enabled: (state) => state.canUndo,
    run: ({ commands }) => applied(commands.undo()) },
  { name: 'redo', label: ['Redo', '重做'], glyph: '↷', enabled: (state) => state.canRedo,
    run: ({ commands }) => applied(commands.redo()) },
  wrap('bold', ['Bold', '粗体'], '𝐁', '\\mathbf{'),
  wrap('italic', ['Italic', '斜体'], '𝐼', '\\mathit{'),
  wrap('roman', ['Roman', '正体'], 'R', '\\mathrm{'),
  wrap('sans', ['Sans serif', '无衬线'], '𝖲', '\\mathsf{'),
  wrap('mono', ['Monospace', '等宽'], '𝙼', '\\mathtt{'),
  wrap('mathbb', ['Blackboard bold', '双线体'], 'ℝ', '\\mathbb{'),
  wrap('mathcal', ['Calligraphic', '花体'], 'ℱ', '\\mathcal{'),
];

const sizes = [
  ['scriptsize', ['Script size', '脚注字号'], 'A⁻⁻'], ['small', ['Small', '小号'], 'A⁻'],
  ['normalsize', ['Normal size', '正常字号'], 'A'], ['large', ['Large', '大号'], 'A⁺'],
  ['Large', ['Larger', '加大号'], 'A⁺⁺'], ['huge', ['Huge', '特大号'], 'A↑'],
] as const;

const colors = [
  ['black', ['Black', '黑色'], '#222222'], ['red', ['Red', '红色'], '#bf2626'],
  ['blue', ['Blue', '蓝色'], '#2a5fca'], ['green', ['Green', '绿色'], '#187543'],
  ['orange', ['Orange', '橙色'], '#c15906'], ['purple', ['Purple', '紫色'], '#7934a7'],
] as const;

const multilineTools = [
  ['insert-row', ['Insert row', '插入行'], '↳+', 'insertRow'],
  ['delete-row', ['Delete row', '删除行'], '↳−', 'deleteRow'],
  ['insert-column', ['Insert column', '插入列'], '↔+', 'insertColumn'],
  ['delete-column', ['Delete column', '删除列'], '↔−', 'deleteColumn'],
] as const;

tools.push(
  ...sizes.map(([name, label, glyph]) => wrap(name, label, glyph, '{\\' + name + ' ')),
  ...colors.map(([name, label, color]) => ({ ...wrap(name, label, '●', '\\textcolor{' + name + '}{'), color })),
  ...multilineTools.map(([name, label, glyph, action]) => structure(name, label, glyph, { type: 'multilineEdit', action })),
  structure('tag', ['Parenthesized tag', '带括号的标号'], '(1)', { type: 'formulaTag', starred: false }),
  structure('tag-star', ['Unparenthesized tag', '不带括号的标号'], '1*', { type: 'formulaTag', starred: true }),
);

const symbolItems: readonly [name: string, label: Text, glyph: string][] = [
  ["alpha", ["Alpha", "阿尔法"], "α"],
  ["beta", ["Beta", "贝塔"], "β"],
  ["gamma", ["Gamma", "伽马"], "γ"],
  ["delta", ["Delta", "德尔塔"], "δ"],
  ["epsilon", ["Epsilon", "艾普西隆"], "ϵ"],
  ["zeta", ["Zeta", "泽塔"], "ζ"],
  ["eta", ["Eta", "伊塔"], "η"],
  ["theta", ["Theta", "西塔"], "θ"],
  ["iota", ["Iota", "约塔"], "ι"],
  ["kappa", ["Kappa", "卡帕"], "κ"],
  ["lambda", ["Lambda", "兰姆达"], "λ"],
  ["mu", ["Mu", "缪"], "μ"],
  ["nu", ["Nu", "纽"], "ν"],
  ["xi", ["Xi", "克西"], "ξ"],
  ["omicron", ["Omicron", "奥密克戎"], "ο"],
  ["pi", ["Pi", "圆周率 Pi"], "π"],
  ["rho", ["Rho", "柔"], "ρ"],
  ["sigma", ["Sigma", "西格玛"], "σ"],
  ["tau", ["Tau", "陶"], "τ"],
  ["upsilon", ["Upsilon", "宇普西隆"], "υ"],
  ["phi", ["Phi", "斐"], "ϕ"],
  ["chi", ["Chi", "希"], "χ"],
  ["psi", ["Psi", "普赛"], "ψ"],
  ["omega", ["Omega", "欧米伽"], "ω"],
  ["varepsilon", ["Variant epsilon", "艾普西隆变体"], "ε"],
  ["vartheta", ["Variant theta", "西塔变体"], "ϑ"],
  ["varkappa", ["Variant kappa", "卡帕变体"], "ϰ"],
  ["varpi", ["Variant pi", "派变体"], "ϖ"],
  ["varrho", ["Variant rho", "柔变体"], "ϱ"],
  ["varsigma", ["Final sigma", "词尾西格玛"], "ς"],
  ["varphi", ["Variant phi", "斐变体"], "φ"],
  ["Gamma", ["Capital Gamma", "大写伽马"], "Γ"],
  ["Delta", ["Capital Delta", "大写德尔塔"], "Δ"],
  ["Theta", ["Capital Theta", "大写西塔"], "Θ"],
  ["Lambda", ["Capital Lambda", "大写兰姆达"], "Λ"],
  ["Xi", ["Capital Xi", "大写克西"], "Ξ"],
  ["Pi", ["Capital Pi", "大写圆周率"], "Π"],
  ["Sigma", ["Capital Sigma", "大写西格玛"], "Σ"],
  ["Upsilon", ["Capital Upsilon", "大写宇普西隆"], "Υ"],
  ["Phi", ["Capital Phi", "大写斐"], "Φ"],
  ["Psi", ["Capital Psi", "大写普赛"], "Ψ"],
  ["Omega", ["Capital Omega", "大写欧米伽"], "Ω"],
  ["times", ["Times", "乘号"], "×"],
  ["div", ["Division", "除号"], "÷"],
  ["cdot", ["Centered dot", "居中点"], "⋅"],
  ["pm", ["Plus or minus", "正负号"], "±"],
  ["mp", ["Minus or plus", "负正号"], "∓"],
  ["ast", ["Asterisk", "星号"], "∗"],
  ["star", ["Star", "五角星"], "⋆"],
  ["circ", ["Circle", "小圆圈"], "∘"],
  ["bullet", ["Bullet", "实心圆点"], "∙"],
  ["oplus", ["Circled plus", "圈加号"], "⊕"],
  ["otimes", ["Circled times", "圈乘号"], "⊗"],
  ["le", ["Less than or equal to", "小于等于"], "≤"],
  ["ge", ["Greater than or equal to", "大于等于"], "≥"],
  ["neq", ["Not equal to", "不等于"], "≠"],
  ["equiv", ["Equivalent to", "恒等于"], "≡"],
  ["approx", ["Approximately equal to", "约等于"], "≈"],
  ["sim", ["Similar to", "相似于"], "∼"],
  ["simeq", ["Similar or equal to", "相似或等于"], "≃"],
  ["cong", ["Congruent to", "全等于"], "≅"],
  ["propto", ["Proportional to", "正比于"], "∝"],
  ["infty", ["Infinity", "无穷"], "∞"],
  ["in", ["Element of", "属于"], "∈"],
  ["notin", ["Not an element of", "不属于"], "∉"],
  ["ni", ["Contains as an element", "包含元素"], "∋"],
  ["subset", ["Subset of", "子集"], "⊂"],
  ["supset", ["Superset of", "超集"], "⊃"],
  ["subseteq", ["Subset of or equal to", "子集或相等"], "⊆"],
  ["supseteq", ["Superset of or equal to", "超集或相等"], "⊇"],
  ["cup", ["Union", "并集"], "∪"],
  ["cap", ["Intersection", "交集"], "∩"],
  ["setminus", ["Set difference", "差集"], "∖"],
  ["emptyset", ["Empty set", "空集"], "∅"],
  ["varnothing", ["Variant empty set", "空集变体"], "∅"],
  ["forall", ["For all", "全称量词"], "∀"],
  ["exists", ["There exists", "存在量词"], "∃"],
  ["nexists", ["There does not exist", "不存在"], "∄"],
  ["neg", ["Not", "逻辑非"], "¬"],
  ["land", ["Logical and", "逻辑与"], "∧"],
  ["lor", ["Logical or", "逻辑或"], "∨"],
  ["therefore", ["Therefore", "所以"], "∴"],
  ["leftarrow", ["Left arrow", "向左箭头"], "←"],
  ["rightarrow", ["Right arrow", "向右箭头"], "→"],
  ["leftrightarrow", ["Left-right arrow", "左右箭头"], "↔"],
  ["Leftarrow", ["Double left arrow", "向左双线箭头"], "⇐"],
  ["Rightarrow", ["Double right arrow", "向右双线箭头"], "⇒"],
  ["Leftrightarrow", ["Double left-right arrow", "左右双线箭头"], "⇔"],
  ["uparrow", ["Up arrow", "向上箭头"], "↑"],
  ["downarrow", ["Down arrow", "向下箭头"], "↓"],
  ["mapsto", ["Maps to", "映射到"], "↦"],
  ["longmapsto", ["Long maps to", "长映射箭头"], "⟼"],
];

const oldSymbolNames = new Set(symbolItems.map(([name]) => name));
const newSymbols = extraSymbols.filter(({ command }) => !oldSymbolNames.has(command));
const symbols = [
  ...functionSymbols,
  ...symbolItems.map(([command, label, glyph]) => structure(command, label, glyph, { type: 'symbol', command })),
  ...newSymbols.map(({ command, glyph }) => structure(
    commandId(command), ['\\' + command, '符号 \\' + command], glyph, { type: 'symbol', command },
  )),
  ...symbolExamples.map(([, name, label, glyph, source]) => latex(name, label, glyph, source)),
];

export const itemKinds = ['templates', 'symbols', 'tools'] as const;
const prefixes: Record<ToolbarItemKind, string> = { templates: 't.', symbols: 's.', tools: 'u.' };
const definitions: Record<ToolbarItemKind, readonly ItemDefinition[]> = { templates, symbols, tools };

export function builtins(locale: ToolbarLocale): ToolbarItem[] {
  return itemKinds.flatMap((kind) => definitions[kind].map((definition) => ({
    id: prefixes[kind] + definition.name,
    kind,
    label: localize(locale, definition.label),
    icon: definition.preview !== undefined
      ? exampleIcon(definition.preview, definition.glyph)
      : icon(definition.glyph, definition.color),
    enabled: definition.enabled,
    run: definition.run,
  })));
}

const iconMetrics = {
  measureText: (value: string, style: { fontSize: number }) => ({
    width: Array.from(value).length * style.fontSize * 0.55,
    height: style.fontSize,
  }),
};

function exampleIcon(source: string, glyph: string): ToolbarIcon {
  const fallback = icon(glyph);
  return (document) => {
    const result = render(source, { document, metrics: iconMetrics, fontSize: 16 });
    if (!result.ok) return fallback(document);
    // The enclosing action provides the name. SVG geometry only supplies the preview.
    const svg = result.element as SVGSVGElement;
    svg.removeAttribute('role');
    svg.setAttribute('aria-hidden', 'true');
    return svg;
  };
}

const groups: readonly {
  kind: ToolbarItemKind;
  id: string;
  label: Text;
  glyph: string;
  full: readonly string[];
  standard: readonly string[];
}[] = [
  { kind: "templates", id: "p.fractions", label: ["Fractions and roots", "分式与根号"], glyph: "fraction",
    full: ["fraction", "root", "indexed-root", "binomial"],
    standard: ["fraction", "root", "indexed-root"] },
  { kind: "templates", id: "p.scripts", label: ["Scripts", "上下标"], glyph: "x²",
    full: ["sup", "sub"],
    standard: ["sup", "sub"] },
  { kind: "templates", id: "p.delimiters", label: ["Delimiters", "括号"], glyph: "( )",
    full: ["parens", "brackets", "braces", "abs", "norm", "angles"],
    standard: ["parens", "brackets", "braces", "abs"] },
  { kind: "templates", id: "p.operators", label: ["Large operators", "大型算子"], glyph: "∑",
    full: ["int", "iint", "oint", "sum", "prod", "coprod", "lim", "bigcup", "bigcap"],
    standard: ["int", "sum", "prod", "lim"] },
  { kind: "templates", id: "p.functions", label: ["Functions", "函数"], glyph: "ƒ",
    full: ["sin", "cos", "tan", "log", "ln", "exp"],
    standard: ["sin", "cos", "tan", "log", "ln"] },
  { kind: "templates", id: "p.matrices", label: ["Matrices and cases", "矩阵与分段"], glyph: "▦",
    full: ["matrix", "pmatrix", "bmatrix", "brace-matrix", "determinant", "norm-matrix", "smallmatrix", "cases", "array"],
    standard: ["matrix", "pmatrix", "bmatrix", "cases"] },
  { kind: "templates", id: "p.multiline", label: ["Multiline", "多行"], glyph: "≡",
    full: ["aligned", "gathered", "align", "align-star", "alignat", "gather", "equation", "diagram"],
    standard: ["aligned", "gathered", "align"] },
  { kind: "symbols", id: "p.greek-lower", label: ["Lowercase Greek", "小写希腊字母"], glyph: "α",
    full: ["alpha", "beta", "gamma", "delta", "epsilon", "zeta", "eta", "theta", "iota", "kappa", "lambda", "mu", "nu", "xi", "omicron", "pi", "rho", "sigma", "tau", "upsilon", "phi", "chi", "psi", "omega"],
    standard: ["alpha", "beta", "gamma", "delta", "epsilon", "theta", "lambda", "mu", "pi", "rho", "sigma", "phi", "omega"] },
  { kind: "symbols", id: "p.greek-variants", label: ["Greek variants", "希腊字母变体"], glyph: "ϑ",
    full: ["varepsilon", "vartheta", "varkappa", "varpi", "varrho", "varsigma", "varphi"],
    standard: ["varepsilon", "vartheta", "varphi"] },
  { kind: "symbols", id: "p.greek-upper", label: ["Uppercase Greek", "大写希腊字母"], glyph: "Δ",
    full: ["Gamma", "Delta", "Theta", "Lambda", "Xi", "Pi", "Sigma", "Upsilon", "Phi", "Psi", "Omega"],
    standard: ["Gamma", "Delta", "Theta", "Lambda", "Pi", "Sigma", "Phi", "Omega"] },
  { kind: "symbols", id: "p.arithmetic", label: ["Arithmetic", "运算"], glyph: "×",
    full: ["times", "div", "cdot", "pm", "mp", "ast", "star", "circ", "bullet", "oplus", "otimes"],
    standard: ["times", "div", "cdot", "pm", "mp", "circ"] },
  { kind: "symbols", id: "p.relations", label: ["Relations", "关系"], glyph: "≤",
    full: ["le", "ge", "neq", "equiv", "approx", "sim", "simeq", "cong", "propto"],
    standard: ["le", "ge", "neq", "equiv", "approx", "sim", "propto"] },
  { kind: "symbols", id: "p.sets", label: ["Logic and sets", "逻辑与集合"], glyph: "∈",
    full: ["infty", "in", "notin", "ni", "subset", "supset", "subseteq", "supseteq", "cup", "cap", "setminus", "emptyset", "varnothing", "forall", "exists", "nexists", "neg", "land", "lor", "therefore"],
    standard: ["infty", "in", "notin", "subset", "subseteq", "cup", "cap", "emptyset", "forall", "exists", "neg", "land", "lor"] },
  { kind: "symbols", id: "p.arrows", label: ["Arrows", "箭头"], glyph: "→",
    full: ["leftarrow", "rightarrow", "leftrightarrow", "Leftarrow", "Rightarrow", "Leftrightarrow", "uparrow", "downarrow", "mapsto", "longmapsto"],
    standard: ["leftarrow", "rightarrow", "leftrightarrow", "Rightarrow", "Leftrightarrow", "mapsto"] },
  { kind: "tools", id: "g.history", label: ["History", "历史"], glyph: "↶",
    full: ["undo", "redo"],
    standard: ["undo", "redo"] },
  { kind: "tools", id: "p.style", label: ["Style", "样式"], glyph: "𝐁",
    full: ["bold", "italic", "roman", "sans", "mono"],
    standard: ["bold", "italic", "roman"] },
  { kind: "tools", id: "p.size", label: ["Size", "字号"], glyph: "A",
    full: ["scriptsize", "small", "normalsize", "large", "Large", "huge"],
    standard: ["small", "normalsize", "large"] },
  { kind: "tools", id: "p.color", label: ["Color", "颜色"], glyph: "●",
    full: ["black", "red", "blue", "green", "orange", "purple"],
    standard: ["black", "red", "blue", "green"] },
  { kind: "tools", id: "p.multiline-edit", label: ["Multiline editing", "多行编辑"], glyph: "↳",
    full: ["insert-row", "delete-row", "insert-column", "delete-column", "tag", "tag-star"],
    standard: [] },
];

export function presetLayout(
  preset: ToolbarPreset, locale: ToolbarLocale, custom: readonly ToolbarItem[] = [],
): readonly ToolbarSection[] {
  return [
    { id: 'frequent', label: localize(locale, sectionLabels.frequent) },
    ...itemKinds.map((kind): ToolbarSection => {
      const children: NonNullable<Extract<ToolbarSection, { id: ToolbarItemKind }>['children']>[number][] = [];
      for (const group of groups) {
        if (group.kind !== kind || !group[preset].length) continue;
        const label = localize(locale, group.label);
        const refs = group[preset].map((name) => ({ type: 'item' as const, id: prefixes[kind] + name }));
        if (group.id === 'g.history') children.push({ type: 'group', id: group.id, label, children: refs });
        else children.push({ type: 'palette', id: group.id, icon: icon(group.glyph), label, children: refs });
      }
      const customItems = custom.filter((item) => item.kind === kind);
      if (preset === 'full' && customItems.length) {
        children.push({
          type: 'group', id: 'g.custom-' + kind, label: locale === 'en' ? 'Custom' : '自定义',
          children: customItems.map(({ id }) => ({ type: 'item', id })),
        });
      }
      return { id: kind, label: localize(locale, sectionLabels[kind]), children };
    }),
  ];
}


const extraTemplateGroups = [
  { id: 'p.accents', label: ['Accents and annotations', '修饰与注记'], glyph: 'x̂' },
  { id: 'p.stretch-arrows', label: ['Stretch arrows', '拉伸箭头'], glyph: '⟶' },
  { id: 'p.spacing-boxes', label: ['Spacing, boxes and rules', '空白、盒与规则'], glyph: '□' },
  { id: 'p.font-forms', label: ['Text and letterforms', '文本与数学字形'], glyph: 'ℱ' },
] as const;

const symbolTabLabels = [
  ['basic', ['Basic math', '基础数学']],
  ['greek', ['Greek', '希腊字母']],
  ['operations', ['Binary operations', '二元运算']],
  ['relations', ['Relations', '关系与否定关系']],
  ['sets', ['Sets and logic', '集合与逻辑']],
  ['arrows', ['Arrows and harpoons', '箭头与鱼叉']],
  ['misc', ['Miscellaneous and punctuation', '杂项符号与标点']],
  ['custom', ['Custom', '自定义']],
] as const;

export function symbolTabs(locale: ToolbarLocale, custom: readonly ToolbarItem[] = []): ToolbarSymbolTab[] {
  return symbolTabLabels.map(([id, label]) => ({
    id,
    label: localize(locale, label),
    ids: id === 'custom' ? custom.filter((item) => item.kind === 'symbols').map((item) => item.id) : [
      ...extraSymbols.filter((entry) => symbolTab(entry) === id).map(({ command }) => 's.' + commandId(command)),
      ...symbolExamples.filter(([tab]) => tab === id).map(([, name]) => 's.' + name),
      ...(id === 'basic' ? functionSymbols.map(({ name }) => 's.' + name) : []),
    ],
  }));
}

export function fullLayout(locale: ToolbarLocale, custom: readonly ToolbarItem[] = []): ToolbarSection[] {
  return itemKinds.map((kind): ToolbarSection => {
    const children: NonNullable<Extract<ToolbarSection, { id: ToolbarItemKind }>['children']>[number][] = [];
    for (const group of groups) {
      if (group.kind !== kind || !group.full.length) continue;
      const label = localize(locale, group.label);
      let names = group.full;
      if (group.id === 'g.history') {
        children.push({ type: 'group', id: group.id, label, children: names.map((name) => itemRef(kind, name)) });
        continue;
      }
      if (kind === 'tools' && group.id !== 'p.style') continue;
      if (group.id === 'p.style') names = [...names, 'mathbb', 'mathcal'];
      if (group.id === 'p.operators') names = [...names, ...extraOperators.map(({ command }) => command)];
      if (group.id === 'p.functions') names = names.filter((name) => !functionNames.has(name));
      names = [...names, ...templateExamples.filter(([id]) => id === group.id).map(([, name]) => name)];
      children.push({
        type: 'palette', id: group.id, icon: icon(group.glyph), label,
        children: names.map((name) => itemRef(kind, name)),
      });
    }
    if (kind === 'templates') {
      for (const group of extraTemplateGroups) {
        children.push({
          type: 'palette', id: group.id, icon: icon(group.glyph), label: localize(locale, group.label),
          children: templateExamples.filter(([id]) => id === group.id).map(([, name]) => itemRef(kind, name)),
        });
      }
    }
    if (kind === 'symbols') {
      for (const { id, label, ids } of symbolTabs(locale)) {
        const extra = ids.filter((action) => !oldSymbolNames.has(action.slice(2)));
        if (extra.length) children.push({
          type: 'palette', id: 'p.expanded-' + id, label, icon: icon('⋯'),
          children: extra.map((action) => ({ type: 'item', id: action })),
        });
      }
    }
    const customItems = custom.filter((item) => item.kind === kind);
    if (customItems.length) {
      children.push({
        type: 'group', id: 'g.custom-' + kind, label: locale === 'en' ? 'Custom' : '自定义',
        children: customItems.map(({ id }) => ({ type: 'item', id })),
      });
    }
    return { id: kind, label: localize(locale, sectionLabels[kind]), children };
  });
}

function itemRef(kind: ToolbarItemKind, name: string): { type: 'item'; id: string } {
  return { type: 'item', id: prefixes[kind] + name };
}
