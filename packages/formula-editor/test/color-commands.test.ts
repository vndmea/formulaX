import { describe, expect, it } from 'vitest';
import { createKernelSession, parseLatex, serializeFormulaDoc } from '../src/index';
import { layoutFormula, FORMULA_FONT_FAMILY } from '../src/layout/layout';
import { leftMathClassOfNode, mathClassOfNode, rightMathClassOfNode } from '../src/layout/spacing';
import { parseColorValue } from '../src/kernel/color';
import type { FormulaDoc } from '../src/index';
import type { FormulaColorNode, FormulaColorBoxNode, FormulaTextNode } from '../src/kernel/types';
import type { FormulaLayoutBox } from '../src/layout/types';

/**
 * 5-P6 批次三第二包（颜色 4 条命令：\textcolor \color \colorbox \fcolorbox）。
 *
 * 语义裁定（glm，commit 4cf2758 修订后生效）：
 *  - 颜色值语法 KoTeX parseColorGroup 同口径：`#rgb`/`#rgba`/`#rrggbb`/`#rrggbbaa`、
 *    裸 6 位十六进制（规范为 `#` 前缀，唯一规范化项）、命名色 `[a-z]+`（大小写不敏感、
 *    不校验 CSS 词表）。非法 → invalid-color 诊断，位置 = 颜色参数首字符（0 基）。
 *  - 保拼写：颜色串含大小写全保（裸 6 位仅补 `#`）；\textcolor 与 \color、\colorbox
 *    与 \fcolorbox 不折叠。
 *  - \color 隐式体到组边界；序列化规范形：行末无花括号 `\color{c} body`，有后随同级
 *    `{\color{c} body}`。
 *  - 文本模式：\textcolor 显式体为数学模式行；colorBox 体为文本模式行（KaTeX hbox，
 *    字面集 + 空格折叠、嵌套命令拒收）。
 *  - 间距：\textcolor / colorBox 整体 Ord；\color（switch 形）间距类透传（修订裁定 6）——
 *    对外前后边界取体内首/末元素的有效间距类。
 *  - 渲染管道：color = 前景色上下文；colorBox 背景矩形（fcolorbox 另加边框 0.04em），
 *    内容按 padding 偏移（fboxsep 0.3em、fcolorbox padding = fboxsep + fboxrule）。
 */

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

/** 取 root 行首个子盒（color / colorBox / text 盒）。 */
function firstBox(source: string): FormulaLayoutBox | undefined {
  return layoutFormula(mustParse(source), metrics).root.children?.[0];
}

/** 递归取所有 symbol 子盒的绝对坐标（x、宽），用于间距等价比对。 */
function symbolPositions(source: string): Array<{ x: number; width: number }> {
  const out: Array<{ x: number; width: number }> = [];
  const walk = (box: FormulaLayoutBox): void => {
    if (box.kind === 'symbol') {
      out.push({ x: box.x, width: box.width });
    }
    for (const child of box.children ?? []) {
      walk(child);
    }
  };
  walk(layoutFormula(mustParse(source), metrics).root);
  return out;
}

describe('5-P6 颜色值语法（parseColorValue）', () => {
  it('accepts all 12 legal color forms with canonical storage', () => {
    const accepts: Array<[string, string]> = [
      ['#abc', '#abc'],
      ['#AbC', '#AbC'],
      ['#abcd', '#abcd'],
      ['#aabbcc', '#aabbcc'],
      ['#AABBCC', '#AABBCC'],
      ['#aabbccdd', '#aabbccdd'],
      ['0000FF', '#0000FF'],
      ['abcdef', '#abcdef'],
      ['ABCDEF', '#ABCDEF'],
      ['red', 'red'],
      ['Red', 'Red'],
      ['AQUA', 'AQUA'],
    ];
    for (const [input, canonical] of accepts) {
      expect(parseColorValue(input), input).toEqual({ ok: true, color: canonical });
    }
  });

  it('rejects all 11 illegal color forms', () => {
    const rejects = [
      '#12', '#12345', '#1234567', '#123456789', '#ggg', '#',
      '12', '12ab', 'blue red', 'red!', '',
    ];
    for (const input of rejects) {
      expect(parseColorValue(input).ok, JSON.stringify(input)).toBe(false);
    }
  });
});

describe('5-P6 颜色命令解析（parse）', () => {
  it('parses each command to the correct node shape', () => {
    const tc = mustParse('\\textcolor{blue}{F}').root.children[0] as FormulaColorNode;
    expect(tc).toMatchObject({ type: 'color', command: 'textcolor', color: 'blue' });
    expect(tc.body.children).toHaveLength(1);

    const c = mustParse('\\color{red}F').root.children[0] as FormulaColorNode;
    expect(c).toMatchObject({ type: 'color', command: 'color', color: 'red' });
    expect(c.body.children).toHaveLength(1);

    const cb = mustParse('\\colorbox{red}{Black}').root.children[0] as FormulaColorBoxNode;
    expect(cb).toMatchObject({ type: 'colorBox', background: 'red' });
    expect(cb.border).toBeUndefined();
    expect(cb.body.children).toHaveLength(5); // B l a c k

    const fc = mustParse('\\fcolorbox{red}{aqua}{A}').root.children[0] as FormulaColorBoxNode;
    expect(fc).toMatchObject({ type: 'colorBox', background: 'aqua', border: 'red' });
  });

  it('reports invalid-color at the first character of the color argument', () => {
    const cases: Array<[string, number]> = [
      ['\\textcolor{#12}{x}', 11],
      ['\\textcolor{blue red}{x}', 11],
      ['\\color{#12345}x', 7],
      ['\\color{12}x', 7],
      ['\\colorbox{#12}{x}', 10],
      ['\\fcolorbox{#12}{red}{x}', 11],
      ['\\fcolorbox{red}{#12}{x}', 16],
    ];
    for (const [source, position] of cases) {
      const diagnostic = mustFail(source);
      expect(diagnostic.type, source).toBe('invalid-color');
      expect(diagnostic.position, source).toBe(position);
    }
  });

  it('accepts ! in the math body of textcolor and still rejects nested commands in colorbox', () => {
    expect(mustParse('\\textcolor{red}{a!b}').root.children[0]).toMatchObject({
      type: 'color',
      body: { children: [{ value: 'a' }, { type: 'symbol', value: '!' }, { value: 'b' }] },
    });
    expect(mustFail('\\colorbox{red}{\\textbf{x}}')).toMatchObject({ type: 'unsupported-command', position: 15 });
  });

  it('accepts an unknown named color (render-time limitation, not a diagnostic)', () => {
    const node = mustParse('\\textcolor{notacolor}{x}').root.children[0] as FormulaColorNode;
    expect(node.color).toBe('notacolor');
  });
});

describe('5-P6 颜色序列化（serialize 往返规范形）', () => {
  it('preserves command, color and body spelling for textcolor/colorbox/fcolorbox', () => {
    expect(serializeFormulaDoc(mustParse('\\textcolor{#0000FF}{x}'))).toBe('\\textcolor{#0000FF}{x}');
    expect(serializeFormulaDoc(mustParse('\\textcolor{Red}{x}'))).toBe('\\textcolor{Red}{x}');
    expect(serializeFormulaDoc(mustParse('\\color{#0000FF}x'))).toBe('\\color{#0000FF}x');
    expect(serializeFormulaDoc(mustParse('\\colorbox{red}{Black on red}'))).toBe('\\colorbox{red}{Black on red}');
    expect(serializeFormulaDoc(mustParse('\\fcolorbox{red}{aqua}{A}'))).toBe('\\fcolorbox{red}{aqua}{A}');
  });

  it('normalizes bare 6-digit hex to # prefix only, preserving case', () => {
    expect(serializeFormulaDoc(mustParse('\\color{0000FF}x'))).toBe('\\color{#0000FF}x');
    expect(serializeFormulaDoc(mustParse('\\color{abcdef}x'))).toBe('\\color{#abcdef}x');
  });

  it('serializes \\color row-end without braces and with braces when followed by a sibling', () => {
    // 行末元素：body 裸出（c 后紧邻 body，} 自定界）。
    expect(serializeFormulaDoc(mustParse('\\color{red}x'))).toBe('\\color{red}x');
    // 有后随同级：花括号限定作用域。
    expect(serializeFormulaDoc(mustParse('{\\color{red}x}y'))).toBe('{\\color{red}x}y');
    // 嵌套 switch color：后色赢（后色体嵌套于前色体内）。
    expect(serializeFormulaDoc(mustParse('\\color{red}a\\color{blue}b'))).toBe('\\color{red}a\\color{blue}b');
  });

  it('does not fold \\textcolor into \\color or \\colorbox into \\fcolorbox', () => {
    expect(serializeFormulaDoc(mustParse('\\textcolor{red}{x}'))).toBe('\\textcolor{red}{x}');
    expect(serializeFormulaDoc(mustParse('\\colorbox{red}{x}'))).toBe('\\colorbox{red}{x}');
  });

  it('folds whitespace in colorbox body (text-mode semantics)', () => {
    expect(serializeFormulaDoc(mustParse('\\colorbox{red}{Black  on  red}'))).toBe('\\colorbox{red}{Black on red}');
    expect(serializeFormulaDoc(mustParse('\\colorbox{red}{ ab }'))).toBe('\\colorbox{red}{ab}');
  });
});

describe('5-P6 文本模式交互', () => {
  it('allows \\textcolor to wrap a text node (ruling 4)', () => {
    expect(serializeFormulaDoc(mustParse('\\textcolor{red}{\\text{x y}}'))).toBe('\\textcolor{red}{\\text{x y}}');
  });

  it('lays colorbox body as upright serif text (not math italic)', () => {
    const box = firstBox('\\colorbox{red}{A}');
    const [glyph] = box?.children?.[0]?.children ?? [];
    expect(glyph?.kind).toBe('symbol');
    expect(glyph?.fontStyle).toBe('normal');
    expect(glyph?.fontFamily).toBe(FORMULA_FONT_FAMILY);
  });
});

describe('5-P6 间距类（\color 透传 / 其余 Ord）', () => {
  it('passes through the body boundary class for \\color (revised ruling 6)', () => {
    const group = mustParse('{\\color{red}2+}').root.children[0];
    expect(group.type).toBe('group');
    const color = (group as { body: { children: FormulaColorNode[] } }).body.children[0];
    expect(color.type).toBe('color');
    expect(leftMathClassOfNode(color)).toBe('ord');   // 首元素 2 = ord
    expect(rightMathClassOfNode(color)).toBe('bin');  // 末元素 + = bin
  });

  it('keeps \\textcolor and \\colorbox as Ord atoms', () => {
    expect(mathClassOfNode(mustParse('\\textcolor{red}{2}').root.children[0])).toBe('ord');
    expect(leftMathClassOfNode(mustParse('\\textcolor{red}{2}').root.children[0])).toBe('ord');
    expect(rightMathClassOfNode(mustParse('\\textcolor{red}{2}').root.children[0])).toBe('ord');
    expect(mathClassOfNode(mustParse('\\colorbox{red}{x}').root.children[0])).toBe('ord');
    expect(mathClassOfNode(mustParse('\\fcolorbox{red}{aqua}{A}').root.children[0])).toBe('ord');
  });

  it('lays \\color{red} 2 + 3 with spacing identical to 2 + 3', () => {
    expect(symbolPositions('\\color{red} 2 + 3')).toEqual(symbolPositions('2 + 3'));
  });
});

describe('5-P6 渲染管道（layout 几何与元数据）', () => {
  it('records fill on color box and background/border on colorBox box', () => {
    const color = firstBox('\\textcolor{blue}{F=ma}');
    expect(color?.kind).toBe('color');
    expect(color?.fill).toBe('blue');

    const cb = firstBox('\\colorbox{red}{x}');
    expect(cb?.kind).toBe('colorBox');
    expect(cb?.background).toBe('red');
    expect(cb?.border).toBeUndefined();

    const fc = firstBox('\\fcolorbox{red}{aqua}{A}');
    expect(fc?.kind).toBe('colorBox');
    expect(fc?.background).toBe('aqua');
    expect(fc?.border?.color).toBe('red');
    expect(fc?.border?.width).toBeCloseTo(1.28, 2); // fboxrule 0.04em × 32
  });

  it('uses fboxsep 0.3em (colorbox) and fboxsep+fboxrule (fcolorbox) padding', () => {
    const cb = firstBox('\\colorbox{red}{x}');
    const cbContent = cb?.children?.[0];
    expect(cbContent?.x).toBeCloseTo(9.6, 2); // 0.3em × 32
    expect(cbContent?.y).toBeCloseTo(9.6, 2);
    expect(cb?.width).toBeCloseTo((cbContent?.width ?? 0) + 19.2, 2);

    const fc = firstBox('\\fcolorbox{red}{aqua}{A}');
    const fcContent = fc?.children?.[0];
    expect(fcContent?.x).toBeCloseTo(10.88, 2); // (0.3 + 0.04)em × 32
    expect(fcContent?.y).toBeCloseTo(10.88, 2);
  });

  it('does not add width for a color wrapper (width same as uncolored body)', () => {
    const colored = firstBox('\\textcolor{blue}{F=ma}');
    const plain = layoutFormula(mustParse('F=ma'), metrics).root;
    expect(colored?.width).toBeCloseTo(plain.width, 2);
  });
});

describe('5-P6 F1 粘贴守卫（不变项）', () => {
  it('rejects a color command pasted into a text slot (F1 guard unchanged)', () => {
    const session = createKernelSession();
    expect(session.loadLatex('\\text{a}')).toEqual({ ok: true });
    const contentId = (session.getDoc().root.children[0] as FormulaTextNode).content.id;
    session.setCaret(contentId, 1);
    expect(session.pasteLatex('\\textcolor{red}{x}')).toEqual({
      ok: false,
      diagnostics: [{ type: 'invalid-character', position: 0, message: 'cannot paste this content in text mode' }],
    });
    expect(session.save()).toEqual({ ok: true, latex: '\\text{a}' });
  });

  it('accepts a color command as a normal math-mode paste creating a color node', () => {
    const session = createKernelSession();
    expect(session.loadLatex('x')).toEqual({ ok: true });
    session.setCaret(session.getDoc().root.id, 1);
    expect(session.pasteLatex('\\textcolor{red}{y}')).toEqual({ ok: true });
    expect(session.save()).toEqual({ ok: true, latex: 'x\\textcolor{red}{y}' });
  });

  it('reports an empty colorbox body as an incomplete save target', () => {
    const session = createKernelSession();
    expect(session.loadLatex('\\colorbox{red}{}')).toEqual({ ok: true });
    const result = session.save();
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.reason).toBe('incomplete');
    }
  });
});