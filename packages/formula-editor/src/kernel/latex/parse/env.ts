import type {
  FormulaMultilineNode,
  FormulaNode,
  FormulaRow,
  MatrixRowSeparator,
  MultilineEnv,
} from '../../types';
import { DIGIT, ParseError } from './cursor';
import { parseCd } from '../../cd';
import { isMatrixEnv } from '../../matrix-env';
import {
  isCenteredEnv,
  isEquationEnv,
  isMultilineEnv,
  isNumberingEnv,
  isPairsArgEnv,
  isTopLevelOnlyEnv,
} from '../../multiline-env';
import type { NumberingControlCommand, NumberingContext, ParseReaders, ParseState } from './context';
import { createNodeId } from '../../ids';
import { createRow, createSymbol } from '../../nodes';
import { isFormulaTagCharacter } from '../../text';

const ROW_GAP = /^(?:[0-9]+(?:\.[0-9]*)?|\.[0-9]+)em$/;

const MAX_COLUMN_PAIRS = String(Number.MAX_SAFE_INTEGER);

export function createEnvironmentReaders(
  state: ParseState,
  readers: () => Pick<
    ParseReaders,
    | 'matches'
    | 'parseEnvironment'
    | 'parseRow'
    | 'readArraystretch'
    | 'readCommandName'
    | 'readGroupName'
    | 'skipWhitespace'
    | 'tokenSeam'
  >,
) {
  const { src } = state;

  function parseBegin(start: number, topLevel: boolean): FormulaNode {
    const envName = readers().readGroupName();
    if (envName === 'CD') {
      if (state.inlineMathDepth > 0) throw new ParseError('unsupported-command', start, 'CD cannot occur inside text');
      const result = parseCd(src, state.cursor, {
        readRow(offset, boundaries, delimiter) {
          const previousDelimiter = state.cdLabelDelimiter;
          state.cdLabelDelimiter = delimiter;
          state.cdRowDepth += 1;
          state.cursor = offset;
          try {
            const row = readers().parseRow(boundaries, { consume: false, eofReturns: true });
            return { row, end: state.cursor };
          } finally {
            state.cdLabelDelimiter = previousDelimiter;
            state.cdRowDepth -= 1;
          }
        },
        readEnd(offset) {
          state.cursor = offset + '\\end'.length;
          const name = readers().readGroupName();
          return { name, end: state.cursor };
        },
        isTokenBoundary: readers().tokenSeam,
        fail(type, position, message) {
          throw new ParseError(type, position, message);
        },
      });
      state.cursor = result.end;
      return result.node;
    }
    if (isMatrixEnv(envName)) {
      return readers().parseEnvironment(start, envName);
    }
    if (isMultilineEnv(envName)) {
      return parseMultilineEnvironment(start, envName, topLevel);
    }
    throw new ParseError('unsupported-command', start, 'unsupported LaTeX environment ' + envName);
  }

  function parseRootBreak(numbering?: NumberingContext, command?: 'newline'): FormulaNode {
    if (numbering?.tagPosition !== undefined) {
      throw new ParseError('invalid-character', numbering.tagPosition, '\\tag requires a single-line formula');
    }
    if (numbering !== undefined) numbering.hasBreak = true;
    return { type: 'cr', id: createNodeId('cr'), ...(command !== undefined ? { command } : {}) };
  }

  function parseNumberingControl(
    command: NumberingControlCommand,
    start: number,
    topLevel: boolean,
    numbering?: NumberingContext,
  ): FormulaNode {
    switch (command) {
      case 'newline':
        if (!topLevel) {
          throw new ParseError('invalid-character', start, '\\newline is only supported at the formula root');
        }
        readers().skipWhitespace();
        if (src[state.cursor] === '[') {
          throw new ParseError('invalid-character', state.cursor, 'the optional [size] argument is not supported at the formula root');
        }
        skipLeadingBracketShield();
        return parseRootBreak(numbering, 'newline');
      case 'tag': {
        if (numbering === undefined || numbering.hasBreak) {
          throw new ParseError('invalid-character', start, '\\tag requires a numbered environment or a single-line formula');
        }
        if (numbering.tagPosition !== undefined) {
          throw new ParseError('invalid-character', start, 'a row can only have one explicit tag');
        }
        numbering.tagPosition = start;
        readers().skipWhitespace();
        const starred = src[state.cursor] === '*';
        if (starred) state.cursor += 1;
        return { type: 'formulaTag', id: createNodeId('formulaTag'), starred, content: parseFormulaTagContent() };
      }
      case 'nonumber':
      case 'notag':
        if (numbering?.scope !== 'environment') {
          throw new ParseError('invalid-character', start, '\\' + command + ' requires a numbered environment');
        }
        return { type: 'numberSuppression', id: createNodeId('numberSuppression'), command };
    }
  }


  /**
   * 解析多行对齐环境体（5-P9）：`&` 切换对齐单元格、`\\` 分行。alignedat 必选取参
   * {n}（正整数列对数，裁定 2）；gather 系与 split 仅公式顶层合法（topLevel 口径，
   * 裁定 4）；gather 系单列居中（`&` 非法）；split 最多一对（2 列，越界诊断）。
   * 末尾 `\\` 直接产生的空行按矩阵既有口径丢弃；空环境退化为单空行结构（emptySingleRow）。
   */
  function parseMultilineEnvironment(beginStart: number, env: MultilineEnv, topLevel: boolean): FormulaMultilineNode {
    const isNumberedBlock = isNumberingEnv(env);
    const isEquation = isEquationEnv(env);
    if (isTopLevelOnlyEnv(env) && !topLevel) {
      throw new ParseError('unsupported-command', beginStart, `\\begin{${env}} can be used only at the top level`);
    }

    const pairArg = isPairsArgEnv(env) ? readPositiveIntegerArg(env, isNumberedBlock) : undefined;
    const cellStops = isNumberedBlock ? ['&', '\\end', '\\\\'] : ['&', '\\end', '\\\\', '\\cr'];
    const rows: FormulaRow[][] = [[]];
    const rowSeparators: MatrixRowSeparator[] = [];
    const rowGaps: Array<string | null> = [];
    let numbering: NumberingContext | undefined = isNumberedBlock ? { scope: 'environment' } : undefined;

    for (;;) {
      const row = rows[rows.length - 1];
      row.push(readers().parseRow(cellStops, { consume: false, eofReturns: true, numbering }));
      readers().skipWhitespace();
      if (src[state.cursor] === '&') {
        if (isCenteredEnv(env) || isEquation) {
          throw new ParseError('invalid-character', state.cursor, `no alignment tabs are allowed in ${env}`);
        }
        // 对齐环境的声明是列对上限。旧 alignedat 的列数契约仍为 2×n。
        const exceedsPairs = pairArg !== undefined
          && (isNumberedBlock ? Math.ceil((row.length + 1) / 2) > pairArg.pairs : row.length >= pairArg.pairs * 2);
        if (exceedsPairs || (env === 'split' && row.length >= 2)) {
          throw new ParseError('invalid-character', state.cursor, 'too many alignment tabs in this row');
        }
        state.cursor += 1;
        continue;
      }
      if (src.startsWith('\\\\', state.cursor) || (!isNumberedBlock && readers().matches('\\cr'))) {
        if (isEquation) {
          throw new ParseError('invalid-character', state.cursor, `no line breaks are allowed in ${env}`);
        }
        const separator = src.startsWith('\\\\', state.cursor) ? 'linebreak' : 'cr';
        state.cursor += separator === 'linebreak' ? 2 : 3;
        rowSeparators.push(separator);
        if (isNumberedBlock) {
          const gap = readOptionalRowGap();
          if (gap === undefined) skipLeadingBracketShield();
          rowGaps.push(gap ?? null);
          numbering = { scope: 'environment' };
        }
        rows.push([]);
        continue;
      }
      if (readers().matches('\\end')) {
        const endStart = state.cursor;
        state.cursor += 4;
        const closeEnv = readers().readGroupName();
        if (closeEnv !== env) {
          throw new ParseError('mismatched-environment', endStart, `\\end{${closeEnv}} does not match \\begin{${env}}`);
        }
        break;
      }
      if (state.cursor === src.length) {
        throw new ParseError('unclosed-environment', state.cursor, `\\begin{${env}} is not closed`);
      }
      throw new ParseError('invalid-character', state.cursor, 'unexpected content in environment');
    }

    let trailingBreak: FormulaMultilineNode['trailingBreak'];
    const trailingEmpty =
      rows.length > 1 && rows[rows.length - 1].length === 1 && rows[rows.length - 1][0].children.length === 0;
    if (trailingEmpty) {
      rows.pop();
      rowSeparators.pop();
      if (isNumberedBlock) {
        const gap = rowGaps.pop();
        trailingBreak = gap == null ? {} : { gap };
      }
    }

    const arraystretch = isNumberedBlock ? undefined : readers().readArraystretch(beginStart);
    return {
      type: 'multiline',
      id: createNodeId('multiline'),
      env,
      rows,
      ...(pairArg !== undefined ? { pairs: pairArg.pairs } : {}),
      ...(isNumberedBlock && pairArg !== undefined ? { pairsSource: pairArg.source } : {}),
      ...(rowSeparators.includes('cr') ? { rowSeparators } : {}),
      ...(rowGaps.some((gap) => gap !== null) ? { rowGaps } : {}),
      ...(trailingBreak !== undefined ? { trailingBreak } : {}),
      ...(arraystretch !== undefined ? { arraystretch } : {}),
    };
  }

  function parseFormulaTagContent(): FormulaRow {
    readers().skipWhitespace();
    if (src[state.cursor] !== '{') {
      throw new ParseError('unclosed-group', state.cursor, 'expected a braced tag');
    }
    const start = ++state.cursor;
    const children: FormulaNode[] = [];
    while (state.cursor < src.length && src[state.cursor] !== '}') {
      const position = state.cursor;
      if (src[state.cursor] === '\\') {
        const command = readers().readCommandName();
        if (command === 'textbackslash' && src.startsWith('{}', state.cursor)) {
          children.push(createSymbol('\\'));
          state.cursor += 2;
        } else if (command.length === 1 && '{}%#$&_'.includes(command)) {
          children.push(createSymbol(command));
        } else {
          throw new ParseError('invalid-character', position, 'unsupported escape in a formula tag');
        }
        continue;
      }
      const ch = String.fromCodePoint(src.codePointAt(state.cursor)!);
      if (!isFormulaTagCharacter(ch) || '{}%#$&_'.includes(ch)) {
        throw new ParseError('invalid-character', state.cursor, 'expected a supported tag character');
      }
      children.push(createSymbol(ch));
      state.cursor += ch.length;
    }
    if (state.cursor === src.length) {
      throw new ParseError('unclosed-group', state.cursor, 'expected } to close the tag');
    }
    if (!children.some((node) => node.type === 'symbol' && node.value.trim() !== '')) {
      throw new ParseError('invalid-character', start, 'a formula tag requires text');
    }
    state.cursor += 1;
    return createRow(children);
  }


  // 空组紧接方括号时只隔开正文与换行参数，不生成可编辑槽。
  function skipLeadingBracketShield(): void {
    if (!src.startsWith('{}', state.cursor)) return;
    const start = state.cursor;
    state.cursor += 2;
    readers().skipWhitespace();
    if (src[state.cursor] !== '[') state.cursor = start;
  }

  function readOptionalRowGap(): string | undefined {
    readers().skipWhitespace();
    if (src[state.cursor] !== '[') return undefined;
    const start = ++state.cursor;
    const end = src.indexOf(']', start);
    if (end === -1) {
      throw new ParseError('invalid-character', start, 'expected a closing bracket after the row gap');
    }
    const raw = src.slice(start, end);
    if (!ROW_GAP.test(raw) || !Number.isFinite(Number(raw.slice(0, -2)))) {
      throw new ParseError('invalid-character', start, 'expected a finite nonnegative row gap in em');
    }
    state.cursor = end + 1;
    return raw;
  }


  /** 读取列对数并保留字面量，旧 alignedat 维持原数值域。 */
  function readPositiveIntegerArg(env: MultilineEnv, limitToSafeInteger: boolean): { pairs: number; source: string } {
    readers().skipWhitespace();
    if (src[state.cursor] !== '{') {
      throw new ParseError('invalid-character', state.cursor, `\\begin{${env}} requires a braced positive-integer argument`);
    }
    state.cursor += 1;
    const argStart = state.cursor;
    while (state.cursor < src.length && DIGIT.test(src[state.cursor])) {
      state.cursor += 1;
    }
    if (state.cursor === src.length || src[state.cursor] !== '}') {
      throw new ParseError('invalid-character', argStart, `\\begin{${env}} requires a positive-integer argument`);
    }
    const raw = src.slice(argStart, state.cursor);
    state.cursor += 1;
    const significant = limitToSafeInteger ? raw.replace(/^0+/, '') : raw;
    if (limitToSafeInteger && (significant.length > MAX_COLUMN_PAIRS.length
      || (significant.length === MAX_COLUMN_PAIRS.length && significant > MAX_COLUMN_PAIRS))) {
      throw new ParseError('invalid-character', argStart, `column pair count must be at most ${MAX_COLUMN_PAIRS}`);
    }
    const pairs = Number(significant);
    if (!Number.isInteger(pairs) || pairs < 1) {
      throw new ParseError('invalid-character', argStart, `\\begin{${env}} requires a positive-integer argument`);
    }
    return { pairs, source: raw };
  }

  return { parseBegin, parseRootBreak, parseNumberingControl };
}
