import { describe, expect, it } from 'vitest';
import { parseLatex, serializeFormulaDoc } from '../src/index';
import type { FormulaDoc } from '../src/index';

/**
 * d1 修复回归（glm 派单 e975b382）：序列化分隔空格规则。
 *
 * 单一规则：serializeRow 中，某个节点序列化输出的尾段是控制字（\ + 连续字母）、
 * 且后继节点输出的首字符是 ASCII 字母时，两节点之间补一个空格，避免粘连成未知
 * 命令（\quadb、\timesb、\limitsx、\alphax 等）。此规则替代原「仅函数表节点
 * （\sin）后继字母」特例，统一覆盖：spacing 节点、带命令 symbol、operator 命令、
 * operator 的 \limits/\nolimits 后缀、后继 scripts 的裸字母基座。
 *
 * 不变量：后接数字/反斜杠/{/^/_/标点时不加；\operatorname{...} 以 } 自界定不加；
 * 行尾不加；函数表输出不变（\sin x 有空格、\sin 2 无）。
 */

function mustParse(source: string): FormulaDoc {
  const result = parseLatex(source);
  if (!result.ok) {
    throw new Error('expected parse to succeed: ' + JSON.stringify(result.diagnostics));
  }
  return result.doc;
}

/** 解析 → 保存 → 重解析 → 再保存，断言首存结果与期望一致且二次保存为不动点。 */
function roundtripsStably(source: string, expectedSaved: string): void {
  const saved = serializeFormulaDoc(mustParse(source));
  expect(saved).toBe(expectedSaved);
  expect(serializeFormulaDoc(mustParse(saved))).toBe(saved);
}

describe('d1 fix: serialize control-word separation', () => {
  it('separates spacing commands from a following letter', () => {
    roundtripsStably('a\\quad b', 'a\\quad b');
    roundtripsStably('a\\qquad b', 'a\\qquad b');
    roundtripsStably('a\\enspace b', 'a\\enspace b');
  });

  it('separates command symbols from a following letter', () => {
    roundtripsStably('a\\times b', 'a\\times b');
    roundtripsStably('a\\alpha b', 'a\\alpha b');
  });

  it('separates \\limits/\\nolimits suffix from a following letter', () => {
    roundtripsStably('\\int\\limits x', '\\int\\limits x');
    roundtripsStably('\\sum\\nolimits x', '\\sum\\nolimits x');
  });

  it('separates a bare-letter scripts base from a preceding control word', () => {
    roundtripsStably('\\alpha x^2', '\\alpha x^{2}');
  });

  it('adds no space before digits, backslash or punctuation', () => {
    expect(serializeFormulaDoc(mustParse('a\\times 2'))).toBe('a\\times2');
    expect(serializeFormulaDoc(mustParse('\\quad\\times'))).toBe('\\quad\\times');
  });

  it('keeps \\operatorname self-delimited with no inserted space', () => {
    expect(serializeFormulaDoc(mustParse('\\operatorname{f}x'))).toBe('\\operatorname{f}x');
  });

  it('adds no space at row end', () => {
    expect(serializeFormulaDoc(mustParse('a\\quad'))).toBe('a\\quad');
  });
});