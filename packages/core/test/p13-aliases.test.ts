// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { parseLatex, serializeFormulaDoc } from '../src/index';
import type { FormulaNode } from '../src/kernel/types';

/**
 * P13（5-I13）：零参纯别名 63 条。
 * 展开体逐条取自 KaTeX v0.19.1 `src/macros.ts`（`defineMacro` 原样），
 * 与 HANDOVER「批次六第三包派单」台账一致；剔除 `\lq`（反引号）与 `\rq`（prime 语义）。
 * 序列化保存展开后形式（宏展开有损），故断言 = 展开体经解析器规范化后的字符串。
 */

type OkParse = ReturnType<typeof parseLatex> & { ok: true };

function mustParse(source: string): OkParse {
  const result = parseLatex(source);
  if (!result.ok) {
    throw new Error('expected parse to succeed: ' + source + ' ' + JSON.stringify(result.diagnostics));
  }
  return result as OkParse;
}

function save(source: string): string {
  return serializeFormulaDoc(mustParse(source).doc);
}

/** 去掉 id 字段，便于跨来源比较树形。 */
function stripIds(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map(stripIds);
  }
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [key, entry] of Object.entries(value as Record<string, unknown>)) {
      if (key === 'id') {
        continue;
      }
      out[key] = stripIds(entry);
    }
    return out;
  }
  return value;
}

const ALIASES: Record<string, string> = {
  Alpha: '\\mathrm{A}',
  Bbbk: '\\Bbb{k}',
  Beta: '\\mathrm{B}',
  Chi: '\\mathrm{X}',
  Epsilon: '\\mathrm{E}',
  Eta: '\\mathrm{H}',
  Harr: '\\Leftrightarrow',
  Iota: '\\mathrm{I}',
  Kappa: '\\mathrm{K}',
  Larr: '\\Leftarrow',
  Lrarr: '\\Leftrightarrow',
  Mu: '\\mathrm{M}',
  Nu: '\\mathrm{N}',
  Omicron: '\\mathrm{O}',
  Rarr: '\\Rightarrow',
  Reals: '\\mathbb{R}',
  Rho: '\\mathrm{P}',
  Tau: '\\mathrm{T}',
  Zeta: '\\mathrm{Z}',
  alef: '\\aleph',
  alefsym: '\\aleph',
  darr: '\\downarrow',
  dotsb: '\\cdots',
  dotsi: '\\!\\cdots',
  dotsm: '\\cdots',
  empty: '\\emptyset',
  exist: '\\exists',
  hArr: '\\Leftrightarrow',
  harr: '\\leftrightarrow',
  image: '\\Im',
  infin: '\\infty',
  isin: '\\in',
  lArr: '\\Leftarrow',
  larr: '\\leftarrow',
  lrArr: '\\Leftrightarrow',
  lrarr: '\\leftrightarrow',
  medspace: '\\:',
  natnums: '\\mathbb{N}',
  ne: '\\neq',
  negthinspace: '\\!',
  plusmn: '\\pm',
  rArr: '\\Rightarrow',
  rarr: '\\rightarrow',
  real: '\\Re',
  reals: '\\mathbb{R}',
  sdot: '\\cdot',
  sub: '\\subset',
  sube: '\\subseteq',
  thetasym: '\\vartheta',
  thickspace: '\\;',
  thinspace: '\\,',
  uarr: '\\uparrow',
  varDelta: '\\mathit{\\Delta}',
  varGamma: '\\mathit{\\Gamma}',
  varLambda: '\\mathit{\\Lambda}',
  varOmega: '\\mathit{\\Omega}',
  varPhi: '\\mathit{\\Phi}',
  varPi: '\\mathit{\\Pi}',
  varPsi: '\\mathit{\\Psi}',
  varSigma: '\\mathit{\\Sigma}',
  varTheta: '\\mathit{\\Theta}',
  varUpsilon: '\\mathit{\\Upsilon}',
  varXi: '\\mathit{\\Xi}',
};

describe('P13 aliases: coverage', () => {
  it('registers exactly 63 aliases', () => {
    expect(Object.keys(ALIASES)).toHaveLength(63);
  });

  it.each(Object.entries(ALIASES))('\\%s expands and round-trips to the KaTeX body', (name, body) => {
    const source = '\\' + name;
    const result = parseLatex(source);
    expect(result.ok).toBe(true);
    if (!result.ok) {
      return;
    }
    expect(save(source)).toBe(body);
  });

  it('produces the same tree as writing the target command directly', () => {
    for (const [name, body] of Object.entries(ALIASES)) {
      const viaAlias = stripIds(mustParse('\\' + name).doc);
      const viaTarget = stripIds(mustParse(body).doc);
      expect(viaAlias, name).toEqual(viaTarget);
    }
  });

  it('accepts all 63 aliases in one formula', () => {
    const all = Object.keys(ALIASES).map((name) => '\\' + name).join('+');
    const result = parseLatex(all);
    expect(result.ok).toBe(true);
  });
});

describe('P13 aliases: spacing family', () => {
  it('maps thin/med/thick/negative thin spaces onto the spacing nodes', () => {
    expect(save('\\thinspace')).toBe('\\,');
    expect(save('\\medspace')).toBe('\\:');
    expect(save('\\thickspace')).toBe('\\;');
    expect(save('\\negthinspace')).toBe('\\!');
  });

  it('keeps the negative thin space negative', () => {
    const [node] = mustParse('\\negthinspace').doc.root.children as FormulaNode[];
    expect(node.type).toBe('spacing');
    expect(stripIds(node)).toEqual(stripIds(mustParse('\\!').doc.root.children[0]));
  });

  it('expands \\dotsi to a negative thin space plus \\cdots', () => {
    const children = mustParse('\\dotsi').doc.root.children;
    expect(children.map((child) => child.type)).toEqual(['spacing', 'symbol']);
    expect(stripIds(children)).toEqual(stripIds(mustParse('\\!\\cdots').doc.root.children));
  });
});

describe('P13 aliases: font family', () => {
  it('wraps variant Greek capitals in \\mathit', () => {
    const [node] = mustParse('\\varDelta').doc.root.children as FormulaNode[];
    expect(node.type).toBe('font');
    const font = node as Extract<FormulaNode, { type: 'font' }>;
    expect(font.family).toBe('mathit');
    expect(font.body.children.map((child) => (child as { command?: string }).command)).toEqual(['Delta']);
  });

  it('wraps upright Greek capitals in \\mathrm', () => {
    const [node] = mustParse('\\Alpha').doc.root.children as FormulaNode[];
    const font = node as Extract<FormulaNode, { type: 'font' }>;
    expect(font.family).toBe('mathrm');
    expect(save('\\Alpha')).toBe('\\mathrm{A}');
  });

  it('maps \\Bbbk onto the \\Bbb family', () => {
    const [node] = mustParse('\\Bbbk').doc.root.children as FormulaNode[];
    const font = node as Extract<FormulaNode, { type: 'font' }>;
    expect(font.family).toBe('mathbb');
    expect(save('\\Bbbk')).toBe('\\Bbb{k}');
  });
});

describe('P13 aliases: boundaries', () => {
  it('preserves T7-B16 quote spelling instead of expanding the commands as aliases', () => {
    expect(save('\\lq')).toBe('\\lq');
    expect(save('x\\rq')).toBe('x\\rq');
    expect(parseLatex('\\rq')).toMatchObject({
      ok: false, diagnostics: [{ type: 'missing-base', position: 0 }],
    });
  });

  it('keeps the existing zero-arg builtins working', () => {
    expect(save('\\R')).toBe('\\mathbb{R}');
    expect(save('\\Z')).toBe('\\mathbb{Z}');
    expect(save('\\N')).toBe('\\mathbb{N}');
    expect(save('\\cnums')).toBe('\\mathbb{C}');
    expect(save('\\Complex')).toBe('\\mathbb{C}');
  });

  it('lets a local \\def override a builtin alias', () => {
    const result = parseLatex('\\def\\ne{=}\\ne');
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(serializeFormulaDoc(result.doc)).toBe('=');
    }
  });
});