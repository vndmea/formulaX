import { describe, expect, it } from 'vitest';
import { parseLatex, serializeFormulaDoc } from '../src/index';
import { layoutFormula } from '../src/layout/layout';
import { leftMathClassOfNode, mathClassOfNode, rightMathClassOfNode } from '../src/layout/spacing';
import { mapUnicodeLetter } from '../src/kernel/font';
import type { FormulaDoc } from '../src/index';
import type { FormulaFontNode, FormulaGroupNode, FormulaPmbNode } from '../src/kernel/types';
import type { FormulaLayoutBox } from '../src/layout/types';

/**
 * 5-P7 批次三第三包（数学字族 22 条命令）。
 *
 * 语义裁定（glm，commit b7f950b + 31fa421 A1–A5 补充）：
 *  - 命令集：参数形 10 + 别名 3（\Bbb/\bold/\frak）+ bold 形 2（\boldsymbol/\bm）
 *    + 开关形 6（\rm/\it/\bf/\sf/\tt/\cal）+ \pmb 1。
 *  - 节点/体：参数形+bold 形 = parseArgument 行原样（A3 更正，不再叠 normalizeArgument）；
 *    开关形 = 隐式体到组边界（\color 机制）；\pmb 体 = 显式参数。
 *  - 渲染：系统栈族 7（衬线/无衬线/等宽 + fontStyle/fontWeight）与 Unicode 映射族 4
 *    （mathbb/mathcal/mathscr/mathfrak 按 ASCII→Mathematical Alphanumeric Symbols 投影，
 *    Letterlike 补洞）；无映射字符回退「无字体上下文」口径（原字形 + 自然体式）。
 *  - 间距：参数形体有效类透传（单原子取类、多元素/空 Ord）；开关形整体 Ord；
 *    \boldsymbol/\bm 与 \pmb = binrelClass。
 *  - \pmb = text-shadow 0.02em 0.01em 0.04px 叠影，体盒度量不变。
 */

const SANS = 'Arial, Helvetica, sans-serif';
const MONO = 'Consolas, Menlo, monospace';

function mustParse(source: string): FormulaDoc {
  const result = parseLatex(source);
  if (!result.ok) {
    throw new Error('expected parse to succeed: ' + JSON.stringify(result.diagnostics));
  }
  return result.doc;
}

function mustFail(source: string): { type: string; position: number; message: string } {
  const result = parseLatex(source);
  if (result.ok) {
    throw new Error('expected parse to fail: ' + source);
  }
  return result.diagnostics[0];
}

/** 固定度量：width = fontSize/2（单字符）、height = fontSize（与既有测试同约定）。 */
const metrics = {
  measureText: (_text: string, style: { fontSize: number }) => ({
    width: style.fontSize / 2,
    height: style.fontSize,
  }),
};

function firstBox(source: string): FormulaLayoutBox | undefined {
  return layoutFormula(mustParse(source), metrics).root.children?.[0];
}

function symbolBoxes(source: string): FormulaLayoutBox[] {
  const out: FormulaLayoutBox[] = [];
  const walk = (box: FormulaLayoutBox): void => {
    if (box.kind === 'symbol') {
      out.push(box);
    }
    for (const child of box.children ?? []) {
      walk(child);
    }
  };
  walk(layoutFormula(mustParse(source), metrics).root);
  return out;
}

describe('5-P7 数学字族 Unicode 映射（mapUnicodeLetter）', () => {
  it('mathbb 大写/小写/数字按块 + 洞位 Letterlike 映射', () => {
    expect(mapUnicodeLetter('mathbb', 'A')).toBe('\u{1D538}');
    expect(mapUnicodeLetter('mathbb', 'C')).toBe('\u2102'); // 洞
    expect(mapUnicodeLetter('mathbb', 'Z')).toBe('\u2124'); // 洞
    expect(mapUnicodeLetter('mathbb', 'a')).toBe('\u{1D552}');
    expect(mapUnicodeLetter('mathbb', '0')).toBe('\u{1D7D8}');
    expect(mapUnicodeLetter('mathbb', '9')).toBe('\u{1D7E1}');
  });

  it('mathcal 与 mathscr 共享 Script 块（洞位 B/E/F/H/I/L/M/R、e/g/o 落 Letterlike）', () => {
    for (const family of ['mathcal', 'mathscr'] as const) {
      expect(mapUnicodeLetter(family, 'A')).toBe('\u{1D49C}');
      expect(mapUnicodeLetter(family, 'B')).toBe('\u212C'); // 洞
      expect(mapUnicodeLetter(family, 'R')).toBe('\u211B'); // 洞
      expect(mapUnicodeLetter(family, 'e')).toBe('\u212F'); // 洞
      expect(mapUnicodeLetter(family, 'g')).toBe('\u210A'); // 洞
      expect(mapUnicodeLetter(family, 'o')).toBe('\u2134'); // 洞
    }
  });

  it('mathfrak 大写（洞 C/H/I/R/Z）/ 小写全量', () => {
    expect(mapUnicodeLetter('mathfrak', 'A')).toBe('\u{1D504}');
    expect(mapUnicodeLetter('mathfrak', 'C')).toBe('\u212D'); // 洞
    expect(mapUnicodeLetter('mathfrak', 'Z')).toBe('\u2128'); // 洞
    expect(mapUnicodeLetter('mathfrak', 'a')).toBe('\u{1D51E}');
    expect(mapUnicodeLetter('mathfrak', 'z')).toBe('\u{1D537}');
  });

  it('系统栈族与非 ASCII 字符无映射', () => {
    expect(mapUnicodeLetter('mathrm', 'A')).toBeUndefined();
    expect(mapUnicodeLetter('mathbf', 'A')).toBeUndefined();
    expect(mapUnicodeLetter('mathcal', '5')).toBeUndefined(); // script 无数字
    expect(mapUnicodeLetter('mathfrak', '0')).toBeUndefined(); // fraktur 无数字
    expect(mapUnicodeLetter('mathbb', 'α')).toBeUndefined(); // 非 ASCII
    expect(mapUnicodeLetter('mathbb', '+')).toBeUndefined(); // 标点
  });
});

describe('5-P7 数学字族解析（parse）', () => {
  it('参数形解析为 font 节点（族/形态/体）', () => {
    const node = mustParse('\\mathrm{+}').root.children[0] as FormulaFontNode;
    expect(node).toMatchObject({ type: 'font', command: 'mathrm', family: 'mathrm', form: 'argument' });
    expect(node.body.children).toHaveLength(1);
  });

  it('别名解析入目标族、保存原拼写', () => {
    const bbb = mustParse('\\Bbb{R}').root.children[0] as FormulaFontNode;
    expect(bbb).toMatchObject({ type: 'font', command: 'Bbb', family: 'mathbb', form: 'argument' });
    const bold = mustParse('\\bold{R}').root.children[0] as FormulaFontNode;
    expect(bold).toMatchObject({ command: 'bold', family: 'mathbf' });
    const frak = mustParse('\\frak{R}').root.children[0] as FormulaFontNode;
    expect(frak).toMatchObject({ command: 'frak', family: 'mathfrak' });
    const bm = mustParse('\\bm{+}').root.children[0] as FormulaFontNode;
    expect(bm).toMatchObject({ command: 'bm', family: 'boldsymbol', form: 'binrel' });
  });

  it('参数形体按 parseArgument 原样入存（A3 更正）', () => {
    // \mathrm{{+}}：一层额外花括号 = group（不再解包为原子）。
    const one = mustParse('\\mathrm{{+}}').root.children[0] as FormulaFontNode;
    expect(one.body.children).toHaveLength(1);
    expect(one.body.children[0].type).toBe('group');
    // \mathrm{{{+}}}：两层 group。
    const three = mustParse('\\mathrm{{{+}}}').root.children[0] as FormulaFontNode;
    expect(three.body.children).toHaveLength(1);
    const outer = three.body.children[0] as FormulaGroupNode;
    expect(outer.body.children[0].type).toBe('group');
    // \mathrm x 与 \mathrm{x} 结构等价（parseArgument 天然达成，等价性不变）。
    expect(serializeFormulaDoc(mustParse('\\mathrm x'))).toBe('\\mathrm{x}');
    expect(serializeFormulaDoc(mustParse('\\mathrm{x}'))).toBe('\\mathrm{x}');
  });

  it('开关形解析为隐式体到组边界/EOF（A1 空体合法）', () => {
    const cal = mustParse('\\cal A').root.children[0] as FormulaFontNode;
    expect(cal).toMatchObject({ command: 'cal', family: 'mathcal', form: 'switch' });
    expect(cal.body.children).toHaveLength(1);

    const rm = mustParse('\\rm').root.children[0] as FormulaFontNode;
    expect(rm).toMatchObject({ command: 'rm', family: 'mathrm', form: 'switch' });
    expect(rm.body.children).toHaveLength(0);

    const grouped = mustParse('{\\rm}').root.children[0];
    expect(grouped.type).toBe('group');
  });

  it('\\pmb 解析为 pmb 节点（体 = 显式参数，不 normalize）', () => {
    const pmb = mustParse('\\pmb{x}').root.children[0] as FormulaPmbNode;
    expect(pmb).toMatchObject({ type: 'pmb' });
    expect(pmb.body.children).toHaveLength(1);
  });

  it('空体合法、EOF 缺实参报错（\mathrm{} 合法 / \mathrm 缺实参 / \mathrm{ 未闭合）', () => {
    expect(mustParse('\\mathrm{}').root.children[0].type).toBe('font');
    expect(mustParse('\\boldsymbol{}').root.children[0].type).toBe('font');
    expect(mustParse('\\pmb{}').root.children[0].type).toBe('pmb');
    expect(mustFail('\\mathrm').type).toBe('invalid-character');
    expect(mustFail('\\mathrm{').type).toBe('unclosed-group');
  });
});

describe('5-P7 数学字族序列化（serialize）', () => {
  it('参数形 roundtrip：无括号/结构保持/多元素/别名保拼写', () => {
    const cases: Array<[string, string]> = [
      ['\\mathrm x', '\\mathrm{x}'],
      ['\\mathrm{{x}}', '\\mathrm{{x}}'],
      ['\\mathrm{xy}', '\\mathrm{xy}'],
      ['\\Bbb{R}', '\\Bbb{R}'],
      ['\\bold{R}', '\\bold{R}'],
      ['\\frak{R}', '\\frak{R}'],
      ['\\boldsymbol{+}', '\\boldsymbol{+}'],
      ['\\bm{+}', '\\bm{+}'],
      ['\\pmb{x}', '\\pmb{x}'],
    ];
    for (const [source, expected] of cases) {
      expect(serializeFormulaDoc(mustParse(source)), source).toBe(expected);
    }
  });

  it('开关形 roundtrip：裸出 \rm body（字母补空格防粘连）/ 组内 {\\rm body}', () => {
    const cases: Array<[string, string]> = [
      ['\\rm x', '\\rm x'],
      ['\\rm x+y', '\\rm x+y'],
      ['a{\\rm x}b', 'a{\\rm x}b'],
      ['{\\rm x}y', '{\\rm x}y'],
      ['\\cal A', '\\cal A'],
      ['\\color{red}\\rm ab', '\\color{red}\\rm ab'],
      ['\\rm x{\\bf y}', '\\rm x{\\bf y}'],
    ];
    for (const [source, expected] of cases) {
      expect(serializeFormulaDoc(mustParse(source)), source).toBe(expected);
    }
  });

  it('命令拼写不折叠（保拼写条款）', () => {
    expect(serializeFormulaDoc(mustParse('\\Bbb{x}'))).toContain('\\Bbb');
    expect(serializeFormulaDoc(mustParse('\\mathbb{x}'))).toContain('\\mathbb');
    expect(serializeFormulaDoc(mustParse('\\mathcal{x}'))).toContain('\\mathcal');
    expect(serializeFormulaDoc(mustParse('\\mathscr{x}'))).toContain('\\mathscr');
    expect(serializeFormulaDoc(mustParse('\\rm x'))).not.toContain('\\mathrm');
  });
});

describe('5-P7 数学字族间距类（spacing）', () => {
  it('参数形体有效类透传：单原子取类、多元素/空 Ord', () => {
    expect(mathClassOfNode(mustParse('\\mathrm{+}').root.children[0])).toBe('bin');
    expect(mathClassOfNode(mustParse('\\mathrm{=}').root.children[0])).toBe('rel');
    expect(mathClassOfNode(mustParse('\\mathrm{ab}').root.children[0])).toBe('ord');
    expect(mathClassOfNode(mustParse('\\mathrm{}').root.children[0])).toBe('ord');
    // A3 更正：\mathrm{{+}} 体 = 单 group（不再解包），整体 Ord。
    expect(mathClassOfNode(mustParse('\\mathrm{{+}}').root.children[0])).toBe('ord');
  });

  it('开关形整体 Ord（间距被抑制）', () => {
    const rm = mustParse('{\\rm +}').root.children[0];
    expect(rm.type).toBe('group');
    const font = (rm as FormulaGroupNode).body.children[0] as FormulaFontNode;
    expect(mathClassOfNode(font)).toBe('ord');
    expect(leftMathClassOfNode(font)).toBe('ord');
    expect(rightMathClassOfNode(font)).toBe('ord');
  });

  it('\\boldsymbol/\\bm 与 \\pmb = binrelClass', () => {
    expect(mathClassOfNode(mustParse('\\boldsymbol{+}').root.children[0])).toBe('bin');
    expect(mathClassOfNode(mustParse('\\boldsymbol{ab}').root.children[0])).toBe('ord');
    expect(mathClassOfNode(mustParse('\\boldsymbol{+x}').root.children[0])).toBe('bin'); // 首元素取胜
    expect(mathClassOfNode(mustParse('\\boldsymbol{x+}').root.children[0])).toBe('ord');
    expect(mathClassOfNode(mustParse('\\boldsymbol{}').root.children[0])).toBe('ord');
    // A3 更正：体首元素为 group 时不再解层 → Ord。
    expect(mathClassOfNode(mustParse('\\boldsymbol{{+}}').root.children[0])).toBe('ord');
    expect(mathClassOfNode(mustParse('\\pmb{+}').root.children[0])).toBe('bin');
    expect(mathClassOfNode(mustParse('\\pmb{ab}').root.children[0])).toBe('ord');
    expect(mathClassOfNode(mustParse('\\pmb{{+}}').root.children[0])).toBe('ord');
  });

  it('参数形透传不改渲染字形的 fallback 类（\mathbb{+} 仍 bin）', () => {
    const node = mustParse('\\mathbb{+}').root.children[0];
    expect(mathClassOfNode(node)).toBe('bin');
    expect(leftMathClassOfNode(node)).toBe('bin');
    expect(rightMathClassOfNode(node)).toBe('bin');
  });
});

describe('5-P7 数学字族布局（layout）', () => {
  it('系统栈族字体栈与字重/体式落到 symbol 盒', () => {
    expect(symbolBoxes('\\mathbf{x}')[0]).toMatchObject({ text: 'x', fontWeight: 700, fontStyle: 'normal' });
    expect(symbolBoxes('\\mathsf{x}')[0]).toMatchObject({ text: 'x', fontFamily: SANS });
    expect(symbolBoxes('\\mathtt{x}')[0]).toMatchObject({ text: 'x', fontFamily: MONO });
    // \mathit 全字符斜体（数字同）。
    expect(symbolBoxes('\\mathit{5}')[0].fontStyle).toBe('italic');
    expect(symbolBoxes('\\mathrm{a}')[0].fontStyle).toBe('normal'); // 正体（不斜）
    // \boldsymbol：衬线 700 + 字母自然斜体 / 数字自然正体。
    expect(symbolBoxes('\\boldsymbol{x}')[0]).toMatchObject({ fontWeight: 700, fontStyle: 'italic' });
    expect(symbolBoxes('\\boldsymbol{5}')[0]).toMatchObject({ fontWeight: 700, fontStyle: 'normal' });
    // \mathnormal：与未包裹同渲染（字母斜、数字正），无字重。
    expect(symbolBoxes('\\mathnormal{x}')[0]).toMatchObject({ fontStyle: 'italic' });
    expect(symbolBoxes('\\mathnormal{x}')[0].fontWeight).toBeUndefined();
  });

  it('Unicode 映射族把映射字形落到 symbol 盒', () => {
    expect(symbolBoxes('\\mathbb{A}')[0].text).toBe('\u{1D538}');
    expect(symbolBoxes('\\mathcal{B}')[0].text).toBe('\u212C'); // 洞
    expect(symbolBoxes('\\mathscr{A}')[0].text).toBe('\u{1D49C}'); // 与 mathcal 同块
    expect(symbolBoxes('\\mathfrak{C}')[0].text).toBe('\u212D'); // 洞
  });

  it('无映射字符回退原字形 + 自然体式（A2）', () => {
    // \mathcal 无数字：1 原样正体衬线。
    expect(symbolBoxes('\\mathcal{1}')[0]).toMatchObject({ text: '1', fontStyle: 'normal' });
    // \mathbb 标点：+ 原样正体。
    expect(symbolBoxes('\\mathbb{+}')[0]).toMatchObject({ text: '+', fontStyle: 'normal' });
    // 希腊命令字形走既有默认路径（斜体）。
    expect(symbolBoxes('\\mathbb{\\alpha}')[0]).toMatchObject({ text: 'α', fontStyle: 'italic' });
  });

  it('字体语境穿过结构节点与 color 节点传播', () => {
    // 穿过 frac：分子内的字母也映射/加粗。
    expect(symbolBoxes('\\mathbf{\\frac{a}{b}}').every((b) => b.fontWeight === 700)).toBe(true);
    // 嵌套 font：内层覆盖外层。
    const inner = symbolBoxes('\\mathbf{\\mathit{x}}')[0];
    expect(inner.fontStyle).toBe('italic'); // 内层 mathit 覆盖外层 mathbf
    // font + color：映射字符继承 ink（fill）不受影响，字体映射照常。
    const colored = symbolBoxes('\\mathbb{\\color{red}A}')[0];
    expect(colored.text).toBe('\u{1D538}');
  });

  it('\\pmb 盒携带 textShadow、体盒度量沿用体', () => {
    const pmb = firstBox('\\pmb{x}');
    expect(pmb?.kind).toBe('pmb');
    expect(pmb?.textShadow).toBe('0.02em 0.01em 0.04px');
    // 宽度 = 体宽（16 + 无额外）：\pmb{x} 单字符宽 16。
    expect(pmb?.width).toBe(16);
  });
});