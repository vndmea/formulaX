import type { FormulaDelimiter, FormulaNode } from '../../types';
import { createNodeId } from '../../ids';
import { ParseError } from './cursor';
import { getDelimiter } from '../../delimiters';
import type { DelimiterCommand, ParseReaders, ParseState } from './context';

export function createDelimiterReaders(
  state: ParseState,
  readers: () => Pick<ParseReaders, 'parseRow' | 'readCommandName' | 'skipWhitespace'>,
) {
  const { src } = state;

  function parseDelimiterAtom(command: DelimiterCommand, start: number): FormulaNode {
    switch (command) {
      case 'left': {
        // 5-I11：左右定界符独立读取（KaTeX checkDelimiter 同口径），允许
        // `\left( … \right]` 这类不配对组合；节点显式存 close。
        const open = readDelimiterToken('\\left', true);
        // T5-B1：深度在**读完合法左定界符之后**才增（`\left` 缺参不泄漏深度，
        // 对齐 KaTeX delimsizing.ts:190-197）；`\right` 实参读完再减，
        // try/finally 保证异常路径（未闭合/坏实参）不泄漏深度。
        state.leftRightDepth += 1;
        try {
          const body = readers().parseRow(['\\right']);
          // parseRow 消费 `\right` 后停在定界符实参前；EOF 已在 parseRow 报未闭合。
          const close = readDelimiterToken('\\right', true);
          return { type: 'delimiters', id: createNodeId('delimiters'), open, close, stretchy: true, body };
        } finally {
          state.leftRightDepth -= 1;
        }
      }
      case 'right':
        throw new ParseError('unexpected-close', start, 'unexpected \\right');
      case 'middle': {
        // T5-B1：`\middle` 只在未闭合的 `\left` 内合法（KaTeX 同口径）；
        // 裸用沿用 `unexpected-close`，位置为命令起点。
        if (state.leftRightDepth === 0) {
          throw new ParseError('unexpected-close', start, '\\middle without preceding \\left');
        }
        return { type: 'middle', id: createNodeId('middle'), delimiter: readDelimiterToken('\\middle', true) };
      }
    }
  }


  /** 读取一个定界符实参（`\left`/`\right`/`\big*` 后）：字面字符或定界符命令。
 *  `requireSizeable` 对齐 KaTeX `checkDelimiter`：只有 `delimiters` 集合内的
 *  32 条可伸缩定界符可作为 `\left`/`\right`/`\big*` 实参。 */
  function readDelimiterToken(context: string, requireSizeable = false): FormulaDelimiter {
    readers().skipWhitespace();
    const start = state.cursor;
    const token = src[state.cursor];
    let spelling: FormulaDelimiter | undefined;
    if (
      token === '(' ||
      token === '[' ||
      token === ')' ||
      token === ']' ||
      token === '|' ||
      token === '<' ||
      token === '>' ||
      token === '/' ||
      token === '.'
    ) {
      state.cursor += 1;
      spelling = token as FormulaDelimiter;
    } else if (token === '\\') {
      const name = readers().readCommandName();
      const candidate = ('\\' + name) as FormulaDelimiter;
      if (getDelimiter(candidate)) {
        spelling = candidate;
      }
    }
    const entry = spelling === undefined ? undefined : getDelimiter(spelling);
    if (spelling === undefined || entry === undefined || (requireSizeable && !entry.sizeable)) {
      throw new ParseError('invalid-character', start, 'expected a delimiter after ' + context);
    }
    return spelling;
  }

  return { parseDelimiterAtom, readDelimiterToken };
}
