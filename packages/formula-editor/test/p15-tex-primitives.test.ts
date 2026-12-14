// 5-I15（P15）TeX 编程原语验收测试：\begingroup/\endgroup、\expandafter、\noexpand、\mathchoice。
// 机制见 docs/refactor/dispatch/P15-tex-primitives-dispatch.md §2（M1–M4）与 §5（L1–L4）。
// 诊断 type + position 均为源坐标（gullet 展开阶段的诊断不经 posMap）。
import { describe, expect, it } from 'vitest';
import { parseLatex, serializeFormulaDoc } from '../src/index';
import type { FormulaDoc } from '../src/index';
import { expandLatex } from '../src/kernel/latex/gullet';
import { ACCENTS, OVERUNDER_COMMANDS } from '../src/kernel/accents';
import { FONT_COMMANDS, PMB_COMMAND } from '../src/kernel/font';
import { TEXT_COMMANDS } from '../src/kernel/text';
import { SPACING_COMMANDS } from '../src/kernel/spacing';
import { BIG_OPERATORS, FUNCTION_ATOMS } from '../src/kernel/symbols';

function mustParse(source: string): FormulaDoc {
  const result = parseLatex(source);
  if (!result.ok) {
    throw new Error('expected parse to succeed: ' + JSON.stringify(result.diagnostics));
  }
  return result.doc;
}

function parseText(source: string): string {
  return serializeFormulaDoc(mustParse(source));
}

function mustFail(source: string): { type: string; position: number } {
  const result = parseLatex(source);
  if (result.ok) {
    throw new Error('expected parse to fail: ' + source);
  }
  return { type: result.diagnostics[0].type, position: result.diagnostics[0].position };
}

describe('5-I15 M1：\\begingroup / \\endgroup 作用域', () => {
  it('组内 \\def 在 \\endgroup 前可见', () => {
    expect(parseText('\\begingroup\\def\\x{1}\\x\\endgroup')).toBe('1');
  });

  it('\\endgroup 关闭作用域后 \\x 不可见（unsupported-command @ 源位置）', () => {
    expect(mustFail('\\begingroup\\def\\x{1}\\endgroup\\x')).toEqual({ type: 'unsupported-command', position: 29 });
  });

  it('本地重定义在 \\endgroup 后回退到外层定义', () => {
    expect(parseText('\\def\\x{1}\\begingroup\\def\\x{2}\\endgroup\\x')).toBe('1');
  });

  it('嵌套 \\begingroup 逐层遮蔽与回退', () => {
    expect(parseText('\\begingroup\\def\\x{1}\\begingroup\\def\\x{2}\\x\\endgroup\\x\\endgroup')).toBe('21');
  });

  it('与 \\begin…\\end 环境体共用作用域栈', () => {
    expect(parseText('\\begingroup\\begin{matrix}1\\end{matrix}\\endgroup')).toBe('\\begin{matrix}1\\end{matrix}');
  });

  it('裸 \\endgroup 报 unexpected-close @ 自身位置', () => {
    expect(mustFail('\\endgroup')).toEqual({ type: 'unexpected-close', position: 0 });
  });

  it('花括号组内的 \\endgroup 为交叉关闭：unexpected-close @ \\endgroup', () => {
    expect(mustFail('{\\endgroup}')).toEqual({ type: 'unexpected-close', position: 1 });
  });

  it('环境体内 \\endgroup 为交叉关闭：unexpected-close @ \\endgroup', () => {
    expect(mustFail('\\begin{matrix}\\endgroup\\end{matrix}')).toEqual({ type: 'unexpected-close', position: 14 });
  });

  it('EOF 未闭合 \\begingroup 报 unclosed-group @ EOF', () => {
    expect(mustFail('\\begingroup a')).toEqual({ type: 'unclosed-group', position: 13 });
  });

  it('两条原语零输出：不进入序列化文本', () => {
    expect(parseText('a\\begingroup\\endgroup b')).toBe('ab');
  });
});

describe('5-I15 M2：\\expandafter 一次展开重注入', () => {
  it('A、B 均为零参用户宏：先展开 B、再处理 A', () => {
    expect(parseText('\\def\\a{1}\\def\\b{2}\\expandafter\\a\\b')).toBe('12');
  });

  it('B 为预定义宏：展开体按 B 的调用位置重定位后注入', () => {
    expect(parseText('\\def\\a{1}\\expandafter\\a\\R')).toBe('1\\mathbb{R}');
  });

  it('B 非宏：原样注入（不变）', () => {
    expect(parseText('\\expandafter x y')).toBe('xy');
  });

  it('缺 A 报 invalid-macro-definition @ EOF', () => {
    expect(mustFail('\\expandafter')).toEqual({ type: 'invalid-macro-definition', position: 12 });
  });

  it('缺 B 报 invalid-macro-definition @ EOF', () => {
    expect(mustFail('\\expandafter\\a')).toEqual({ type: 'invalid-macro-definition', position: 14 });
  });
});

describe('5-I15 M3：\\noexpand 抑制一次展开', () => {
  it('\\edef 体内 \\noexpand 原样存回，调用期按新定义展开', () => {
    expect(parseText('\\def\\a{1}\\edef\\x{\\noexpand\\a}\\def\\a{2}\\x')).toBe('2');
  });

  it('对照：\\edef 体内不抑制则定义期冻结为旧值', () => {
    expect(parseText('\\def\\a{1}\\edef\\y{\\a}\\def\\a{2}\\y')).toBe('1');
  });

  it('顶层 \\noexpand + 可展开命令：零宽消费', () => {
    expect(parseText('\\def\\a{1}\\noexpand\\a')).toBe('');
  });

  it('顶层 \\noexpand + 不可展开 token：原样直出', () => {
    expect(parseText('\\noexpand x')).toBe('x');
  });

  it('\\noexpand 后无 token 报 invalid-macro-definition @ EOF', () => {
    expect(mustFail('\\noexpand')).toEqual({ type: 'invalid-macro-definition', position: 9 });
  });
});

describe('5-I15 M4：\\mathchoice 恒取 D 支', () => {
  it('四组齐全：取第一组（D）', () => {
    expect(parseText('\\mathchoice{a}{b}{c}{d}')).toBe('a');
  });

  it('D 支内容进入解析（\\frac）', () => {
    expect(parseText('\\mathchoice{\\frac{1}{2}}{b}{c}{d}')).toBe('\\frac{1}{2}');
  });

  it('缺组报 unclosed-group @ EOF', () => {
    expect(mustFail('\\mathchoice{a}{b}{c}')).toEqual({ type: 'unclosed-group', position: 20 });
  });

  it('组位置不是花括号报 invalid-macro-definition @ 该 token', () => {
    expect(mustFail('\\mathchoice a{b}{c}{d}')).toEqual({ type: 'invalid-macro-definition', position: 12 });
  });

  it('后续文本正常续接', () => {
    expect(parseText('\\mathchoice{a}{b}{c}{d}e')).toBe('ae');
  });

  it('D 支内的宏按正常展开语义展开', () => {
    expect(parseText('\\def\\a{1}\\mathchoice{\\a}{b}{c}{d}')).toBe('1');
  });

  it('D 支可含作用域原语（与 M1 组合）', () => {
    expect(parseText('\\mathchoice{\\begingroup\\def\\z{9}\\z\\endgroup}{b}{c}{d}')).toBe('9');
  });

  it('其余三组纯跳过、无副作用（组内 \\def 不生效）', () => {
    expect(parseText('\\def\\a{1}\\mathchoice{a}{\\def\\a{2}}{c}{d}\\a')).toBe('a1');
  });
});

describe('5-Q15 D1 回归：`}`/`\\end` 不得静默关闭 `\\begingroup`', () => {
  it('花括号组结束遇未闭合 \\begingroup：unexpected-close @ `}`', () => {
    expect(mustFail('{\\begingroup x}')).toEqual({ type: 'unexpected-close', position: 14 });
  });

  it('空组同样报错', () => {
    expect(mustFail('{\\begingroup}')).toEqual({ type: 'unexpected-close', position: 12 });
  });

  it('环境结束遇未闭合 \\begingroup：unexpected-close @ `\\end`', () => {
    expect(mustFail('\\begin{matrix}\\begingroup 1\\end{matrix}')).toEqual({
      type: 'unexpected-close',
      position: 27,
    });
  });

  it('对照：组内正常闭合 \\begingroup…\\endgroup 通过', () => {
    expect(parseText('{\\begingroup x\\endgroup}')).toBe('{x}');
  });
});

describe('5-Q15 D2 回归：`\\mathchoice` D 支是独立组（赋值不外泄）', () => {
  it('D 支内 \\def 在 D 支结束后不可见', () => {
    expect(mustFail('\\mathchoice{\\def\\a{2}}{}{}{}\\a')).toEqual({ type: 'unsupported-command', position: 28 });
  });

  it('外层同名宏不被 D 支覆盖', () => {
    expect(parseText('\\def\\a{1}\\mathchoice{\\def\\a{2}}{}{}{}\\a')).toBe('1');
  });

  it('对照：D 支显式再包一层花括号同样隔离', () => {
    expect(mustFail('\\mathchoice{{\\def\\a{2}}}{}{}{}\\a')).toEqual({ type: 'unsupported-command', position: 30 });
  });

  it('D 支未闭合 \\begingroup 在 D 支组结束时被报出', () => {
    expect(mustFail('\\mathchoice{\\begingroup x}{}{}{}')).toEqual({ type: 'unexpected-close', position: 25 });
  });
});

describe('5-Q15 D3 回归：`\\noexpand` 判据对齐 KaTeX isExpandable', () => {
  it('`\\mathchoice` 是 primitive：不被消费，照常取 D 支', () => {
    expect(parseText('\\noexpand\\mathchoice{a}{b}{c}{d}')).toBe('a');
  });

  it('分式族/根式/字体/重音/间距/函数名 属可展开：零宽消费后只剩实参', () => {
    expect(parseText('\\noexpand\\frac{1}{2}')).toBe('{1}{2}');
    expect(parseText('\\noexpand\\sqrt{2}')).toBe('{2}');
    expect(parseText('\\noexpand\\mathbb{R}')).toBe('{R}');
    expect(parseText('\\noexpand\\hat{x}')).toBe('{x}');
    expect(parseText('\\noexpand\\quad x')).toBe('x');
    expect(parseText('\\noexpand\\sin x')).toBe('x');
  });

  it('符号与 `\\left` 属不可展开：原样保留', () => {
    expect(parseText('\\noexpand\\alpha')).toBe('\\alpha');
    expect(parseText('\\noexpand\\left(x\\right)')).toBe('\\left(x\\right)');
  });

  it('未定义命令不被消费，交解析层报 unsupported-command', () => {
    expect(mustFail('\\noexpand\\foo')).toEqual({ type: 'unsupported-command', position: 9 });
  });

  it('L6 偏差：尺寸定界符不消费（配对组语义）', () => {
    expect(parseText('\\noexpand\\bigl(x\\bigr)')).toBe('\\bigl(x\\bigr)');
    expect(parseText('\\noexpand\\Bigl(x\\Bigr)')).toBe('\\Bigl(x\\Bigr)');
    expect(parseText('\\noexpand\\biggl(x\\biggr)')).toBe('\\biggl(x\\biggr)');
    expect(parseText('\\noexpand\\Biggl(x\\Biggr)')).toBe('\\Biggl(x\\Biggr)');
  });
});

describe('5-I15 位置映射：注入 token 保留源坐标', () => {
  it('\\expandafter 注入的 A 与 B 展开体指向各自源位置', () => {
    const result = expandLatex('\\def\\a{1}\\expandafter\\a x');
    expect(result.ok).toBe(true);
    if (!result.ok) {
      return;
    }
    expect(result.text).toBe('1x');
    // '1' 来自 \a 定义体（源位置 7），'x' 为直通（源位置 24）。
    expect(result.posMap).toEqual([7, 24]);
  });

  it('\\mathchoice 取出的 D 支内容保留源坐标', () => {
    const result = expandLatex('\\mathchoice{\\frac{1}{2}}{b}{c}{d}');
    expect(result.ok).toBe(true);
    if (!result.ok) {
      return;
    }
    expect(result.text).toBe('\\frac{1}{2}');
    expect(result.posMap).toEqual([12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22]);
  });
});

describe('5-Q15 N1 加固：组类型冲突防御性诊断', () => {
  it('`}` 遇环境栈顶报 unexpected-close @ `}`', () => {
    expect(mustFail('\\begin{matrix}}\\end{matrix}')).toEqual({ type: 'unexpected-close', position: 14 });
  });

  it('`\\end` 遇花括号栈顶报 unexpected-close @ `\\end`', () => {
    expect(mustFail('\\begin{matrix}{1\\end{matrix}')).toEqual({ type: 'unexpected-close', position: 16 });
  });
});

describe('5-Q15 N2 守护：`\\noexpand` 判据覆盖解析层注册表命令', () => {
  const evaluated: string[] = [
    'frac', 'dfrac', 'tfrac', 'sqrt', 'substack', 'operatorname',
    'textcolor', 'color', 'colorbox', 'fcolorbox', PMB_COMMAND,
    ...ACCENTS.map((entry) => entry.command),
    ...OVERUNDER_COMMANDS.map((entry) => entry.command),
    ...FONT_COMMANDS.map((entry) => entry.command),
    ...TEXT_COMMANDS.map((entry) => entry.command),
    ...SPACING_COMMANDS.map((entry) => entry.command),
    ...BIG_OPERATORS.map((entry) => entry.command),
    ...FUNCTION_ATOMS.map((entry) => entry.name),
  ];

  it.each(evaluated)('`\\noexpand\\%s` 被零宽消费', (name) => {
    const result = expandLatex('\\noexpand\\' + name + '{x}{y}');
    expect(result.ok).toBe(true);
    if (!result.ok) {
      return;
    }
    expect(result.text).toBe('{x}{y}');
  });
});

describe('5-Q15 N7 加固：内建宏重定位位置钳制在源长度内', () => {
  it('多码点字形与文本宏的 posMap 不越界', () => {
    for (const source of ['\\coloneq', '\\Colonapprox', '\\LaTeX', '\\KaTeX', '\\R', 'x\\coloneq']) {
      const result = expandLatex(source);
      expect(result.ok).toBe(true);
      if (!result.ok) {
        continue;
      }
      for (const position of result.posMap) {
        expect(position).toBeLessThanOrEqual(source.length);
      }
    }
  });
});
