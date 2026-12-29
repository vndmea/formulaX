import { describe, expect, it } from 'vitest';
import {
  arrowSymbols,
  BIG_OPERATORS,
  binarySymbols,
  FUNCTION_ATOMS,
  greekLowercaseSymbols,
  greekUppercaseSymbols,
  getBigOperator,
  getFunctionAtom,
  getSymbol,
  miscSymbols,
  relationSymbols,
  SYMBOLS,
} from '../src/kernel/symbols';

const mathClasses = new Set(['ord', 'op', 'bin', 'rel', 'open', 'close', 'punct']);

const symbolGroups = [
  greekLowercaseSymbols,
  greekUppercaseSymbols,
  binarySymbols,
  relationSymbols,
  arrowSymbols,
  miscSymbols,
];

describe('EDITOR-005 symbol tables', () => {
  it('keeps the per-group inventory exact', () => {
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

    // 阶段三 57 项 + S5-A 41 项（greekLowercase 27、greekUppercase 11、binary 9、
    // relation 18、arrow 18、misc 15）+ 5-I14 P14 38 项（binary +1、relation +30、
    // arrow +1、misc +6）+ 5-I16 T5-B2 1 项（relation +1，`\mid`）。
    // T7-B1 and T7-B2 add four relation arrows each. T7-B3 adds fourteen and T7-B4 adds twenty-five.
    // T7-B7 and T7-B8 each add 43 relations. T7-B9 adds 46 logic, letter, and geometry symbols.
    // T7-B14 adds two relations and seven miscellaneous symbols.
    // T7-B16 adds one binary, six relation and six miscellaneous symbols.
    expect(SYMBOLS).toHaveLength(30 + 11 + 68 + 188 + 67 + 91);
    for (const group of symbolGroups) {
      for (const entry of group) {
        expect(SYMBOLS).toContain(entry);
      }
    }
  });

  it('keeps commands unique across the symbol, function, and operator tables', () => {
    const commands = [
      ...SYMBOLS.map((entry) => entry.command),
      ...FUNCTION_ATOMS.map((entry) => entry.name),
      ...BIG_OPERATORS.map((entry) => entry.command),
    ];
    expect(new Set(commands).size).toBe(commands.length);
  });

  it('maps every symbol to a non-empty glyph and a valid math class', () => {
    // 5-I14（P14）：多码点字形只允许登记在册的冒号关系族与 \TeX/\LaTeX/\KaTeX 文本字形；
    // 其余符号必须是单码点，避免未来无意引入多字符字形时静默通过（5-Q14 N1）。
    const multiCodepointAllowlist = new Set([
      ':−', ':≈', ':∼', '∷=', '∷−', '=∷', '−∷', '∷≈', '∷∼',
      'TeX', 'LaTeX', 'KaTeX',
      '\u2248\u003A', '\u2248\u003A\u003A', '\u223C\u003A', '\u223C\u003A\u003A', 'mod',
    ]);
    for (const entry of SYMBOLS) {
      const codepoints = [...entry.glyph];
      expect(codepoints.length).toBeGreaterThanOrEqual(1);
      if (codepoints.length > 1) {
        expect(multiCodepointAllowlist.has(entry.glyph)).toBe(true);
      }
      expect(mathClasses.has(entry.mathClass)).toBe(true);
    }
  });

  it('lists the 34 function atoms with upright text and math class op', () => {
    expect(FUNCTION_ATOMS.map((entry) => entry.name)).toEqual([
      'sin', 'cos', 'tan', 'log', 'ln', 'exp', 'max', 'min',
      'arccos', 'arcctg', 'arcsin', 'arctan', 'arctg', 'arg', 'ch', 'cosec', 'cosh',
      'cot', 'cotg', 'coth', 'csc', 'ctg', 'cth', 'deg', 'dim', 'hom', 'ker', 'lg',
      'sec', 'sh', 'sinh', 'tanh', 'tg', 'th',
    ]);
    for (const entry of FUNCTION_ATOMS) {
      expect(entry.text).toBe(entry.name);
      expect(entry.mathClass).toBe('op');
    }
  });

  it('registers the big operators with their limits modes and glyph scales', () => {
    expect(BIG_OPERATORS.map((entry) => [entry.command, entry.glyph, entry.limitsMode, entry.glyphScale])).toEqual([
      ['int', '∫', 'sub-sup', 1],
      ['sum', '∑', 'under-over', 1.4],
      ['prod', '∏', 'under-over', 1.4],
      ['lim', 'lim', 'under', 1],
      // 5-I14（P14）新增 11 条：一律 under-over，字形按名内空格原样（L5/L6）。
      ['argmax', 'arg max', 'under-over', 1],
      ['argmin', 'arg min', 'under-over', 1],
      ['injlim', 'inj lim', 'under-over', 1],
      ['liminf', 'lim inf', 'under-over', 1],
      ['limsup', 'lim sup', 'under-over', 1],
      ['projlim', 'proj lim', 'under-over', 1],
      ['plim', 'plim', 'under-over', 1],
      ['varlimsup', 'lim', 'under-over', 1],
      ['varliminf', 'lim', 'under-over', 1],
      ['varinjlim', 'lim', 'under-over', 1],
      ['varprojlim', 'lim', 'under-over', 1],
      ['det', 'det', 'under-over', 1],
      ['gcd', 'gcd', 'under-over', 1],
      ['inf', 'inf', 'under-over', 1],
      ['Pr', 'Pr', 'under-over', 1],
      ['sup', 'sup', 'under-over', 1],
      ['bigcap', '\u22C2', 'under-over', 1.4], // U+22C2
      ['bigcup', '\u22C3', 'under-over', 1.4], // U+22C3
      ['bigodot', '\u2A00', 'under-over', 1.4], // U+2A00
      ['bigoplus', '\u2A01', 'under-over', 1.4], // U+2A01
      ['bigotimes', '\u2A02', 'under-over', 1.4], // U+2A02
      ['bigsqcup', '\u2A06', 'under-over', 1.4], // U+2A06
      ['biguplus', '\u2A04', 'under-over', 1.4], // U+2A04
      ['bigvee', '\u22C1', 'under-over', 1.4], // U+22C1
      ['bigwedge', '\u22C0', 'under-over', 1.4], // U+22C0
      ['coprod', '\u2210', 'under-over', 1.4], // U+2210
      ['intop', '\u222B', 'under-over', 1], // U+222B
      ['smallint', '\u222B', 'under-over', 0.85], // U+222B
      ['iint', '\u222C', 'sub-sup', 1], // U+222C
      ['iiint', '\u222D', 'sub-sup', 1], // U+222D
      ['oint', '\u222E', 'sub-sup', 1], // U+222E
      ['oiint', '\u222F', 'sub-sup', 1], // U+222F
      ['oiiint', '\u2230', 'sub-sup', 1], // U+2230
    ]);
  });

  it('looks up entries by command and keeps tables isolated', () => {
    expect(getSymbol('alpha')?.glyph).toBe('α');
    expect(getSymbol('to')?.mathClass).toBe('rel');
    expect(getSymbol('rightarrow')?.glyph).toBe('→');
    // Confusable glyphs pinned to KaTeX v0.19.1 codepoints (no visual copy-swap):
    //   \epsilon=U+03F5  \varepsilon=U+03B5  \phi=U+03D5  \varphi=U+03C6  \cdot=U+22C5
    expect(getSymbol('epsilon')?.glyph).toBe('\u03F5');
    expect(getSymbol('varepsilon')?.glyph).toBe('\u03B5');
    expect(getSymbol('phi')?.glyph).toBe('\u03D5');
    expect(getSymbol('varphi')?.glyph).toBe('\u03C6');
    expect(getSymbol('cdot')?.glyph).toBe('\u22C5');
    expect(getFunctionAtom('sin')?.text).toBe('sin');
    expect(getBigOperator('sum')?.glyphScale).toBe(1.4);
    expect(getBigOperator('int')?.limitsMode).toBe('sub-sup');

    expect(getSymbol('limits')).toBeUndefined();
    expect(getSymbol('nolimits')).toBeUndefined();
    expect(getSymbol('operatorname')).toBeUndefined();
    expect(getSymbol('sin')).toBeUndefined();
    expect(getSymbol('sum')).toBeUndefined();
    expect(getFunctionAtom('sum')).toBeUndefined();
    expect(getFunctionAtom('alpha')).toBeUndefined();
    expect(getBigOperator('sin')).toBeUndefined();
  });

  it('freezes entries and group arrays', () => {
    expect(Object.isFrozen(getSymbol('alpha'))).toBe(true);
    expect(Object.isFrozen(getFunctionAtom('sin'))).toBe(true);
    expect(Object.isFrozen(getBigOperator('lim'))).toBe(true);
    for (const group of symbolGroups) {
      expect(Object.isFrozen(group)).toBe(true);
    }
    expect(Object.isFrozen(SYMBOLS)).toBe(true);
    expect(Object.isFrozen(FUNCTION_ATOMS)).toBe(true);
    expect(Object.isFrozen(BIG_OPERATORS)).toBe(true);
  });
});
