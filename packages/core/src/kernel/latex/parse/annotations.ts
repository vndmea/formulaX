import type { FormulaNode, FormulaOverUnderNode, FormulaRow } from '../../types';
import { readColorParameter, readRule, readVerbatim } from './decor';
import { createNodeId } from '../../ids';
import type { FormulaOverUnderEntry } from '../../accents';
import { readUnderbar } from './text';
import { ParseError } from './cursor';
import { createRow } from '../../nodes';
import type { DecorationCommand, ParseReaders, ParseState } from './context';

export function createAnnotationReaders(
  state: ParseState,
  readers: () => Pick<
    ParseReaders,
    | 'parseArgument'
    | 'parseRequiredArgument'
    | 'parseRow'
    | 'parseTextContent'
    | 'readInlineMath'
    | 'skipWhitespace'
  >,
) {
  const { src } = state;

  function parseDecorationCommand(
    command: DecorationCommand,
    stops: readonly string[],
    implicitStops: readonly string[],
  ): FormulaNode {
    switch (command) {
      case 'rule': {
        const rule = readRule(src, state.cursor);
        state.cursor = rule.end;
        return rule.node;
      }
      case 'verb': {
        const { node, end } = readVerbatim(src, state.cursor);
        state.cursor = end;
        return node;
      }
      case 'textcolor': {
        // 裁定 2/3：显式体为数学模式行槽（\textcolor{color}{body}）；节点按 Ord。
        const color = readColorParam();
        return { type: 'color', id: createNodeId('color'), command: 'textcolor', color, body: readers().parseArgument(stops) };
      }
      case 'color': {
        // 裁定 2/3：隐式体到当前组边界（stops）；节点按间距类透传（见 spacing.ts）。
        // 体不消费停止记号（consume:false）——`}`/`&`/`\end`/`\\` 归外层解析器所有；
        // 到达 EOF 时返回（eofReturns:true）由外层判定未闭合组/环境。
        const color = readColorParam();
        return { type: 'color', id: createNodeId('color'), command: 'color', color, body: readers().parseRow(implicitStops, { consume: false, eofReturns: true, stopAtInfix: true }) };
      }
      case 'colorbox': {
        // 裁定 4：体 = 文本模式行（KaTeX hbox 同口径）。
        const background = readColorParam();
        return { type: 'colorBox', id: createNodeId('colorBox'), background, body: readers().parseTextContent() };
      }
      case 'fcolorbox': {
        // 裁定 4/5：首颜色参数为边框色，次为背景色；体 = 文本模式行。
        const border = readColorParam();
        const background = readColorParam();
        return { type: 'colorBox', id: createNodeId('colorBox'), background, border, body: readers().parseTextContent() };
      }
    }
  }


  /**
   * 读取 {\colorvalue} 形式的颜色参数并校验（parseColorGroup 同口径）。
   * 非法颜色串 → invalid-color 诊断，位置 = 颜色参数首字符（0 基 token 起点，
   * 即组内颜色串的首字符，与 F1 的字符级索引口径并存）。
   */
  function readColorParam(): string {
    const { color, end } = readColorParameter(src, state.cursor);
    state.cursor = end;
    return color;
  }


  /**
   * over/under 族解析（decoration 特记法）：
   *  - line（overline/underline）：仅 base 槽，self-delimiting。
   *  - brace（overbrace/underbrace）：base 槽 + 可选注记槽，注记按方向 ^/_ 前缀，
   *    缺省时合法（注记槽空）。
   *  - stack（overset/underset）：注记槽前置且必填，随后 base 槽。
   */
  function parseOverUnder(entry: FormulaOverUnderEntry, stops: readonly string[]): FormulaNode {
    const { command, kind } = entry;
    if (entry.decoration === 'underbar') {
      const result = readUnderbar(src, state.cursor, 'latex', readers().readInlineMath);
      state.cursor = result.end;
      return result.node;
    }
    if (entry.decoration === 'bracket') return parseBracket(entry, stops);
    if (kind === 'line') {
      const base = entry.decoration ? readers().parseRequiredArgument(stops) : readers().parseArgument(stops);
      return { type: 'overunder', id: createNodeId('overunder'), command, base };
    }
    if (kind === 'brace') {
      const base = readers().parseArgument(stops);
      readers().skipWhitespace();
      if (src[state.cursor] === (entry.above ? '^' : '_')) {
        state.cursor += 1;
        return {
          type: 'overunder',
          id: createNodeId('overunder'),
          command,
          base,
          note: readers().parseArgument(stops),
        };
      }
      return { type: 'overunder', id: createNodeId('overunder'), command, base };
    }
    const read = command === 'stackrel' ? readers().parseRequiredArgument : readers().parseArgument;
    const note = read(stops);
    const base = read(stops);
    return { type: 'overunder', id: createNodeId('overunder'), command, note, base };
  }

  function parseBracket(entry: FormulaOverUnderEntry, stops: readonly string[]): FormulaNode {
    readers().skipWhitespace();
    if (src[state.cursor] === '[') {
      throw new ParseError('invalid-character', state.cursor, 'a bracket decoration has no optional arguments');
    }
    const base = readers().parseRequiredArgument(stops);
    const bracket: FormulaOverUnderNode = { type: 'overunder', id: createNodeId('overunder'), command: entry.command, base };
    const noteToken = entry.above ? '^' : '_';
    let opposite: FormulaRow | undefined;
    for (;;) {
      readers().skipWhitespace();
      const token = src[state.cursor];
      if (token !== '^' && token !== '_') break;
      const position = state.cursor++;
      const isNote = token === noteToken;
      if (isNote ? bracket.note : opposite) {
        throw new ParseError('duplicate-script', position, 'the bracket already has this script');
      }
      const script = readers().parseRequiredArgument(stops);
      if (isNote) bracket.note = script;
      else opposite = script;
    }
    if (!opposite) return bracket;
    return {
      type: 'scripts',
      id: createNodeId('scripts'),
      base: createRow([bracket]),
      ...(entry.above ? { sub: opposite } : { sup: opposite }),
    };
  }

  return { parseDecorationCommand, parseOverUnder };
}
