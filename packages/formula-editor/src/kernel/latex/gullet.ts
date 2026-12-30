/**
 * gullet.ts — 宏展开层（expand-then-parse）。
 * 架构裁定 1：宏 = 解析期 token 流变换，插入 lexer 与结构 parser 之间。
 * posMap 把诊断位置重映射回源：展开体 token → 定义处、实参 → 调用处、直通 → 自身。
 */

import type { FormulaDiagnostic, FormulaDiagnosticType } from '../types';
import { isMatrixEnv, isCasesFamily } from '../matrix-env';
import { isMultilineEnv } from '../multiline-env';
import { getBigOperator, getFunctionAtom } from '../symbols';
import { getAccent, getOverUnder, getTextAccent } from '../accents';
import { getFontEntry, isPmbCommand } from '../font';
import { getText, isTextSymbolCommand } from '../text';
import { getDeclaration } from '../declarations';
import { getSpacing } from '../spacing';
import { FRACTION_INFIX_COMMANDS } from '../fraction';
import { scanVerbatim } from './verbatim';

export type GulletTokenKind =
  | 'command'     // \ + 字母串（控制字）或 \ + 单个非字母（控制符号，含 \\）
  | 'verbatim'    // Complete literal atom, opaque to expansion and grouping.
  | 'groupStart'  // {
  | 'groupEnd'    // }
  | 'arg'         // #1..#9（# 后跟连续数字）
  | 'hash'        // 单个 #（后不跟数字）—— 字面 #，D1 拒绝
  | 'char';       // 其余单字符

export interface GulletToken {
  readonly kind: GulletTokenKind;
  /** 源内连续切片；字符 j 的源位置 = pos + j。 */
  readonly raw: string;
  readonly pos: number;
  readonly separated?: true;
}

export interface ExpandedLatex {
  text: string;
  /** posMap[i] = text 第 i 字符的源位置；直通恒等 posMap[i]===i。 */
  posMap: number[];
  /** 展开后 \begin{...} 起始位置 → \arraystretch 值。 */
  stretchMap: Map<number, number>;
}

const LETTER = /^[A-Za-z]$/;
const DIGIT = /^[0-9]$/;

/** 切分源为 gullet token 流。控制字/控制符号与 parse.ts readCommandName 同口径。 */
export function tokenizeLatex(source: string): GulletToken[] {
  const tokens: GulletToken[] = [];
  const len = source.length;
  let i = 0;

  while (i < len) {
    const char = source[i];

    if (char === '%') {
      while (i < len && source[i] !== '\r' && source[i] !== '\n') i += 1;
      if (source[i] === '\r') i += 1;
      if (source[i] === '\n') i += 1;
      continue;
    }

    if (char === '\\') {
      const pos = i;
      if (i + 1 < len && LETTER.test(source[i + 1])) {
        // 控制字：\ + 连续字母串（如 \def、\mathbb、\cr、\R）。
        let j = i + 1;
        while (j < len && LETTER.test(source[j])) {
          j += 1;
        }
        const raw = source.slice(i, j);
        if (raw === '\\verb' && !isDefinitionTarget(tokens)) {
          const literal = scanVerbatim(source, j);
          if ('diagnostic' in literal) {
            const { type, position, message } = literal.diagnostic;
            throw new ExpandError(type, position, message);
          }
          tokens.push({ kind: 'verbatim', raw: source.slice(i, literal.end), pos });
          i = literal.end;
          continue;
        }
        tokens.push({ kind: 'command', raw, pos, ...(source[j] === '%' ? { separated: true } : {}) });
        i = j;
      } else {
        // 控制符号：\ + 单个非字母（含孤立结尾 \）。
        tokens.push({ kind: 'command', raw: source.slice(i, i + 2), pos });
        i += 2;
      }
      continue;
    }

    if (char === '#') {
      const pos = i;
      let j = i + 1;
      while (j < len && DIGIT.test(source[j])) {
        j += 1;
      }
      if (j === i + 1) {
        // 裸 #（非 \#，后不跟数字）：由 parse 层 invalid-character 拒绝。
        tokens.push({ kind: 'hash', raw: '#', pos });
        i += 1;
      } else {
        tokens.push({ kind: 'arg', raw: source.slice(i, j), pos });
        i = j;
      }
      continue;
    }

    if (char === '{') {
      tokens.push({ kind: 'groupStart', raw: '{', pos: i });
      i += 1;
      continue;
    }
    if (char === '}') {
      tokens.push({ kind: 'groupEnd', raw: '}', pos: i });
      i += 1;
      continue;
    }

    tokens.push({ kind: 'char', raw: char, pos: i });
    i += 1;
  }

  return tokens;
}

function isDefinitionTarget(tokens: GulletToken[]): boolean {
  let index = tokens.length - 1;
  while (isSpaceTok(tokens[index])) index -= 1;
  const braced = tokens[index]?.kind === 'groupStart';
  if (braced) {
    index -= 1;
    while (isSpaceTok(tokens[index])) index -= 1;
  }
  const previous = tokens[index];
  if (previous?.kind !== 'command') return false;
  const name = commandName(previous);
  if (name === 'newcommand' || name === 'renewcommand' || name === 'providecommand') return true;
  return !braced && (isDefCommandName(name) || name === 'let' || name === 'futurelet');
}

/** 一个宏定义：定义体 token 流 + 参数个数（0..9）。 */
export interface MacroDef {
  readonly tokens: GulletToken[];
  readonly numArgs: number;
  /** 预定义宏标记（\R 等）：展开时 body 重定位到调用处，而非定义处。 */
  readonly builtin?: boolean;
  /** 引擎参数标记（\arraystretch）：\begin 时读值，不参与普通宏展开语义。 */
  readonly engineParam?: boolean;
  /** T5-B2 专用展开助手：`\Braket`/`\Set`/`\set` 的实参扫描方式（不暴露给用户）。 */
  readonly helper?: BraketHelperKind;
}

/**
 * T5-B2 助手种类：三者外层定界符与首个分隔符规则不同。
 * `set` 与 `smallset` 必须分开登记——`\Set` 外层是 `\left\{ … \right\}`，`\set` 是普通花括号。
 */
export type BraketHelperKind = 'braket' | 'set' | 'smallset';

/**
 * 宏作用域栈（架构裁定 3）：下标 0 为全局层，之上为花括号组/环境体的本地层。
 * \gdef/\global/\xdef 写全局层；其余写当前顶层；lookup 自顶向下，先本地后全局。
 */
export class Namespace {
  private readonly scopes: Array<Map<string, MacroDef>> = [new Map()];

  has(name: string): boolean {
    return this.get(name) !== undefined;
  }

  get(name: string): MacroDef | undefined {
    for (let i = this.scopes.length - 1; i >= 0; i -= 1) {
      const def = this.scopes[i].get(name);
      if (def !== undefined) {
        return def;
      }
    }
    return undefined;
  }

  set(name: string, def: MacroDef, global: boolean): void {
    const scope = global ? this.scopes[0] : this.scopes[this.scopes.length - 1];
    scope.set(name, def);
  }

  beginGroup(): void {
    this.scopes.push(new Map());
  }

  endGroup(): void {
    if (this.scopes.length > 1) {
      this.scopes.pop();
    }
  }
}

/**
 * 预定义宏（5-I10 首批 + 5-I12 带参）：\R/\Z/\N/\cnums/\Complex → \mathbb{X}；
 * \bra/\ket/\braket/\Bra/\Ket 为带参宏（numArgs = 1，body 用 #1）。
 * body tokens 为展开目标的 token 化（pos 相对字面量，展开时重定位到调用处）。
 * \mathinner 不实现（5-P10 裁定 6：不新增节点、丢弃包装，内容按 Ord），
 * 故 bra/ket 展开体直接给 \langle … | 序列。
 */
interface BuiltinMacroSpec {
  readonly name: string;
  readonly literal: string;
  readonly numArgs: number;
  /** T5-B2：\Braket/\Set/\set 走专用助手，literal 仅占位不参与展开。 */
  readonly helper?: BraketHelperKind;
}

const PREDEFINED_MACROS: readonly BuiltinMacroSpec[] = [
  { name: 'R', literal: '\\mathbb{R}', numArgs: 0 },
  { name: 'Z', literal: '\\mathbb{Z}', numArgs: 0 },
  { name: 'N', literal: '\\mathbb{N}', numArgs: 0 },
  { name: 'cnums', literal: '\\mathbb{C}', numArgs: 0 },
  { name: 'Complex', literal: '\\mathbb{C}', numArgs: 0 },
  // 5-I12 bra/ket（KaTeX macros.ts:920-924；mathinner 包装按裁定 6 丢弃）。
  // 实参用花括号包裹：展开后是文本流，`\langle` 后直接接字母会被读成 `\langlex`。
  { name: 'bra', literal: '\\langle{#1}|', numArgs: 1 },
  { name: 'ket', literal: '|{#1}\\rangle', numArgs: 1 },
  { name: 'braket', literal: '\\langle{#1}\\rangle', numArgs: 1 },
  { name: 'Bra', literal: '\\left\\langle{#1}\\right|', numArgs: 1 },
  { name: 'Ket', literal: '\\left|{#1}\\right\\rangle', numArgs: 1 },
  // 5-I13 零参纯别名 63 条（KaTeX v0.19.1 src/macros.ts 逐条原样提取）。
  // 剔除 \lq（反引号）与 \rq（prime 语义，非别名）；序列化保存展开后形式。
  // T5-B2（KaTeX macros.ts:925-976 braketHelper）：\Braket/\Set/\set 为 JS 函数宏，
  // 实参须按分隔竖线改写，字符串宏表无法表达，改由 expandBraketHelper 展开。
  // 三者 literal 仅占位；\bra@ket/\bra@set 不登记（用户直接写报 invalid-character，派单 §6 第 3 条）。
  { name: 'Braket', literal: '', numArgs: 1, helper: 'braket' },
  { name: 'Set', literal: '', numArgs: 1, helper: 'set' },
  { name: 'set', literal: '', numArgs: 1, helper: 'smallset' },
  // -- 正体希腊大写 → \mathrm（13 条）
  { name: 'Alpha', literal: '\\mathrm{A}', numArgs: 0 },
  { name: 'Beta', literal: '\\mathrm{B}', numArgs: 0 },
  { name: 'Chi', literal: '\\mathrm{X}', numArgs: 0 },
  { name: 'Epsilon', literal: '\\mathrm{E}', numArgs: 0 },
  { name: 'Eta', literal: '\\mathrm{H}', numArgs: 0 },
  { name: 'Iota', literal: '\\mathrm{I}', numArgs: 0 },
  { name: 'Kappa', literal: '\\mathrm{K}', numArgs: 0 },
  { name: 'Mu', literal: '\\mathrm{M}', numArgs: 0 },
  { name: 'Nu', literal: '\\mathrm{N}', numArgs: 0 },
  { name: 'Omicron', literal: '\\mathrm{O}', numArgs: 0 },
  { name: 'Rho', literal: '\\mathrm{P}', numArgs: 0 },
  { name: 'Tau', literal: '\\mathrm{T}', numArgs: 0 },
  { name: 'Zeta', literal: '\\mathrm{Z}', numArgs: 0 },
  // -- 变体希腊 → \mathit（11 条）
  { name: 'varDelta', literal: '\\mathit{\\Delta}', numArgs: 0 },
  { name: 'varGamma', literal: '\\mathit{\\Gamma}', numArgs: 0 },
  { name: 'varLambda', literal: '\\mathit{\\Lambda}', numArgs: 0 },
  { name: 'varOmega', literal: '\\mathit{\\Omega}', numArgs: 0 },
  { name: 'varPhi', literal: '\\mathit{\\Phi}', numArgs: 0 },
  { name: 'varPi', literal: '\\mathit{\\Pi}', numArgs: 0 },
  { name: 'varPsi', literal: '\\mathit{\\Psi}', numArgs: 0 },
  { name: 'varSigma', literal: '\\mathit{\\Sigma}', numArgs: 0 },
  { name: 'varTheta', literal: '\\mathit{\\Theta}', numArgs: 0 },
  { name: 'varUpsilon', literal: '\\mathit{\\Upsilon}', numArgs: 0 },
  { name: 'varXi', literal: '\\mathit{\\Xi}', numArgs: 0 },
  // -- 箭头（14 条）
  { name: 'Harr', literal: '\\Leftrightarrow', numArgs: 0 },
  { name: 'Larr', literal: '\\Leftarrow', numArgs: 0 },
  { name: 'Lrarr', literal: '\\Leftrightarrow', numArgs: 0 },
  { name: 'Rarr', literal: '\\Rightarrow', numArgs: 0 },
  { name: 'darr', literal: '\\downarrow', numArgs: 0 },
  { name: 'hArr', literal: '\\Leftrightarrow', numArgs: 0 },
  { name: 'harr', literal: '\\leftrightarrow', numArgs: 0 },
  { name: 'lArr', literal: '\\Leftarrow', numArgs: 0 },
  { name: 'larr', literal: '\\leftarrow', numArgs: 0 },
  { name: 'lrArr', literal: '\\Leftrightarrow', numArgs: 0 },
  { name: 'lrarr', literal: '\\leftrightarrow', numArgs: 0 },
  { name: 'rArr', literal: '\\Rightarrow', numArgs: 0 },
  { name: 'rarr', literal: '\\rightarrow', numArgs: 0 },
  { name: 'uarr', literal: '\\uparrow', numArgs: 0 },
  // -- 集合与数集（3 条）
  { name: 'Reals', literal: '\\mathbb{R}', numArgs: 0 },
  { name: 'natnums', literal: '\\mathbb{N}', numArgs: 0 },
  { name: 'reals', literal: '\\mathbb{R}', numArgs: 0 },
  // -- 符号与关系（17 条）
  { name: 'Bbbk', literal: '\\Bbb{k}', numArgs: 0 },
  { name: 'alef', literal: '\\aleph', numArgs: 0 },
  { name: 'alefsym', literal: '\\aleph', numArgs: 0 },
  { name: 'empty', literal: '\\emptyset', numArgs: 0 },
  { name: 'exist', literal: '\\exists', numArgs: 0 },
  { name: 'image', literal: '\\Im', numArgs: 0 },
  { name: 'infin', literal: '\\infty', numArgs: 0 },
  { name: 'isin', literal: '\\in', numArgs: 0 },
  { name: 'ne', literal: '\\neq', numArgs: 0 },
  { name: 'plusmn', literal: '\\pm', numArgs: 0 },
  { name: 'real', literal: '\\Re', numArgs: 0 },
  { name: 'sdot', literal: '\\cdot', numArgs: 0 },
  { name: 'sub', literal: '\\subset', numArgs: 0 },
  { name: 'sube', literal: '\\subseteq', numArgs: 0 },
  { name: 'thetasym', literal: '\\vartheta', numArgs: 0 },
  { name: 'dotsb', literal: '\\cdots', numArgs: 0 },
  { name: 'dotsm', literal: '\\cdots', numArgs: 0 },
  // -- 点与间距（5 条）
  { name: 'dotsi', literal: '\\!\\cdots', numArgs: 0 },
  { name: 'medspace', literal: '\\:', numArgs: 0 },
  { name: 'thinspace', literal: '\\,', numArgs: 0 },
  { name: 'thickspace', literal: '\\;', numArgs: 0 },
  { name: 'negthinspace', literal: '\\!', numArgs: 0 },
  // T7-B13：P13 零参宏机制下的符号、双线箭头与复合关系别名。
  { name: 'weierp', literal: '\\wp', numArgs: 0 },
  { name: 'supe', literal: '\\supseteq', numArgs: 0 },
  { name: 'Darr', literal: '\\Downarrow', numArgs: 0 },
  { name: 'dArr', literal: '\\Downarrow', numArgs: 0 },
  { name: 'Uarr', literal: '\\Uparrow', numArgs: 0 },
  { name: 'uArr', literal: '\\Uparrow', numArgs: 0 },
  { name: 'bull', literal: '\\bullet', numArgs: 0 },
  { name: 'clubs', literal: '\\clubsuit', numArgs: 0 },
  { name: 'diamonds', literal: '\\diamondsuit', numArgs: 0 },
  { name: 'hearts', literal: '\\heartsuit', numArgs: 0 },
  { name: 'spades', literal: '\\spadesuit', numArgs: 0 },
  { name: 'Dagger', literal: '\\ddagger', numArgs: 0 },
  { name: 'sect', literal: '\\S', numArgs: 0 },
  { name: 'colonequals', literal: '\\coloneqq', numArgs: 0 },
  { name: 'coloncolon', literal: '\\dblcolon', numArgs: 0 },
  { name: 'coloncolonapprox', literal: '\\Colonapprox', numArgs: 0 },
  { name: 'coloncolonequals', literal: '\\Coloneqq', numArgs: 0 },
  { name: 'coloncolonminus', literal: '\\Coloneq', numArgs: 0 },
  { name: 'coloncolonsim', literal: '\\Colonsim', numArgs: 0 },
  { name: 'colonminus', literal: '\\coloneq', numArgs: 0 },
  { name: 'equalscolon', literal: '\\eqqcolon', numArgs: 0 },
  { name: 'equalscoloncolon', literal: '\\Eqqcolon', numArgs: 0 },
  { name: 'minuscolon', literal: '\\eqcolon', numArgs: 0 },
  { name: 'minuscoloncolon', literal: '\\Eqcolon', numArgs: 0 },
  // 5-I14（P14）逻辑蕴含宏（KaTeX macros.ts:383-385 原样展开体）：
  // \DOTSB 为零宽标记不复刻（L4）；展开后保存为 `\;\Longleftrightarrow\;` 形式。
  { name: 'iff', literal: '\\;\\Longleftrightarrow\\;', numArgs: 0 },
  { name: 'implies', literal: '\\;\\Longrightarrow\\;', numArgs: 0 },
  { name: 'impliedby', literal: '\\;\\Longleftarrow\\;', numArgs: 0 },
];

/** 把预定义宏注入 namespace 全局层。 */
export function installBuiltinMacros(ns: Namespace): void {
  for (const spec of PREDEFINED_MACROS) {
    ns.set(
      spec.name,
      {
        tokens: tokenizeLatex(spec.literal),
        numArgs: spec.numArgs,
        builtin: true,
        helper: spec.helper,
      },
      true,
    );
  }
}

/** 展开结果：成功给出展开后文本 + 位置映射 + arraystretch 表；失败给出诊断。 */
export type ExpandResult =
  | { ok: true; text: string; posMap: number[]; stretchMap: Map<number, number> }
  | { ok: false; diagnostics: FormulaDiagnostic[] };

/** 展开阶段的诊断（位置已在源坐标系，无需 posMap 重映射）。 */
class ExpandError extends Error {
  constructor(
    readonly type: FormulaDiagnosticType,
    readonly position: number,
    message: string,
  ) {
    super(message);
  }
}

/** 组来源类型（与 Namespace 作用域栈同步推进；M1 的 \endgroup 配对校验用）。 */
type GroupKind = 'brace' | 'env' | 'begingroup';

/** 展开循环的共享状态。 */
interface ExpandContext {
  ns: Namespace;
  /** 展开后文本（逐字符）。 */
  chunks: string[];
  /** 与 chunks 对齐的源位置。 */
  positions: number[];
  /** Tokens introduced by the new builtin expansion, including saved definition bodies. */
  builtinOutput: WeakSet<GulletToken>;
  controlWordTail: 'original' | 'separated-output' | undefined;
  stretchMap: Map<number, number>;
  /** 展开计数（守卫 macro-expansion-limit）。 */
  expansions: number;
  /** 最外层用户可见引用位置（守卫诊断定位）。 */
  rootPos: number | null;
  /** 源长度（EOF 诊断定位）。 */
  end: number;
  /** 组来源栈：`{`→brace、`\begin`→env、`\begingroup`→begingroup（M1）。 */
  groups: GroupKind[];
}

/** 把一个 token 的 raw（源内连续切片）逐字符送入输出流，记录源位置 pos + j（钳制在源长度内）。 */
function emit(t: GulletToken, ctx: ExpandContext, pos = t.pos, fromBuiltin = false): void {
  const { raw } = t;
  const builtinOutput = fromBuiltin || ctx.builtinOutput.has(t);
  if (ctx.controlWordTail !== undefined && (builtinOutput || ctx.controlWordTail === 'separated-output')
    && LETTER.test(raw[0] ?? '')) {
    ctx.chunks.push(' ');
    ctx.positions.push(Math.min(pos, ctx.end));
  }
  if (isControlWord(t)) {
    const name = commandName(t);
    const decorated = getAccent(name)?.decoration !== undefined || getOverUnder(name)?.decoration !== undefined
      || getTextAccent(name) !== undefined || isTextSymbolCommand(name) || getText(name)?.bareArgument;
    ctx.controlWordTail = builtinOutput || decorated || t.separated || isStyleOrTextResetCommand(t) ? 'separated-output' : 'original';
  } else {
    ctx.controlWordTail = undefined;
  }
  for (let j = 0; j < raw.length; j += 1) {
    ctx.chunks.push(raw[j]);
    ctx.positions.push(Math.min(pos + j, ctx.end));
  }
}

/** 宏展开入口：tokenize → 展开 → 产出文本 + 位置映射 + arraystretch 表。 */
export function expandLatex(source: string): ExpandResult {
  const ns = new Namespace();
  installBuiltinMacros(ns);

  const ctx: ExpandContext = {
    ns,
    chunks: [],
    positions: [],
    builtinOutput: new WeakSet(),
    controlWordTail: undefined,
    stretchMap: new Map(),
    expansions: 0,
    rootPos: null,
    end: source.length,
    groups: [],
  };

  try {
    run(tokenizeLatex(source), ctx);
  } catch (error) {
    if (error instanceof ExpandError) {
      return {
        ok: false,
        diagnostics: [{ type: error.type, position: error.position, message: error.message }],
      };
    }
    throw error;
  }

  return {
    ok: true,
    text: ctx.chunks.join(''),
    posMap: ctx.positions,
    stretchMap: ctx.stretchMap,
  };
}

/**
 * 展开主循环（迭代扫 token 流）。花括号组开/关本地作用域并原样输出；
 * \relax 零宽消费（D6）；预定义宏（numArgs=0）就地展开到调用处；
 * 其余一律直通。命令定义（\def 族等）与用户宏引用展开在后续段补。
 */
function run(tokens: GulletToken[], ctx: ExpandContext): void {
  let i = 0;
  while (i < tokens.length) {
    const tok = tokens[i];

    if (tok.kind === 'groupStart') {
      ctx.ns.beginGroup();
      ctx.groups.push('brace');
      emit(tok, ctx);
      i += 1;
      continue;
    }
    if (tok.kind === 'groupEnd') {
      const top = ctx.groups[ctx.groups.length - 1];
      if (top === 'begingroup') {
        // D1：`}` 不能关闭 `\begingroup` 作用域（KaTeX：Expected '\endgroup', got '}'）。
        throw new ExpandError('unexpected-close', tok.pos, 'unexpected } (expected \\endgroup)');
      }
      if (top === 'env') {
        // N1（防御性加固）：`}` 不能关闭环境作用域；栈空时仍交解析层，保持既有诊断。
        throw new ExpandError('unexpected-close', tok.pos, 'unexpected } (inside environment)');
      }
      ctx.ns.endGroup();
      ctx.groups.pop();
      emit(tok, ctx);
      i += 1;
      continue;
    }

    if (tok.kind === 'command') {
      const name = tok.raw.slice(1);
      if (name === 'begin') {
        recordMatrixStretch(tokens, i, ctx);
        // 架构裁定 3：环境体开本地宏作用域，\end 对应关闭（scopeMatrix 1）。
        ctx.ns.beginGroup();
        ctx.groups.push('env');
      }
      if (name === 'end') {
        const top = ctx.groups[ctx.groups.length - 1];
        if (top === 'begingroup') {
          // D1：`\end` 不能关闭 `\begingroup` 作用域（KaTeX：Expected '\endgroup', got '\end'）。
          throw new ExpandError('unexpected-close', tok.pos, 'unexpected \\end (expected \\endgroup)');
        }
        if (top === 'brace') {
          // N1（防御性加固）：`\end` 不能关闭花括号组；栈空时仍交解析层。
          throw new ExpandError('unexpected-close', tok.pos, 'unexpected \\end (unclosed group)');
        }
        ctx.ns.endGroup();
        ctx.groups.pop();
      }
      if (name === 'relax') {
        i += 1;
        continue;
      }
      if (name === 'begingroup') {
        ctx.ns.beginGroup();
        ctx.groups.push('begingroup');
        i += 1;
        continue;
      }
      if (name === 'endgroup') {
        if (ctx.groups.pop() !== 'begingroup') {
          throw new ExpandError('unexpected-close', tok.pos, 'unexpected \\endgroup');
        }
        ctx.ns.endGroup();
        i += 1;
        continue;
      }
      if (name === 'expandafter') {
        i = handleExpandafter(tokens, i, ctx);
        continue;
      }
      if (name === 'noexpand') {
        i = handleNoexpand(tokens, i, ctx);
        continue;
      }
      if (name === 'mathchoice') {
        i = handleMathchoice(tokens, i, ctx);
        continue;
      }
      if (name === 'long' || name === 'global' || isDefCommandName(name)) {
        i = handleMacroDefinition(tokens, i, ctx);
        continue;
      }
      if (name === 'let') {
        i = handleLet(tokens, i, ctx);
        continue;
      }
      if (name === 'futurelet') {
        i = handleFuturelet(tokens, i, ctx);
        continue;
      }
      if (isNewCommandName(name)) {
        i = handleNewCommand(tokens, i, ctx, name);
        continue;
      }
      const builtin = ctx.ns.get(name);
      if (builtin && builtin.builtin) {
        if (builtin.helper !== undefined) {
          i = expandBraketHelper(tok, builtin, ctx, tokens, i);
          continue;
        }
        if (builtin.numArgs > 0) {
          i = expandBuiltinWithArgs(tok, builtin, ctx, tokens, i);
          continue;
        }
        for (const b of builtin.tokens) {
          // 内建宏体位置相对字面量，按调用 token 重定位；钳制在源长度内，避免越界。
          emit(b, ctx, tok.pos + b.pos);
        }
        i += 1;
        continue;
      }
      if (builtin && !builtin.builtin) {
        if (builtin.numArgs === 0) {
          expandZeroArg(builtin, tok.pos, ctx, tok.pos);
          i += 1;
          continue;
        }
        i = expandWithArgs(tok, builtin, tok.pos, ctx, tokens, i);
        continue;
      }
      emit(tok, ctx);
      i += 1;
      continue;
    }

    emit(tok, ctx);
    i += 1;
  }

  if (ctx.groups.includes('begingroup')) {
    throw new ExpandError('unclosed-group', ctx.end, 'unclosed \\begingroup');
  }
}

/** 可展开原语名（M3 顶层 \noexpand 判据）：KaTeX 中 \expandafter/\noexpand 为宏，可展开。 */
const EXPANDABLE_PRIMITIVES: ReadonlySet<string> = new Set(['expandafter', 'noexpand']);

/**
 * 我们支持、但 KaTeX `functions` 标记 `primitive: true`（或 TeX 结构原语）的命令：
 * `\noexpand` 不消费，原样交回后续处理。`\mathchoice` 在 KaTeX 为 primitive 函数，
 * 因此 `\noexpand\mathchoice…` 应放行并由展开层取支（D3）。
 */
const NON_EXPANDABLE_COMMANDS: ReadonlySet<string> = new Set([
  'def', 'gdef', 'edef', 'xdef', 'global', 'long', 'let', 'futurelet', 'relax',
  'newcommand', 'renewcommand', 'providecommand', 'arraystretch',
  'begingroup', 'endgroup', 'mathchoice', 'left', 'right', 'middle', 'mathop',
  'limits', 'nolimits',
  'displaystyle', 'textstyle', 'scriptstyle', 'scriptscriptstyle',
  'mathbin', 'mathrel', 'mathord', 'mathopen', 'mathclose', 'mathpunct', 'mathinner',
]);

/**
 * 我们支持、且 KaTeX 视作宏或非 primitive 函数（`isExpandable` 为真）的解析层命令：
 * 分式族/根式/上下标组/函数名/颜色族，以及 `\begin`/`\end`（KaTeX environment 函数，非 primitive）。
 */
const EXPANDABLE_FUNCTION_COMMANDS: ReadonlySet<string> = new Set([
  'frac', 'dfrac', 'tfrac', 'binom', 'dbinom', 'tbinom', 'cfrac', 'genfrac', ...FRACTION_INFIX_COMMANDS,
  'sqrt', 'substack', 'operatorname', 'operatornamewithlimits', 'mod',
  'textcolor', 'color', 'colorbox', 'fcolorbox',
  'begin', 'end', '>', 'negmedspace', 'negthickspace', 'hspace',
]);

/**
 * 该 token 是否会被展开层继续展开（KaTeX `MacroExpander.isExpandable` 口径）：
 * 已定义宏（用户/预定义）、KaTeX 宏类原语，或解析层的非 primitive 函数族。
 * 符号、定界符、primitive 函数（`\mathchoice`/`\left`/样式类等）不可展开。
 * 偏差 L6：尺寸定界符（`\bigl`/`\Bigl`/`\biggl`/`\Biggl` 及右配对 `\bigr`/`\Bigr`/`\biggr`/`\Biggr`）
 * 在 KaTeX 为非 primitive 函数（会被 `\noexpand` 消费），但本引擎把 `(`…`)` 解析为配对组，
 * 零宽消费会破坏配对，故按不可展开处理（原样直出）。
 */
function isExpandableToken(tok: GulletToken, ctx: ExpandContext): boolean {
  if (tok.kind !== 'command') {
    return false;
  }
  const name = commandName(tok);
  if (ctx.ns.has(name) || EXPANDABLE_PRIMITIVES.has(name)) {
    return true;
  }
  if (NON_EXPANDABLE_COMMANDS.has(name)) {
    return false;
  }
  return (
    EXPANDABLE_FUNCTION_COMMANDS.has(name)
    || getSpacing(name) !== undefined
    || getFunctionAtom(name) !== undefined
    || getBigOperator(name) !== undefined
    || getAccent(name) !== undefined
    || getTextAccent(name) !== undefined
    || getOverUnder(name) !== undefined
    || getFontEntry(name) !== undefined
    || isPmbCommand(name)
    || (getText(name) !== undefined && !getText(name)?.bareArgument)
    || getDeclaration(name)?.kind === 'size'
  );
}

/** 零参宏的一次展开结果 token 列表；非零参宏/非宏返回 null（原样注入，L2）。 */
function singleTokenExpansion(tok: GulletToken, ctx: ExpandContext): GulletToken[] | null {
  if (tok.kind !== 'command') {
    return null;
  }
  const def = ctx.ns.get(commandName(tok));
  if (def === undefined || def.numArgs > 0) {
    return null;
  }
  guardExpansion(tok.pos, ctx);
  if (def.builtin) {
    // 预定义宏体位置相对字面量，按调用 token 位置重定位（与 run 内联展开同口径）；
    // 钳制在源长度内，避免越界。
    return def.tokens.map((b) => ({ kind: b.kind, raw: b.raw, pos: Math.min(tok.pos + b.pos, ctx.end) }));
  }
  return def.tokens;
}

/**
 * M2 `\expandafter`：读 A、B，对 B 做一次展开（仅零参宏），把 A 与 B 的展开结果
 * 重新注入 token 流。控制字后空白按 handleFuturelet 口径跳过。
 */
function handleExpandafter(tokens: GulletToken[], i: number, ctx: ExpandContext): number {
  let j = i + 1;
  while (isSpaceTok(tokens[j])) {
    j += 1;
  }
  const first = tokens[j];
  if (first === undefined) {
    throw new ExpandError('invalid-macro-definition', ctx.end, 'expected two tokens after \\expandafter');
  }
  let k = j + 1;
  if (isControlWord(first)) {
    while (isSpaceTok(tokens[k])) {
      k += 1;
    }
  }
  const second = tokens[k];
  if (second === undefined) {
    throw new ExpandError('invalid-macro-definition', ctx.end, 'expected two tokens after \\expandafter');
  }
  const expanded = singleTokenExpansion(second, ctx);
  const injected = expanded === null ? [first, second] : [first, ...expanded];
  tokens.splice(i, k - i + 1, ...injected);
  return i;
}

/**
 * M3 顶层 `\noexpand`：零宽。下一 token 可展开则按 KaTeX `treatAsRelax` 一并零宽消费；
 * 否则交回主循环原样处理（控制字后空白一并跳过）。
 */
function handleNoexpand(tokens: GulletToken[], i: number, ctx: ExpandContext): number {
  let j = i + 1;
  while (isSpaceTok(tokens[j])) {
    j += 1;
  }
  const next = tokens[j];
  if (next === undefined) {
    throw new ExpandError('invalid-macro-definition', ctx.end, 'expected a token after \\noexpand');
  }
  return isExpandableToken(next, ctx) ? j + 1 : j;
}

/** 读一个花括号组的内容 token（不含花括号）；非 `{` 或 EOF 报诊断（M4 用）。 */
function readBracedGroupTokens(
  tokens: GulletToken[],
  i: number,
  ctx: ExpandContext,
): { group: GulletToken[]; index: number; openPos: number; closePos: number } {
  const start = tokens[i];
  if (start === undefined) {
    throw new ExpandError('unclosed-group', ctx.end, 'expected four braced groups after \\mathchoice');
  }
  if (start.kind !== 'groupStart') {
    throw new ExpandError('invalid-macro-definition', start.pos, 'expected a braced group after \\mathchoice');
  }
  const group: GulletToken[] = [];
  let depth = 1;
  let j = i + 1;
  while (j < tokens.length) {
    const t = tokens[j];
    if (t.kind === 'groupStart') {
      depth += 1;
    } else if (t.kind === 'groupEnd') {
      depth -= 1;
      if (depth === 0) {
        return { group, index: j + 1, openPos: start.pos, closePos: t.pos };
      }
    }
    group.push(t);
    j += 1;
  }
  throw new ExpandError('unclosed-group', ctx.end, 'unclosed group after \\mathchoice');
}

/**
 * M4 `\mathchoice{D}{T}{S}{SS}`：校验四个花括号组，恒取 D 支内容重入展开主循环；
 * 其余三组纯跳过、不展开、无副作用（L1，单一布局模式无 D/T/S/SS 上下文）。
 * D 支实参本身是一个组（D2）：用零宽哨兵 token 包成独立 `Namespace` 作用域，
 * 组内 `\def` 等赋值不泄漏到后续内容；哨兵 `raw` 为空，不向序列化输出花括号。
 */
function handleMathchoice(tokens: GulletToken[], i: number, ctx: ExpandContext): number {
  let j = i + 1;
  const groups: GulletToken[][] = [];
  let openPos = tokens[i].pos;
  let closePos = tokens[i].pos;
  for (let g = 0; g < 4; g += 1) {
    while (isSpaceTok(tokens[j])) {
      j += 1;
    }
    const r = readBracedGroupTokens(tokens, j, ctx);
    groups.push(r.group);
    if (g === 0) {
      openPos = r.openPos;
      closePos = r.closePos;
    }
    j = r.index;
  }
  guardExpansion(tokens[i].pos, ctx);
  const scopeStart: GulletToken = { kind: 'groupStart', raw: '', pos: openPos };
  const scopeEnd: GulletToken = { kind: 'groupEnd', raw: '', pos: closePos };
  tokens.splice(i, j - i, scopeStart, ...groups[0], scopeEnd);
  return i;
}

/** 空白字符 token（gullet 把空格当作普通 char token 切分）。 */
function isSpaceTok(tok: GulletToken | undefined): boolean {
  return tok !== undefined && tok.kind === 'char' && /\s/.test(tok.raw);
}

/** 控制字（\ + 字母串）；区别于控制符号（\ + 单个非字母）与孤立结尾 \。 */
function isControlWord(tok: GulletToken | undefined): boolean {
  return tok !== undefined && tok.kind === 'command' && tok.raw.length >= 2 && LETTER.test(tok.raw[1]);
}

function isMacroTarget(token: GulletToken | undefined): boolean {
  return isControlWord(token) || (token?.kind === 'command' && getTextAccent(commandName(token)) !== undefined);
}

/** 控制序列名（去反斜杠）。 */
function commandName(tok: GulletToken): string {
  return tok.raw.slice(1);
}

/** \def 家族定义命令。 */
function isDefCommandName(name: string): boolean {
  return name === 'def' || name === 'gdef' || name === 'edef' || name === 'xdef';
}

/**
 * 处理前缀链 + \def 家族定义（架构裁定 3：\gdef/\xdef/\global 全局，其余本地）。
 * 前缀（\global/\long）跳过空白后必须跟另一个前缀或定义命令，否则 invalid-macro-definition
 * @ 该 token（def.ts L78 同口径）。\global/\long 对称：按 OR 合并 global 标志。
 * edef/xdef 定义期展开计入守卫（D5）；\arraystretch 走 D4 严格校验（storeArraystretch）。
 */
function handleMacroDefinition(tokens: GulletToken[], i: number, ctx: ExpandContext): number {
  let global = false;
  for (;;) {
    while (i < tokens.length && isSpaceTok(tokens[i])) {
      i += 1;
    }
    const t = tokens[i];
    if (t === undefined) {
      throw new ExpandError('invalid-macro-definition', ctx.end, 'macro prefix must be followed by a definition');
    }
    const name = t.kind === 'command' ? commandName(t) : '';
    if (name === 'global') {
      global = true;
      i += 1;
      continue;
    }
    if (name === 'long') {
      i += 1;
      continue;
    }
    if (isDefCommandName(name)) {
      if (name === 'gdef' || name === 'xdef') {
        global = true;
      }
      const head = readDefHead(tokens, i + 1, ctx);
      const body = readDefBody(tokens, head.i, head.numArgs, ctx);
      let bodyToks = body.body;
      if (name === 'edef' || name === 'xdef') {
        bodyToks = expandBodyTokens(bodyToks, t.pos, ctx);
      }
      if (head.name === 'arraystretch') {
        storeArraystretch(bodyToks, ctx, global);
      } else {
        ctx.ns.set(head.name, { tokens: bodyToks, numArgs: head.numArgs }, global);
      }
      return body.index;
    }
    throw new ExpandError('invalid-macro-definition', t.pos, 'macro prefix must be followed by a definition');
  }
}

/** 读定义头：控制字名（D2）+ 参数文本（D5 连续 #1..#N）。返回体 { 前的位置。 */
function readDefHead(
  tokens: GulletToken[],
  i: number,
  ctx: ExpandContext,
): { i: number; name: string; numArgs: number } {
  while (i < tokens.length && isSpaceTok(tokens[i])) {
    i += 1;
  }
  const nameTok = tokens[i];
  if (!isMacroTarget(nameTok)) {
    const pos = nameTok !== undefined ? nameTok.pos : ctx.end;
    throw new ExpandError('invalid-macro-definition', pos, 'expected a control-word macro name');
  }
  const name = commandName(nameTok);
  i += 1;
  while (i < tokens.length && isSpaceTok(tokens[i])) {
    i += 1;
  }

  let numArgs = 0;
  while (i < tokens.length && tokens[i].kind !== 'groupStart') {
    const t = tokens[i];
    if (t.kind !== 'arg') {
      throw new ExpandError('invalid-macro-definition', t.pos, 'delimited parameters are not supported');
    }
    numArgs += 1;
    const n = Number(t.raw.slice(1));
    if (n !== numArgs || n > 9) {
      throw new ExpandError('invalid-macro-definition', t.pos, 'parameters must be numbered #1..#9 in order');
    }
    i += 1;
  }
  if (i >= tokens.length) {
    throw new ExpandError('invalid-macro-definition', ctx.end, 'expected { to start the macro body');
  }
  return { i, name, numArgs };
}

/** 读定义体（配对花括号内）：#N 引用保留、## 折叠（D1）、孤立 # 报 incomplete placeholder。 */
function readDefBody(
  tokens: GulletToken[],
  i: number,
  numArgs: number,
  ctx: ExpandContext,
): { index: number; body: GulletToken[] } {
  i += 1; // 跳过 {
  const body: GulletToken[] = [];
  let depth = 1;
  while (i < tokens.length && depth > 0) {
    const t = tokens[i];
    if (t.kind === 'groupStart') {
      depth += 1;
      body.push(t);
      i += 1;
      continue;
    }
    if (t.kind === 'groupEnd') {
      depth -= 1;
      if (depth === 0) {
        i += 1;
        break;
      }
      body.push(t);
      i += 1;
      continue;
    }
    if (t.kind === 'hash') {
      const next = tokens[i + 1];
      if (next !== undefined && next.kind === 'hash') {
        if (numArgs >= 1) {
          body.push({ kind: 'char', raw: '#', pos: next.pos });
        } else {
          body.push(t, next);
        }
        i += 2;
        continue;
      }
      throw new ExpandError('invalid-macro-definition', t.pos, 'incomplete placeholder in macro definition');
    }
    body.push(t);
    i += 1;
  }
  if (depth > 0) {
    throw new ExpandError('invalid-macro-definition', ctx.end, 'expected } to close the macro body');
  }
  return { index: i, body };
}

/** 展开计数上限（守卫 macro-expansion-limit，KaTeX maxExpand 默认 1000）。 */
const MACRO_EXPANSION_LIMIT = 1000;

/** \let/\futurelet 别名目标：RHS 是已定义宏则复制其定义，否则按该 token 自身 0 参别名。 */
function resolveAliasDef(tok: GulletToken, ctx: ExpandContext): MacroDef {
  if (tok.kind === 'command') {
    const rdef = ctx.ns.get(commandName(tok));
    if (rdef) {
      return rdef;
    }
  }
  return { tokens: [tok], numArgs: 0 };
}

/** 读控制字目标名（\let/\futurelet 共用），跳前导空白；非控制字报 invalid-macro-definition @ 该 token。 */
function readTargetName(tokens: GulletToken[], i: number, ctx: ExpandContext): { name: string; index: number } {
  while (i < tokens.length && isSpaceTok(tokens[i])) {
    i += 1;
  }
  const t = tokens[i];
  if (!isMacroTarget(t)) {
    const pos = t !== undefined ? t.pos : ctx.end;
    throw new ExpandError('invalid-macro-definition', pos, 'expected a control-word macro name');
  }
  return { name: commandName(t), index: i + 1 };
}

/** 0 参宏展开：守卫 + 逐 token 输出；body 里的用户宏引用递归展开（架构裁定 4 守卫）。 */
function expandZeroArg(
  def: MacroDef, guardPos: number, ctx: ExpandContext, sourceAnchor: number, fromBuiltin = false,
): void {
  guardExpansion(guardPos, ctx);
  for (const b of def.tokens) {
    emitExpandedToken(b, guardPos, ctx, sourceAnchor, fromBuiltin);
  }
}

/** \let\cs=token：吞可选 = 与一个空白；\cs 别名 RHS（复制定义或按 token 自身）。本地作用域。 */
function handleLet(tokens: GulletToken[], i: number, ctx: ExpandContext): number {
  const target = readTargetName(tokens, i + 1, ctx);
  i = target.index;
  while (i < tokens.length && isSpaceTok(tokens[i])) {
    i += 1;
  }
  if (i < tokens.length && tokens[i].kind === 'char' && tokens[i].raw === '=') {
    i += 1;
    while (i < tokens.length && isSpaceTok(tokens[i])) {
      i += 1;
    }
  }
  const rhs = tokens[i];
  if (rhs === undefined) {
    throw new ExpandError('invalid-macro-definition', ctx.end, 'expected an alias token after \\let');
  }
  ctx.ns.set(target.name, resolveAliasDef(rhs, ctx), false);
  return i + 1;
}

/** \futurelet\cs t1 t2：\cs 别名 t2（第三 token），t1、t2 按序回推（D3）。 */
function handleFuturelet(tokens: GulletToken[], i: number, ctx: ExpandContext): number {
  const target = readTargetName(tokens, i + 1, ctx);
  let j = target.index;
  while (j < tokens.length && isSpaceTok(tokens[j])) {
    j += 1;
  }
  const middle = tokens[j];
  if (middle === undefined) {
    throw new ExpandError('invalid-macro-definition', ctx.end, 'expected two tokens after \\futurelet');
  }
  const middleIdx = j;
  j += 1;
  while (j < tokens.length && isSpaceTok(tokens[j])) {
    j += 1;
  }
  const third = tokens[j];
  if (third === undefined) {
    throw new ExpandError('invalid-macro-definition', ctx.end, 'expected two tokens after \\futurelet');
  }
  ctx.ns.set(target.name, resolveAliasDef(third, ctx), false);
  return middleIdx;
}

/** \newcommand 族检测。 */
function isNewCommandName(name: string): boolean {
  return name === 'newcommand' || name === 'renewcommand' || name === 'providecommand';
}

/** 读 \newcommand 族名字：控制字或花括号包裹 { \cs }（braced 形式）。返回 name、位置与索引。 */
function readNewCommandName(tokens: GulletToken[], i: number, ctx: ExpandContext): { name: string; index: number; namePos: number } {
  while (i < tokens.length && isSpaceTok(tokens[i])) {
    i += 1;
  }
  if (i < tokens.length && tokens[i].kind === 'groupStart') {
    i += 1;
    while (i < tokens.length && isSpaceTok(tokens[i])) {
      i += 1;
    }
    const cs = tokens[i];
    if (!isMacroTarget(cs)) {
      const pos = cs !== undefined ? cs.pos : ctx.end;
      throw new ExpandError('invalid-macro-definition', pos, 'expected a control-word macro name');
    }
    const name = commandName(cs);
    const namePos = cs !== undefined ? cs.pos : ctx.end;
    i += 1;
    while (i < tokens.length && isSpaceTok(tokens[i])) {
      i += 1;
    }
    if (i >= tokens.length || tokens[i].kind !== 'groupEnd') {
      throw new ExpandError('invalid-macro-definition', ctx.end, 'expected } after braced macro name');
    }
    return { name, index: i + 1, namePos };
  }
  const t = tokens[i];
  if (!isMacroTarget(t)) {
    const pos = t !== undefined ? t.pos : ctx.end;
    throw new ExpandError('invalid-macro-definition', pos, 'expected a control-word macro name');
  }
  return { name: commandName(t), index: i + 1, namePos: t !== undefined ? t.pos : ctx.end };
}

/** 读可选 [n]（D8：0..9 单数字，其余 invalid-macro-definition @ 括号内首个 token）。 */
function readOptionalArgCount(tokens: GulletToken[], i: number, ctx: ExpandContext): { numArgs: number; index: number } {
  while (i < tokens.length && isSpaceTok(tokens[i])) {
    i += 1;
  }
  if (i >= tokens.length || !(tokens[i].kind === 'char' && tokens[i].raw === '[')) {
    return { numArgs: 0, index: i };
  }
  i += 1; // 跳过 [
  let numStr = '';
  let numPos = ctx.end;
  while (i < tokens.length && !(tokens[i].kind === 'char' && tokens[i].raw === ']')) {
    if (numStr.length === 0) {
      numPos = tokens[i].pos;
    }
    numStr += tokens[i].raw;
    i += 1;
  }
  if (i >= tokens.length) {
    throw new ExpandError('invalid-macro-definition', numPos, 'expected ] after argument count');
  }
  i += 1; // 跳过 ]
  if (!/^[0-9]$/.test(numStr)) {
    throw new ExpandError('invalid-macro-definition', numPos, 'argument count must be 0..9');
  }
  return { numArgs: Number(numStr), index: i };
}

/** \newcommand/\renewcommand/\providecommand：读名（braced/控制字）+ existsOK/skipIfExists + 可选 [n]（D8）+ 体。 */
function handleNewCommand(tokens: GulletToken[], i: number, ctx: ExpandContext, kind: string): number {
  const head = readNewCommandName(tokens, i + 1, ctx);
  const exists = ctx.ns.has(head.name);
  if (kind === 'newcommand' && exists) {
    throw new ExpandError('invalid-macro-definition', head.namePos, '\\newcommand redefinition is not allowed');
  }
  if (kind === 'renewcommand' && !exists) {
    throw new ExpandError('invalid-macro-definition', head.namePos, '\\renewcommand requires an existing macro');
  }
  const argSpec = readOptionalArgCount(tokens, head.index, ctx);
  let j = argSpec.index;
  while (j < tokens.length && isSpaceTok(tokens[j])) {
    j += 1;
  }
  if (j >= tokens.length || tokens[j].kind !== 'groupStart') {
    throw new ExpandError('invalid-macro-definition', ctx.end, 'expected { to start the macro body');
  }
  const body = readDefBody(tokens, j, argSpec.numArgs, ctx);
  if (!(kind === 'providecommand' && exists)) {
    ctx.ns.set(head.name, { tokens: body.body, numArgs: argSpec.numArgs }, false);
  }
  return body.index;
}

/** 展开守卫：计数 + 触发 macro-expansion-limit（架构裁定 4，上限 1000）。 */
function guardExpansion(guardPos: number, ctx: ExpandContext): void {
  ctx.expansions += 1;
  if (ctx.expansions > MACRO_EXPANSION_LIMIT) {
    throw new ExpandError('macro-expansion-limit', guardPos, 'macro expansion limit exceeded');
  }
}

function builtinOutputToken(t: GulletToken, position: number, ctx: ExpandContext): GulletToken {
  const relocated = { ...t, pos: Math.min(position, ctx.end) };
  ctx.builtinOutput.add(relocated);
  return relocated;
}

function isStyleOrTextResetCommand(token: GulletToken): boolean {
  if (token.kind !== 'command') return false;
  const name = commandName(token);
  return getDeclaration(name) !== undefined || name === 'textmd' || name === 'textup';
}

/** Emit a body or argument token, preserving its source anchor separately from the budget diagnostic. */
function emitExpandedToken(
  t: GulletToken, guardPos: number, ctx: ExpandContext, sourceAnchor = t.pos, fromBuiltin = false,
): void {
  const builtinOutput = fromBuiltin || ctx.builtinOutput.has(t);
  if (t.kind === 'command') {
    const nested = ctx.ns.get(commandName(t));
    if (nested && nested.numArgs === 0 && !nested.helper) {
      if (nested.builtin) {
        guardExpansion(guardPos, ctx);
        for (const b of nested.tokens) {
          const relocated = builtinOutputToken(b, sourceAnchor + b.pos, ctx);
          emitExpandedToken(relocated, guardPos, ctx);
        }
      } else {
        expandZeroArg(nested, guardPos, ctx, sourceAnchor, builtinOutput);
      }
      return;
    }
  }
  // The new style and font commands report an illegal expansion at the macro call.
  // Argument tokens reach here with their own position as the source anchor.
  emit(t, ctx, isStyleOrTextResetCommand(t) ? sourceAnchor : t.pos, builtinOutput);
}

/** 读一个实参：单 token 或配对花括号组（解包）；跳前导空白；缺参返回空。 */
function readArg(tokens: GulletToken[], i: number): { arg: GulletToken[]; index: number } {
  while (i < tokens.length && isSpaceTok(tokens[i])) {
    i += 1;
  }
  if (i >= tokens.length) {
    return { arg: [], index: i };
  }
  const t = tokens[i];
  if (t.kind === 'groupStart') {
    const inner: GulletToken[] = [];
    let depth = 1;
    i += 1;
    while (i < tokens.length && depth > 0) {
      const u = tokens[i];
      if (u.kind === 'groupStart') {
        depth += 1;
        inner.push(u);
      } else if (u.kind === 'groupEnd') {
        depth -= 1;
        if (depth > 0) {
          inner.push(u);
        }
      } else {
        inner.push(u);
      }
      i += 1;
    }
    return { arg: inner, index: i };
  }
  return { arg: [t], index: i + 1 };
}

/** 带参宏展开：#N 替换实参（实参 token 位置=调用处）、缺参空参续走；返回消费后索引。 */
function expandWithArgs(
  refTok: GulletToken,
  def: MacroDef,
  guardPos: number,
  ctx: ExpandContext,
  tokens: GulletToken[],
  i: number,
): number {
  guardExpansion(guardPos, ctx);
  const args: GulletToken[][] = [];
  let j = i + 1;
  for (let a = 0; a < def.numArgs; a++) {
    const r = readArg(tokens, j);
    args.push(r.arg);
    j = r.index;
  }
  for (const b of def.tokens) {
    if (b.kind === 'arg') {
      const n = Number(b.raw.slice(1));
      const argToks = n >= 1 && n <= args.length ? args[n - 1] : [];
      for (const at of argToks) {
        emitExpandedToken(at, guardPos, ctx);
      }
      continue;
    }
    emitExpandedToken(b, guardPos, ctx, refTok.pos);
  }
  return j;
}

/**
 * 带参预定义宏展开（5-I12）：读实参后把 body 的 #N 替换为实参 token。
 * body token 的位置相对定义字面量，按调用处起点重定位（与 0 参预定义宏同口径）；
 * 实参 token 保留调用处位置。body 里的命令原样直通，由结构 parser 处理。
 */
function expandBuiltinWithArgs(
  refTok: GulletToken,
  def: MacroDef,
  ctx: ExpandContext,
  tokens: GulletToken[],
  i: number,
): number {
  guardExpansion(refTok.pos, ctx);
  const args: GulletToken[][] = [];
  let j = i + 1;
  for (let a = 0; a < def.numArgs; a += 1) {
    const r = readArg(tokens, j);
    args.push(r.arg);
    j = r.index;
  }
  for (const b of def.tokens) {
    if (b.kind === 'arg') {
      const n = Number(b.raw.slice(1));
      const argToks = n >= 1 && n <= args.length ? args[n - 1] : [];
      for (const at of argToks) {
        emitExpandedToken(at, refTok.pos, ctx);
      }
      continue;
    }
    emit(b, ctx, refTok.pos + b.pos);
  }
  return j;
}

/* ---------------------------------------------------------------------------
 * T5-B2：`\Braket` / `\Set` / `\set` 专用展开助手（KaTeX v0.19.1 `macros.ts:925-976`）
 * 三者在 KaTeX 是 JS 函数宏：读实参后按分隔竖线改写 token 流，字符串宏表表达不了。
 * 展开结果直接拼回主 token 流，由主循环继续处理（`\left`/`\middle` 由 B1 解析）。
 * ------------------------------------------------------------------------- */

/**
 * 定界符命令（守卫 (b)，派单 §7 纠偏 2）：跳过全部空白后紧随的 1 个 token 是定界符实参，
 * 不得当作分隔竖线替换（`\Braket{\left|x\right|}` 的两根内层竖线必须保留）。
 * 空白须逐个跳过、全部保留：与 parse 层 `skipWhitespace` 同口径，`\left  |` 的第二个空格
 * 若被当成定界符，真正的 `|` 就会被误改写（预审 40cb4e60 第 1 条）。
 */
const DELIMITER_ARG_COMMANDS: ReadonlySet<string> = new Set([
  'left', 'right', 'middle',
  'big', 'Big', 'bigg', 'Bigg',
  'bigl', 'Bigl', 'biggl', 'Biggl',
  'bigr', 'Bigr', 'biggr', 'Biggr',
  'bigm', 'Bigm', 'biggm', 'Biggm',
]);

/** 把字面量切成 token 并统一重定位到 pos（合成 token 的源坐标）。 */
function tokensAt(literal: string, pos: number): GulletToken[] {
  return tokenizeLatex(literal).map((t) => ({ kind: t.kind, raw: t.raw, pos }));
}

/** 该 token 是否是字面 `|`。 */
function isBarTok(tok: GulletToken | undefined): boolean {
  return tok !== undefined && tok.kind === 'char' && tok.raw === '|';
}

/** 该 token 是否是命令 `\|`（控制符号）。 */
function isVertCommandTok(tok: GulletToken | undefined): boolean {
  return tok !== undefined && tok.kind === 'command' && tok.raw === '\\|';
}

/**
 * helper 名 → 助手种类：按**活动宏定义**解析，`\let\BB=\Braket` 这类别名一并生效
 * （`\let` 复制定义时带 helper）；重定义遮蔽内置 helper 时按用户定义处理。
 * `\bra@ket`/`\bra@set` 不登记，故不在表内。
 */
function activeHelperKindOf(name: string, ctx: ExpandContext): BraketHelperKind | undefined {
  const def = ctx.ns.get(name);
  return def !== undefined && def.helper !== undefined ? def.helper : undefined;
}

/** 生成一次 helper 的完整展开（外层定界符 + 改写实参 + 收尾定界符）并追加到 out。 */
function emitHelper(
  kind: BraketHelperKind,
  arg: GulletToken[],
  base: number,
  out: GulletToken[],
  ctx: ExpandContext,
): void {
  // 控制字后若紧跟字母会被读成更长的控制字（`\langlea`），故左定界符尾部留一个空格。
  if (kind === 'braket') {
    out.push(...tokensAt('\\left\\langle ', base));
  } else if (kind === 'set') {
    out.push(...tokensAt('\\left\\{\\:', base));
  } else {
    out.push(...tokensAt('\\{\\,', base));
  }
  scanBraketArg(arg, kind, out, ctx);
  if (kind === 'braket') {
    out.push(...tokensAt('\\right\\rangle', base));
  } else if (kind === 'set') {
    out.push(...tokensAt('\\:\\right\\}', base));
  } else {
    out.push(...tokensAt('\\,\\}', base));
  }
}

/**
 * 按 helper 规则扫描实参，把改写结果追加到 out。
 * 规则逐条对应派单 §1 表与 §7.1 实测：
 * - braket：所有 `|`、`\|`、`||`、`\|\|` 都合并成一个 `\,\middle\vert\,`；
 * - set（`\Set`）：仅首个命中；`||` 合并为 `\;\middle\Vert\;`，单个 `\|` 也变 `\Vert` 但只吃一个，
 *   单个 `|` 变 `\;\middle\vert\;`；
 * - smallset（`\set`）：仅首个字面 `|` 变 `\mid`；`||` 不合并；`\|` 不处理。
 * 嵌套 helper（含 `\let` 别名）就地展开并计入展开计数（预审 40cb4e60 第 2、3 条）。
 */
function scanBraketArg(
  source: GulletToken[],
  helper: BraketHelperKind,
  out: GulletToken[],
  ctx: ExpandContext,
): void {
  let replaced = false;
  for (let k = 0; k < source.length; k += 1) {
    const tok = source[k];
    if (tok.kind === 'command') {
      const name = commandName(tok);
      const nestedKind = activeHelperKindOf(name, ctx);
      if (nestedKind !== undefined) {
        // 守卫 (a)：嵌套 helper 就地展开成自己的定界符结构，外层不再扫描其内部
        // （外层 one=true 若先吃掉内层首个竖线就会算错）。不加花括号，避免多出组节点。
        // 与顶层展开共用同一计数器：1001 次 helper 展开即 macro-expansion-limit。
        guardExpansion(tok.pos, ctx);
        const nested = readArg(source, k + 1);
        emitHelper(nestedKind, nested.arg, tok.pos, out, ctx);
        k = nested.index - 1;
        continue;
      }
      if (DELIMITER_ARG_COMMANDS.has(name)) {
        // 守卫 (b)：命令本体 + 全部空白 + 紧随的 1 个定界符 token 原样保留。
        out.push(tok);
        let m = k + 1;
        while (m < source.length && isSpaceTok(source[m])) {
          out.push(source[m]);
          m += 1;
        }
        if (m < source.length) {
          out.push(source[m]);
          k = m;
        }
        continue;
      }
    }

    const isBar = isBarTok(tok);
    const isVertBar = isVertCommandTok(tok);
    if (!isBar && !isVertBar) {
      out.push(tok);
      continue;
    }

    const adjacent = source[k + 1];
    const paired = isBar ? isBarTok(adjacent) : isVertCommandTok(adjacent);

    if (helper === 'braket') {
      // professor 裁定 B2-03：只合并相邻**字面** `|`；两个 `\|` 命令各自出一个 middle。
      // KaTeX v0.19.1 实测（`<mo>` 计数）：| 1、|| 1、||| 2、\| 1、\|| 2、|\| 2、\|\| 2。
      out.push(...tokensAt('\\,\\middle\\vert\\,', tok.pos));
      if (isBar && isBarTok(adjacent)) {
        k += 1;
      }
      continue;
    }
    if (replaced) {
      out.push(tok);
      continue;
    }
    if (helper === 'smallset') {
      if (!isBar) {
        out.push(tok);
        continue;
      }
      replaced = true;
      out.push(...tokensAt('\\mid ', tok.pos));
      continue;
    }
    // `\Set`：仅首个命中。
    replaced = true;
    if (isBar && paired) {
      out.push(...tokensAt('\\;\\middle\\Vert\\;', tok.pos));
      k += 1;
    } else if (isBar) {
      out.push(...tokensAt('\\;\\middle\\vert\\;', tok.pos));
    } else {
      // 单个 `\|` 变 `\Vert` 但只消费一个：后续 `\|` 按普通 ∥ 保留（§7.1 实测）。
      out.push(...tokensAt('\\;\\middle\\Vert\\;', tok.pos));
    }
  }
}

/**
 * 展开 `\Braket{…}` / `\Set{…}` / `\set{…}`：拼出 `左定界符 + 改写实参 + 右定界符`
 * 的新 token 段替换调用，返回同一索引让主循环继续（不前进，避免跳过新 token）。
 * 外层定界符沿用 KaTeX 表里的间距：braket `\left\langle…\right\rangle`、
 * `\Set` `\left\{\:…\:\right\}`、`\set` `\{\,…\,\}`（普通花括号，不伸缩）。
 */
function expandBraketHelper(
  refTok: GulletToken,
  def: MacroDef,
  ctx: ExpandContext,
  tokens: GulletToken[],
  i: number,
): number {
  guardExpansion(refTok.pos, ctx);
  const helper = def.helper as BraketHelperKind;
  const read = readArg(tokens, i + 1);
  const out: GulletToken[] = [];
  emitHelper(helper, read.arg, refTok.pos, out, ctx);
  tokens.splice(i, read.index - i, ...out);
  return i;
}

/** 定义期展开（\edef/\xdef）：0 参宏引用就地展开为 token 列表，#N/字面 token 保留。计入守卫（D5）。 */
function expandBodyTokens(
  tokens: GulletToken[], guardPos: number, ctx: ExpandContext, fromBuiltin = false,
): GulletToken[] {
  const out: GulletToken[] = [];
  for (let i = 0; i < tokens.length; i += 1) {
    const t = tokens[i];
    if (t.kind === 'command' && commandName(t) === 'noexpand') {
      // M3①：抑制下一 token 的定义期展开，保留内建展开的边界标记以供调用期使用。
      let j = i + 1;
      while (isSpaceTok(tokens[j])) {
        j += 1;
      }
      const next = tokens[j];
      if (next === undefined) {
        throw new ExpandError('invalid-macro-definition', guardPos, 'expected a token after \\noexpand');
      }
      out.push(fromBuiltin ? builtinOutputToken(next, next.pos, ctx) : next);
      i = j;
      continue;
    }
    if (t.kind === 'command') {
      const d = ctx.ns.get(commandName(t));
      if (d && d.numArgs === 0 && !d.helper) {
        guardExpansion(guardPos, ctx);
        const body = d.builtin
          ? d.tokens.map((b) => builtinOutputToken(b, t.pos + b.pos, ctx))
          : d.tokens;
        const builtinOutput = !d.builtin && (fromBuiltin || ctx.builtinOutput.has(t));
        for (const e of expandBodyTokens(body, guardPos, ctx, builtinOutput)) {
          out.push(e);
        }
        continue;
      }
    }
    out.push(fromBuiltin ? builtinOutputToken(t, t.pos, ctx) : t);
  }
  return out;
}

/** D4：\def\arraystretch{V} —— 严格十进制 [0-9]+(\.[0-9]+)?（trim 后），拒 0/负/尾随文本；诊断 @ 值 token。 */
function storeArraystretch(bodyToks: GulletToken[], ctx: ExpandContext, global: boolean): void {
  const first = bodyToks[0];
  const pos = first !== undefined ? first.pos : ctx.end;
  const raw = bodyToks.map((tk) => tk.raw).join('').trim();
  const value = parseFloat(raw);
  if (!/^[0-9]+(\.[0-9]+)?$/.test(raw) || !(value > 0)) {
    throw new ExpandError('invalid-macro-definition', pos, '\\arraystretch must be a positive decimal');
  }
  ctx.ns.set('arraystretch', { tokens: bodyToks, numArgs: 0, engineParam: true }, global);
}

/**
 * 遇 matrix/multiline 环境的 \begin，把当前 \arraystretch 值写到 stretchMap，key 为 \begin 源位置。
 * smallmatrix / cases 族 / substack 不入 stretchMap（行距固定）。
 */
function recordMatrixStretch(tokens: GulletToken[], i: number, ctx: ExpandContext): void {
  const def = ctx.ns.get('arraystretch');
  if (def === undefined || !def.engineParam) {
    return;
  }
  let j = i + 1;
  while (j < tokens.length && isSpaceTok(tokens[j])) {
    j += 1;
  }
  if (j >= tokens.length || tokens[j].kind !== 'groupStart') {
    return;
  }
  j += 1;
  let envName = '';
  while (j < tokens.length && tokens[j].kind !== 'groupEnd') {
    if (tokens[j].kind === 'char') {
      envName += tokens[j].raw;
    }
    j += 1;
  }
  const name = envName;
  const stretchable = isMatrixEnv(name)
    ? !isCasesFamily(name) && name !== 'smallmatrix'
    : isMultilineEnv(name);
  if (!stretchable) {
    return;
  }
  const raw = def.tokens.map((tk) => tk.raw).join('').trim();
  const value = parseFloat(raw);
  if (value > 0) {
    ctx.stretchMap.set(tokens[i].pos, value);
  }
}
