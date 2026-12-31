import { describe, expect, it } from 'vitest';
import { parseLatex, serializeFormulaDoc } from '../src/index';
import { mathClassOfNode } from '../src/layout/spacing';
import {
  arrowSymbols,
  binarySymbols,
  getSymbol,
  greekLowercaseSymbols,
  greekUppercaseSymbols,
  miscSymbols,
  relationSymbols,
  SYMBOLS,
} from '../src/kernel/symbols';
import type { FormulaDoc, FormulaNode, FormulaSymbolNode } from '../src/index';

/**
 * S5-A 符号补全（pro0813 逐字契约，阶段五预研）：
 * 纯数据补 symbols.ts 六族命令；mathClass 须与 KaTeX v0.19.1 支持表逐项一致
 * （错类→间距错）；serialize 往返保持命令拼写；未支持命令仍是 unsupported-command。
 * 验证口径：每命令 import 渲染对字形+数学类正确（mathClassOfNode 单测）。
 */

/** 新增命令 → 期望 glyph → 期望 mathClass（KaTeX 支持表来源见 symbols.ts 注释）。 */
const NEW_SYMBOLS: readonly [command: string, glyph: string, mathClass: string][] = [
  // 希腊变体（Greek Letters，ord；ε/ϵ、φ/ϕ 易混，期望值用码点转义锁定，与 symbols.ts 表值一致）
  ['varepsilon', '\u03B5', 'ord'],
  ['vartheta', 'ϑ', 'ord'],
  ['varphi', '\u03C6', 'ord'],
  ['varsigma', 'ς', 'ord'],
  // 集合（Binary Operators，bin；Relations，rel）
  ['cap', '∩', 'bin'],
  ['cup', '∪', 'bin'],
  ['in', '∈', 'rel'],
  ['ni', '∋', 'rel'],
  ['subset', '⊂', 'rel'],
  ['subseteq', '⊆', 'rel'],
  // 逻辑（Binary Operators，bin；Logic and Set Theory / Other Letters，ord）
  ['forall', '∀', 'ord'],
  ['exists', '∃', 'ord'],
  ['neg', '¬', 'ord'],
  ['wedge', '∧', 'bin'],
  ['vee', '∨', 'bin'],
  // 关系补全（Relations，rel）
  ['sim', '∼', 'rel'],
  ['cong', '≅', 'rel'],
  ['propto', '∝', 'rel'],
  ['perp', '⊥', 'rel'],
  ['parallel', '∥', 'rel'],
  ['prec', '≺', 'rel'],
  ['succ', '≻', 'rel'],
  // 箭头补全（Arrows，rel；\uparrow/\downarrow 双列 Delimiters，按约定取 rel）
  ['mapsto', '↦', 'rel'],
  ['uparrow', '↑', 'rel'],
  ['downarrow', '↓', 'rel'],
  ['longrightarrow', '⟶', 'rel'],
  ['longleftarrow', '⟵', 'rel'],
  ['longleftrightarrow', '⟷', 'rel'],
  ['Longleftarrow', '⟸', 'rel'],
  ['Longrightarrow', '⟹', 'rel'],
  ['Longleftrightarrow', '⟺', 'rel'],
  ['hookrightarrow', '↪', 'rel'],
  ['hookleftarrow', '↩', 'rel'],
  // 空集与 misc（Logic and Set Theory / Other Letters，ord）
  ['varnothing', '∅', 'ord'],
  ['emptyset', '∅', 'ord'],
  ['nabla', '∇', 'ord'],
  ['hbar', 'ℏ', 'ord'],
  ['ell', 'ℓ', 'ord'],
  ['aleph', 'ℵ', 'ord'],
  ['Re', 'ℜ', 'ord'],
  ['Im', 'ℑ', 'ord'],
];

function mustParse(source: string): FormulaDoc {
  const result = parseLatex(source);
  if (!result.ok) {
    throw new Error('expected parse to succeed: ' + JSON.stringify(result.diagnostics));
  }
  return result.doc;
}

function symbolNodeOf(doc: FormulaDoc): FormulaSymbolNode {
  const node = doc.root.children[0];
  if (node?.type !== 'symbol') {
    throw new Error('expected a symbol node at root, got ' + JSON.stringify(node?.type));
  }
  return node;
}

describe('phase 5 prep: S5-A symbol table extension', () => {
  it('keeps the extended per-group inventory exact', () => {
    expect(greekLowercaseSymbols.map((entry) => entry.command)).toEqual([
      'alpha', 'beta', 'gamma', 'delta', 'epsilon', 'zeta', 'eta', 'theta',
      'iota', 'kappa', 'lambda', 'mu', 'nu', 'xi', 'pi', 'rho', 'sigma', 'tau',
      'upsilon', 'phi', 'chi', 'psi', 'omega',
      'varepsilon', 'vartheta', 'varphi', 'varsigma',
      'omicron', 'varpi', 'varrho',
    ]);
    expect(greekUppercaseSymbols.map((entry) => entry.command)).toEqual([
      'Gamma', 'Delta', 'Theta', 'Lambda', 'Xi', 'Pi', 'Sigma', 'Upsilon',
      'Phi', 'Psi', 'Omega',
    ]);
    expect(binarySymbols.map((entry) => entry.command)).toEqual([
      'bmod',
      'times', 'div', 'cdot', 'pm', 'mp', 'cap', 'cup', 'wedge', 'vee',
      'minuso',
      'ast', 'bullet', 'circ', 'bigcirc', 'centerdot', 'dotplus', 'odot', 'ominus',
      'oplus', 'oslash', 'otimes', 'circledast', 'circledcirc', 'circleddash', 'boxdot', 'boxminus',
      'boxplus', 'boxtimes', 'divideontimes', 'ltimes', 'rtimes', 'leftthreetimes', 'rightthreetimes', 'amalg',
      'Cap', 'doublecap', 'Cup', 'doublecup', 'sqcap', 'sqcup', 'uplus', 'setminus',
      'smallsetminus', 'barwedge', 'doublebarwedge', 'veebar', 'curlywedge', 'curlyvee', 'lhd', 'rhd',
      'unlhd', 'unrhd', 'lessdot', 'gtrdot', 'intercal', 'wr', 'And',
      'land', 'lor', 'bigtriangledown', 'bigtriangleup', 'dagger', 'ddagger', 'diamond',
      'star', 'triangleleft', 'triangleright',
    ]);
    expect(relationSymbols.map((entry) => entry.command)).toEqual([
      'lt', 'gt',
      'leq', 'geq', 'neq', 'approx', 'equiv', 'll', 'gg',
      'in', 'ni', 'subset', 'subseteq', 'sim', 'cong', 'propto', 'perp',
      'parallel',
      // 5-I16（T5-B2）`\set` 首个分隔竖线展开目标 1 条
      'mid',
      'prec', 'succ',
      // 5-I14（P14）冒号关系族 13 条
      'ratio', 'vcentcolon', 'approxcolon', 'approxcoloncolon', 'simcolon', 'simcoloncolon',
      'dblcolon', 'coloneqq', 'coloneq', 'eqqcolon', 'eqcolon',
      'colonapprox', 'colonsim', 'Coloneqq', 'Coloneq', 'Eqqcolon',
      'Eqcolon', 'Colonapprox', 'Colonsim',
      // 5-I14（P14）否定/变体关系 15 条 + \not/\notin
      'notni', 'gvertneqq', 'lvertneqq', 'ngeqq', 'ngeqslant', 'nleqq',
      'nleqslant', 'nshortmid', 'nshortparallel', 'nsubseteqq', 'nsupseteqq',
      'varsubsetneq', 'varsubsetneqq', 'varsupsetneq', 'varsupsetneqq',
      'not', 'notin',
      'nless', 'ngtr', 'nleq', 'ngeq', 'lneq',
      'gneq', 'lneqq', 'gneqq', 'lnsim', 'gnsim',
      'lnapprox', 'gnapprox', 'nprec', 'nsucc', 'npreceq',
      'nsucceq', 'precneqq', 'succneqq', 'precnsim', 'succnsim',
      'precnapprox', 'succnapprox', 'nsubseteq', 'nsupseteq', 'subsetneq',
      'supsetneq', 'subsetneqq', 'supsetneqq', 'nsim', 'ncong',
      'nmid', 'nparallel', 'ntriangleleft', 'ntriangleright', 'ntrianglelefteq',
      'ntrianglerighteq', 'nvdash', 'nvDash', 'nVdash', 'nVDash',
      'le', 'ge', 'leqq', 'geqq', 'leqslant', 'geqslant', 'eqslantless',
      'eqslantgtr', 'lessapprox', 'gtrapprox', 'lesssim', 'gtrsim', 'lessgtr', 'gtrless',
      'lesseqgtr', 'gtreqless', 'lesseqqgtr', 'gtreqqless', 'lll', 'llless', 'ggg',
      'gggtr', 'preceq', 'succeq', 'preccurlyeq', 'succcurlyeq', 'curlyeqprec', 'curlyeqsucc',
      'precsim', 'succsim', 'precapprox', 'succapprox', 'approxeq', 'asymp', 'backsim',
      'backsimeq', 'Bumpeq', 'bumpeq', 'circeq', 'doteq', 'Doteq', 'doteqdot',
      'eqcirc',
      'eqsim', 'fallingdotseq', 'risingdotseq', 'simeq', 'thickapprox', 'thicksim', 'triangleq',
      'backepsilon', 'owns', 'sqsubset', 'sqsubseteq', 'sqsupset', 'sqsupseteq', 'Subset',
      'Supset', 'subseteqq', 'supseteq', 'supseteqq', 'frown', 'smallfrown', 'smile',
      'smallsmile', 'bowtie', 'Join', 'between', 'pitchfork', 'varpropto', 'vartriangle',
      'vartriangleleft', 'vartriangleright', 'trianglelefteq', 'trianglerighteq', 'dashv', 'vdash', 'vDash',
      'Vdash', 'Vvdash', 'models', 'shortmid', 'shortparallel', 'origof', 'imageof',
      'multimap',
      'because', 'therefore', 'supset', 'blacktriangleleft', 'blacktriangleright',
    ]);
    expect(arrowSymbols.map((entry) => entry.command)).toEqual([
      'to', 'rightarrow', 'leftarrow', 'Rightarrow', 'Leftarrow', 'leftrightarrow', 'Leftrightarrow',
      'mapsto', 'mapsfrom', 'uparrow', 'downarrow', 'longrightarrow', 'longleftarrow',
      'longleftrightarrow', 'Longleftarrow', 'Longrightarrow', 'Longleftrightarrow',
      'twoheadleftarrow', 'twoheadrightarrow', 'leftarrowtail', 'rightarrowtail',
      'hookrightarrow', 'hookleftarrow',
      'curvearrowleft', 'curvearrowright', 'circlearrowleft', 'circlearrowright',
      'leftharpoondown', 'leftharpoonup', 'rightharpoondown', 'rightharpoonup',
      'upharpoonleft', 'upharpoonright', 'downharpoonleft', 'downharpoonright',
      'leftrightharpoons', 'rightleftharpoons', 'nearrow', 'nwarrow',
      'searrow', 'swarrow',
      'nleftarrow', 'nrightarrow', 'nLeftarrow', 'nRightarrow',
      'nleftrightarrow', 'nLeftrightarrow', 'leftleftarrows', 'rightrightarrows',
      'upuparrows', 'downdownarrows', 'leftrightarrows', 'rightleftarrows',
      'dashleftarrow', 'dashrightarrow', 'Lleftarrow', 'Rrightarrow',
      'looparrowleft', 'looparrowright', 'Lsh', 'Rsh',
      'leftrightsquigarrow', 'rightsquigarrow', 'leadsto', 'restriction',
      'longmapsto',
      'gets',
    ]);
    expect(miscSymbols.map((entry) => entry.command)).toEqual([
      '#', '$', '%', '&', '_', 'cdotp', 'ldotp', 'colon', 'dots', 'dotsc', 'dotso', 'vdots', 'lq', 'copyright',
      'infty', 'partial', 'cdots', 'ldots',
      'varnothing', 'emptyset', 'forall', 'exists', 'neg', 'nabla', 'hbar',
      'ell', 'aleph', 'Re', 'Im',
      'imath', 'jmath', 'textregistered', 'TeX', 'LaTeX', 'KaTeX',
      'complement', 'lnot', 'nexists', 'varkappa', 'digamma', 'beth', 'daleth',
      'gimel', 'eth', 'Finv', 'Game', 'hslash', 'wp', 'angle',
      'measuredangle', 'sphericalangle', 'Box', 'square', 'blacksquare', 'Diamond', 'lozenge',
      'blacklozenge', 'triangle', 'triangledown', 'blacktriangle', 'blacktriangledown', 'bigstar',
      'backprime', 'bot', 'checkmark', 'circledR', 'circledS', 'clubsuit', 'dag', 'ddag',
      'ddots', 'degree', 'diagdown', 'diagup', 'diamondsuit', 'flat', 'heartsuit', 'maltese',
      'mathellipsis', 'mathsterling', 'mho', 'natural', 'P', 'pounds', 'prime', 'S',
      'sharp', 'spadesuit', 'surd', 'top', 'yen',
    ]);

    // 30 + 11 + 67 + 180 + 67 + 77 = 432（阶段三 57 + S5-A 41 + 5-I14 P14 38 + 5-I16 T5-B2 1 + T7-B1 4 + T7-B2 4 + T7-B3 14 + T7-B4 25 + T7-B5 40 + T7-B6 47 + T7-B7 43 + T7-B8 43 + T7-B9 46 + T7-B10 29）。
    // T7-B14 adds two relations and seven miscellaneous symbols.
    // T7-B16 adds one binary, six relation and six miscellaneous symbols.
    expect(SYMBOLS).toHaveLength(30 + 11 + 68 + 188 + 67 + 91);
  });

  it('registers every new command with its glyph and math class in the table', () => {
    for (const [command, glyph, mathClass] of NEW_SYMBOLS) {
      const entry = getSymbol(command);
      expect(entry, command).toBeDefined();
      expect(entry!.glyph, command).toBe(glyph);
      expect(entry!.mathClass, command).toBe(mathClass);
      expect(entry!.glyph).toHaveLength(1);
    }
    // 别名共享字形但保留各自拼写（∅ 与 \varnothing/\emptyset 同形不同命令）。
    expect(getSymbol('emptyset')!.glyph).toBe(getSymbol('varnothing')!.glyph);
    expect(getSymbol('emptyset')!.command).not.toBe(getSymbol('varnothing')!.command);
    // 表内命令两两唯一。
    const commands = SYMBOLS.map((entry) => entry.command);
    expect(new Set(commands).size).toBe(commands.length);
  });

  it('parses each new command to a symbol node carrying glyph and command spelling', () => {
    for (const [command, glyph] of NEW_SYMBOLS) {
      const node = symbolNodeOf(mustParse('\\' + command));
      expect(node.value, command).toBe(glyph);
      expect(node.command, command).toBe(command);
    }
  });

  it('resolves each new symbol to its KaTeX math class through mathClassOfNode', () => {
    for (const [command, , mathClass] of NEW_SYMBOLS) {
      const node: FormulaNode = symbolNodeOf(mustParse('\\' + command));
      expect(mathClassOfNode(node), command).toBe(mathClass);
    }
  });

  it('roundtrips every new command keeping its own spelling', () => {
    for (const [command] of NEW_SYMBOLS) {
      const source = '\\' + command;
      expect(serializeFormulaDoc(mustParse(source)), command).toBe(source);
    }
    // 上下文往返：控制字（\in、\longrightarrow、\cap）后接字母会粘连成未知命令，
    // 序列化在控制字尾 + 字母首之间补一个分隔空格（d1 修复），避免重解析失败。
    expect(serializeFormulaDoc(mustParse('a \\in b'))).toBe('a\\in b');
    expect(serializeFormulaDoc(mustParse('x \\longrightarrow y'))).toBe('x\\longrightarrow y');
    expect(serializeFormulaDoc(mustParse('a \\cap b'))).toBe('a\\cap b');
    // 别名拼写各自保留。
    expect(serializeFormulaDoc(mustParse('\\varnothing'))).toBe('\\varnothing');
    expect(serializeFormulaDoc(mustParse('\\emptyset'))).toBe('\\emptyset');
  });

  it('still rejects commands outside the coverage table as unsupported-command', () => {
    const result = parseLatex('\\htmlClass{a}{b}');
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.diagnostics[0]).toMatchObject({ type: 'unsupported-command', position: 0 });
    }
    expect(getSymbol('htmlClass')).toBeUndefined();
  });
});
