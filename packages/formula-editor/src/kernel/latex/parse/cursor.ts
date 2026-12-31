import type { FormulaDiagnosticType } from '../../types';
import type { ParseState } from './context';

export class ParseError extends Error {
  constructor(
    readonly type: FormulaDiagnosticType,
    readonly position: number,
    message: string,
  ) {
    super(message);
  }
}

export const LETTER = /^[A-Za-z]$/;

export const WHITESPACE = /\s/;

export const DIGIT = /^[0-9]$/;

export const TEXT_CONTROL_WORD = /^\\([A-Za-z]+)[ \t\r\n]*/;

export function createCursorReaders(state: ParseState) {
  const { posMap, stretchMap, src } = state;


  /** 查 \begin（展开后 text 坐标）对应的 \arraystretch：经 posMap 回源坐标查 stretchMap。 */
  function readArraystretch(beginStart: number): number | undefined {
    const sourcePos = posMap[beginStart];
    return sourcePos !== undefined ? stretchMap.get(sourcePos) : undefined;
  }

  function skipWhitespace(): void {
    while (state.cursor < src.length && WHITESPACE.test(src[state.cursor])) {
      state.cursor += 1;
    }
  }

  function matches(end: string): boolean {
    return src.startsWith(end, state.cursor)
      && (!end.startsWith('\\') || !LETTER.test(end.at(-1) ?? '') || !LETTER.test(src[state.cursor + end.length] ?? ''));
  }


  /**
   * 解析一行内容。stops 为该层的停止记号（如 '}'、'&'、'\end'）；
   * consume=false 时不消费停止记号（环境单元格由外层判定记号类型）；
   * eofReturns=true 时到达输入末尾直接返回（未闭合环境由外层报诊断）。
   * 行分隔记号 '\\' 特殊：其后跟任意字符（含字母）都属于记号本身，
   * 不能套用 matches 对 \end 的字母护栏。
   */
  function matchStop(token: string): boolean {
    if (token === '\\\\') return src.startsWith(token, state.cursor);
    if (state.cdRowDepth > 0 && (token === '\\cr' || token === '\\end') && src.startsWith(token, state.cursor)
      && tokenSeam(state.cursor + token.length)) return true;
    return matches(token);
  }

  function tokenSeam(offset: number): boolean {
    return offset > 0 && offset < src.length && posMap[offset] !== posMap[offset - 1] + 1;
  }


  /** 读取 {\name} 形式的组名（环境名）。 */
  function readGroupName(): string {
    skipWhitespace();
    if (src[state.cursor] !== '{') {
      throw new ParseError('unclosed-group', state.cursor, 'expected a braced group');
    }
    state.cursor += 1;
    const start = state.cursor;
    while (state.cursor < src.length && src[state.cursor] !== '}') {
      state.cursor += 1;
    }
    if (state.cursor === src.length) {
      throw new ParseError('unclosed-group', state.cursor, 'expected } to close the group');
    }
    state.cursor += 1;
    return src.slice(start, state.cursor - 1);
  }

  function readCommandName(): string {
    state.cursor += 1;
    const start = state.cursor;
    if (state.cursor < src.length && !LETTER.test(src[state.cursor])) {
      state.cursor += 1;
    } else {
      while (state.cursor < src.length && LETTER.test(src[state.cursor])) {
        if (state.cursor > start && src[state.cursor] === state.cdLabelDelimiter && tokenSeam(state.cursor)) break;
        state.cursor += 1;
      }
    }
    return src.slice(start, state.cursor);
  }

  return {
    readArraystretch,
    skipWhitespace,
    matches,
    matchStop,
    tokenSeam,
    readGroupName,
    readCommandName,
  };
}
