// 5-P10 宏机制验收测试：20 命令 + 23 诊断 + 23 roundtrip + 守卫 + 作用域 + arraystretch。
// 诊断 type+position 硬断言以 .qa-dflash/acceptance-5p10/ref/expected-macros.json (v3, sha256 0d586b022797956802bc2f32ee384d43e65173302616cd62c7a7d05be2bdfe64) 逐条为准。
import { describe, expect, it } from 'vitest';
import { parseLatex, serializeFormulaDoc } from '../src/index';
import type { FormulaDoc, FormulaMatrixEnv, FormulaMatrixNode, FormulaMultilineNode, MultilineEnv } from '../src/index';
import { layoutMatrixNode } from '../src/layout/matrix';
import { layoutMultilineNode } from '../src/layout/multiline';
import type { MeasuredLayoutBox } from '../src/layout/types';

const FONT_SIZE = 32;

function mustParse(source: string): FormulaDoc {
  const result = parseLatex(source);
  if (!result.ok) {
    throw new Error('expected parse to succeed: ' + JSON.stringify(result.diagnostics));
  }
  return result.doc;
}

function mustFail(source: string): { type: string; position: number } {
  const result = parseLatex(source);
  if (result.ok) {
    throw new Error('expected parse to fail: ' + source);
  }
  return { type: result.diagnostics[0].type, position: result.diagnostics[0].position };
}

function roundtrip(source: string): { first: string; second: string } {
  const first = serializeFormulaDoc(mustParse(source));
  const second = serializeFormulaDoc(mustParse(first));
  return { first, second };
}

function makeCell(id: string, width: number, height: number): MeasuredLayoutBox {
  return { kind: 'row', nodeId: id, x: 0, y: 0, width, height, ascent: height / 2 };
}

describe('5-P10 宏：定义族（def/gdef/edef/xdef/global/long/参数）', () => {
  it('\\def 定义 + 引用替换为展开规范形', () => {
    expect(serializeFormulaDoc(mustParse('\\def\\f{a+b} \\f'))).toBe('a+b');
  });

  it('\\gdef 带一个参数', () => {
    // 序列化规范形给单字符上标加花括号（y^2 → y^{2}）；参照 JSON 记 y^2
    // 为序列化前的展开形，twoHopDefinition 注明首跳可因序列化规范化而不同。
    expect(serializeFormulaDoc(mustParse('\\gdef\\sqr#1{#1^2} \\sqr{y}'))).toBe('y^{2}');
  });

  it('\\edef 定义期展开：冻结引用时的展开值', () => {
    expect(serializeFormulaDoc(mustParse('\\def\\foo{a}\\edef\\fcopy{\\foo}\\def\\foo{}\\fcopy'))).toBe('a');
  });

  it('\\xdef 全局 + 定义期展开，跨组可见', () => {
    // 组内仅含定义（无可见内容）后为空组 {}；项目既有口径保留 {}（与 {} → {} 一致）。
    // 参照 JSON 记 a（空组裁剪），属序列化差异，见 twoHopDefinition。
    expect(serializeFormulaDoc(mustParse('{\\xdef\\g{a}}\\g'))).toBe('{}a');
  });

  it('\\global 前缀链 + 两个单 token 实参', () => {
    expect(serializeFormulaDoc(mustParse('\\global\\def\\add#1#2{#1+#2} \\add 2 3'))).toBe('2+3');
  });

  it('\\long 前缀（本包接受，不改变语义）', () => {
    expect(serializeFormulaDoc(mustParse('\\long\\def\\f{x} \\f'))).toBe('x');
  });

  it('#1 单参数：单 token 与花括号组各记一个实参', () => {
    expect(serializeFormulaDoc(mustParse('\\def\\f#1{(#1)} \\f x'))).toBe('(x)');
    expect(serializeFormulaDoc(mustParse('\\def\\f#1{(#1)} \\f{x}'))).toBe('(x)');
  });

  it('#1#2 双参数：空格分隔两个单 token 实参', () => {
    expect(serializeFormulaDoc(mustParse('\\def\\f#1#2{#1+#2} \\f a b'))).toBe('a+b');
  });
});

describe('5-P10 宏：let/futurelet/newcommand 族/relax/预定义宏', () => {
  it('\\let 别名指向已有命令', () => {
    expect(serializeFormulaDoc(mustParse('\\let\\ne=\\neq \\ne'))).toBe('\\neq');
  });

  it('\\futurelet 别名目标 = 第三 token，前两 token 原样保留', () => {
    expect(serializeFormulaDoc(mustParse('\\futurelet\\a x y \\a'))).toBe('xyy');
  });

  it('\\newcommand 定义新命令（裸名）', () => {
    expect(serializeFormulaDoc(mustParse('\\newcommand\\chk{a} \\chk'))).toBe('a');
  });

  it('\\newcommand 花括号包裹命名', () => {
    expect(serializeFormulaDoc(mustParse('\\newcommand{\\chk}{a} \\chk'))).toBe('a');
  });

  it('\\newcommand [0] 显式零参数（D8）', () => {
    expect(serializeFormulaDoc(mustParse('\\newcommand\\f[0]{a} \\f'))).toBe('a');
  });

  it('\\renewcommand 覆盖已定义命令', () => {
    expect(serializeFormulaDoc(mustParse('\\def\\foo{a}\\renewcommand\\foo{b}\\foo'))).toBe('b');
  });

  it('\\providecommand 已存在则跳过', () => {
    expect(serializeFormulaDoc(mustParse('\\def\\g{a}\\providecommand\\g{b}\\g'))).toBe('a');
  });

  it('\\relax 零宽消费', () => {
    expect(serializeFormulaDoc(mustParse('a\\relax b'))).toBe('ab');
  });

  it.each([
    ['\\R', '\\mathbb{R}'],
    ['\\Z', '\\mathbb{Z}'],
    ['\\N', '\\mathbb{N}'],
    ['\\cnums', '\\mathbb{C}'],
    ['\\Complex', '\\mathbb{C}'],
  ])('预定义宏 %s -> %s', (source, expected) => {
    expect(serializeFormulaDoc(mustParse(source))).toBe(expected);
  });
});

describe('5-P10 宏：诊断（type+position 硬断言 = v3 参照）', () => {
  it.each([
    ['\\foo', 'unsupported-command', 0],
    ['{\\def\\f{a}\\f}\\f', 'unsupported-command', 13],
    ['\\def\\f{\\f}\\f', 'macro-expansion-limit', 10],
    ['\\def a{x}', 'invalid-macro-definition', 5],
    ['\\def\\{x}', 'invalid-macro-definition', 4],
    ['\\def\\f#0{x}', 'invalid-macro-definition', 6],
    ['\\def\\f#1#3{x}', 'invalid-macro-definition', 8],
    ['\\def\\a#1;{x}\\a y;', 'invalid-macro-definition', 8],
    ['\\def\\f{a}\\newcommand\\f{b}', 'invalid-macro-definition', 20],
    ['\\renewcommand\\f{a}', 'invalid-macro-definition', 13],
    ['\\newcommand\\f[10]{a}', 'invalid-macro-definition', 14],
    ['\\newcommand\\f[x]{a}', 'invalid-macro-definition', 14],
    ['\\def\\arraystretch{0}\\begin{matrix}a\\\\b\\end{matrix}', 'invalid-macro-definition', 18],
    ['\\def\\arraystretch{x}\\begin{matrix}a\\\\b\\end{matrix}', 'invalid-macro-definition', 18],
    ['\\def\\arraystretch{-1}\\begin{matrix}a\\\\b\\end{matrix}', 'invalid-macro-definition', 18],
    ['a\\cr b', 'unsupported-command', 1],
    ['\\begin{aligned}{a\\cr b}\\end{aligned}', 'unsupported-command', 17],
    ['a#b', 'invalid-character', 1],
    ['\\def\\f#1{#1#}\\f', 'invalid-macro-definition', 11],
    ['\\global x', 'invalid-macro-definition', 8],
    ['\\let\\{x}', 'invalid-macro-definition', 4],
    ['\\def\\f#1{#1##x} \\f a', 'invalid-character', 12],
    ['\\def\\f{a##b}\\f', 'invalid-character', 8],
  ])('%s → %s @ %i', (source, type, position) => {
    const r = mustFail(source);
    expect(r.type).toBe(type);
    expect(r.position).toBe(position);
  });
});

describe('5-P10 宏：roundtrip（firstHop = secondHop）', () => {
  it.each([
    ['\\def\\f{a+b} \\f', 'a+b'],
    ['\\gdef\\sqr#1{#1^2} \\sqr{y}', 'y^{2}'],
    ['\\def\\foo{a}\\edef\\fcopy{\\foo}\\def\\foo{}\\fcopy', 'a'],
    ['{\\xdef\\g{a}}\\g', '{}a'],
    ['\\global\\def\\add#1#2{#1+#2} \\add 2 3', '2+3'],
    ['\\long\\def\\f{x} \\f', 'x'],
    ['\\let\\ne=\\neq \\ne', '\\neq'],
    ['\\futurelet\\a x y \\a', 'xyy'],
    ['\\newcommand\\chk{a} \\chk', 'a'],
    ['\\newcommand{\\chk}{a} \\chk', 'a'],
    ['\\newcommand\\f[0]{a} \\f', 'a'],
    ['\\def\\foo{a}\\renewcommand\\foo{b}\\foo', 'b'],
    ['\\def\\g{a}\\providecommand\\g{b}\\g', 'a'],
    ['a\\relax b', 'ab'],
    ['\\def\\f#1{(#1)} \\f x', '(x)'],
    ['\\def\\f#1#2{#1+#2} \\f a b', 'a+b'],
    ['\\def\\arraystretch{1.5}\\begin{matrix}a\\\\b\\end{matrix}', '\\begin{matrix}a\\\\b\\end{matrix}'],
    ['\\begin{aligned}a\\cr b\\end{aligned}', '\\begin{aligned}a\\cr b\\end{aligned}'],
    ['\\R', '\\mathbb{R}'],
    ['\\Z', '\\mathbb{Z}'],
    ['\\N', '\\mathbb{N}'],
    ['\\cnums', '\\mathbb{C}'],
    ['\\Complex', '\\mathbb{C}'],
  ])('%s', (source, firstHop) => {
    const r = roundtrip(source);
    expect(r.first).toBe(firstHop);
    expect(r.second).toBe(firstHop);
  });
});

describe('5-P10 宏：守卫/作用域/arraystretch', () => {
  it('守卫 macro-expansion-limit：自引用宏在最外层引用处中止', () => {
    const r = mustFail('\\def\\f{\\f}\\f');
    expect(r.type).toBe('macro-expansion-limit');
    expect(r.position).toBe(10);
  });

  it('守卫：互递归宏同样触发 macro-expansion-limit', () => {
    const r = mustFail('\\def\\a{\\b}\\def\\b{\\a}\\a');
    expect(r.type).toBe('macro-expansion-limit');
  });

  it('未定义宏 -> unsupported-command @ 引用反斜杠', () => {
    const r = mustFail('\\foo');
    expect(r.type).toBe('unsupported-command');
    expect(r.position).toBe(0);
  });

  it('作用域：花括号组内局部定义，组外撤销（scopeMatrix 0）', () => {
    expect(serializeFormulaDoc(mustParse('{\\def\\f{a}\\f}'))).toBe('{a}');
    expect(mustFail('{\\def\\f{a}\\f}\\f')).toEqual({ type: 'unsupported-command', position: 13 });
  });

  it('作用域：环境体内局部定义，体外撤销（scopeMatrix 1）', () => {
    const env = '\\begin{aligned}\\def\\f{a}\\f\\end{aligned}';
    expect(serializeFormulaDoc(mustParse(env))).toBe('\\begin{aligned}a\\end{aligned}');
    const r = mustFail(env + '\\f');
    expect(r.type).toBe('unsupported-command');
    expect(r.position).toBe(env.length);
  });

  it('作用域：\\gdef/\\global\\def/\\xdef 跨组持久（scopeMatrix 2-4）', () => {
    // 组内仅含全局定义 -> 空组 {} 保留（口径同 {} → {}）；参照 JSON 记 a。
    expect(serializeFormulaDoc(mustParse('{\\gdef\\f{a}}\\f'))).toBe('{}a');
    expect(serializeFormulaDoc(mustParse('{\\global\\def\\f{a}}\\f'))).toBe('{}a');
    expect(serializeFormulaDoc(mustParse('{\\xdef\\f{a}}\\f'))).toBe('{}a');
  });

  it('arraystretch 经 gullet 挂到 matrix 节点（值 1.5）', () => {
    const node = mustParse('\\def\\arraystretch{1.5}\\begin{matrix}a\\\\b\\end{matrix}').root.children[0];
    if (node?.type !== 'matrix') {
      throw new Error('expected a matrix node');
    }
    expect(node.arraystretch).toBe(1.5);
  });

  it('arraystretch 挂到 multiline 节点', () => {
    const node = mustParse('\\def\\arraystretch{1.5}\\begin{aligned}a\\\\b\\end{aligned}').root.children[0];
    if (node?.type !== 'multiline') {
      throw new Error('expected a multiline node');
    }
    expect(node.arraystretch).toBe(1.5);
  });

  it('arraystretch 不影响 smallmatrix/cases（恒 undefined）', () => {
    const sm = mustParse('\\def\\arraystretch{1.5}\\begin{smallmatrix}a\\\\b\\end{smallmatrix}').root.children[0];
    if (sm?.type !== 'matrix') {
      throw new Error('expected a matrix node');
    }
    expect(sm.arraystretch).toBeUndefined();

    const cs = mustParse('\\def\\arraystretch{1.5}\\begin{cases}a\\\\b\\end{cases}').root.children[0];
    if (cs?.type !== 'matrix') {
      throw new Error('expected a matrix node');
    }
    expect(cs.arraystretch).toBeUndefined();
  });

  it('matrix 行距 ×(arraystretch ?? 1)：1.5 → rowGap 4.8px', () => {
    const node: FormulaMatrixNode = {
      type: 'matrix', id: 'm', env: 'matrix' as FormulaMatrixEnv, columns: 1, cells: [], arraystretch: 1.5,
    };
    const cells = [makeCell('c0', 20, 10), makeCell('c1', 20, 10)];
    const box = layoutMatrixNode(node, cells, FONT_SIZE);
    expect(cells[1].y).toBeCloseTo(10 + FONT_SIZE * 0.1 * 1.5);
    expect(box.height).toBeCloseTo(2 * 10 + FONT_SIZE * 0.1 * 1.5);
  });

  it('multiline 行距 ×(arraystretch ?? 1)：1.5 → rowGap 12px', () => {
    const node: FormulaMultilineNode = {
      type: 'multiline', id: 'm', env: 'gather' as MultilineEnv, rows: [], arraystretch: 1.5,
    };
    const cells = [[makeCell('a', 20, 10)], [makeCell('b', 20, 10)]];
    const box = layoutMultilineNode(node, cells, FONT_SIZE);
    const [c0, c1] = box.children ?? [];
    expect(c1.y - c0.y).toBeCloseTo(10 + FONT_SIZE * 0.25 * 1.5);
  });

  it('multiline \\cr 保拼写 roundtrip（aligned/split）', () => {
    expect(serializeFormulaDoc(mustParse('\\begin{aligned}a\\cr b\\end{aligned}'))).toBe('\\begin{aligned}a\\cr b\\end{aligned}');
    expect(serializeFormulaDoc(mustParse('\\begin{split}a&b\\cr c&d\\end{split}'))).toBe('\\begin{split}a&b\\cr c&d\\end{split}');
  });
});