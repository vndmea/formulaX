import type {
  FormulaMatrixEnv,
  FormulaNode,
  FormulaRow,
  MatrixAlign,
  MatrixHline,
  MatrixRowSeparator,
} from '../../types';
import { isMatrixEnv, isStarEnv, parseColSpec } from '../../matrix-env';
import { ParseError } from './cursor';
import { createRow } from '../../nodes';
import { createNodeId } from '../../ids';
import type { ParseReaders, ParseState } from './context';

export function createGridReaders(
  state: ParseState,
  readers: () => Pick<
    ParseReaders,
    | 'matches'
    | 'parseRow'
    | 'readArraystretch'
    | 'readGroupName'
    | 'skipWhitespace'
  >,
) {
  const { src } = state;


  /**
   * 解析矩阵/分段环境体：& 分列、\\/\cr 分行；\hline/\hdashline 为行界横线记号。
   * * 变体可取参 [l|c|r]；array 必选列规格 {lcr|:}；行参差时补空单元格；空环境退化
   * 为 1×1；环境名不识别按 unsupported-command 处理。
   */
  function parseEnvironment(beginStart: number, env: string): FormulaNode {
    if (!isMatrixEnv(env)) {
      throw new ParseError('unsupported-command', beginStart, 'unsupported LaTeX environment ' + env);
    }

    // * 变体可选取参 [l|c|r]（缺省 = c，显式才存——保拼写 roundtrip 不输出默认 [c]）。
    let align: MatrixAlign | undefined;
    if (isStarEnv(env)) {
      readers().skipWhitespace();
      if (src[state.cursor] === '[') {
        state.cursor += 1;
        const char = src[state.cursor];
        if (char !== 'l' && char !== 'c' && char !== 'r') {
          throw new ParseError('invalid-character', state.cursor, 'expected l, c or r as the starred matrix alignment');
        }
        state.cursor += 1;
        readers().skipWhitespace();
        if (src[state.cursor] !== ']') {
          throw new ParseError('invalid-character', state.cursor, 'expected ] to close the alignment argument');
        }
        state.cursor += 1;
        align = char;
      }
    }

    // array 必选列规格 {<spec>}：l/c/r 序列 + |/: 竖线；非法字符（含 @）→ invalid-character。
    let colSpec: string | undefined;
    let arrayColumns = 0;
    if (env === 'array') {
      const spec = readColSpec();
      const parsed = parseColSpec(spec.raw);
      if (!parsed.ok) {
        throw new ParseError('invalid-character', spec.innerStart + parsed.position, 'unsupported array column spec');
      }
      if (parsed.result.columns === 0) {
        throw new ParseError('invalid-character', spec.innerStart, 'array column spec needs at least one column');
      }
      colSpec = spec.raw;
      arrayColumns = parsed.result.columns;
    }

    const cellStops = ['&', '\\end', '\\\\', '\\cr', '\\hline', '\\hdashline'];
    const rows: FormulaRow[][] = [];
    const rowSeparators: MatrixRowSeparator[] = [];
    const boundaryMarks: Array<{ boundary: number; kind: MatrixHline }> = [];

    // 首行上边界横线（boundary 0）。
    collectBoundaryHlines(boundaryMarks, rows.length);
    rows.push([]);

    for (;;) {
      rows[rows.length - 1].push(readers().parseRow(cellStops, { consume: false, eofReturns: true }));
      readers().skipWhitespace();
      if (src[state.cursor] === '&') {
        // array 列数由规格钉死：本行再分列即越界（QA 参照 invalid-character@`&`）。
        if (env === 'array' && rows[rows.length - 1].length >= arrayColumns) {
          throw new ParseError('invalid-character', state.cursor, 'array row cell count exceeds the declared columns');
        }
        state.cursor += 1;
        continue;
      }
      if (src.startsWith('\\\\', state.cursor)) {
        state.cursor += 2;
        rowSeparators.push('linebreak');
        collectBoundaryHlines(boundaryMarks, rows.length);
        rows.push([]);
        continue;
      }
      if (readers().matches('\\cr')) {
        state.cursor += 3;
        rowSeparators.push('cr');
        collectBoundaryHlines(boundaryMarks, rows.length);
        rows.push([]);
        continue;
      }
      if (readers().matches('\\hline') || readers().matches('\\hdashline')) {
        // 行级横线记号：合法仅两个位置——行界（\begin 后 / \\或\cr 后，已由
        // collectBoundaryHlines 在 parseRow 前消费）与末行下边界（此处，紧接 \end）。
        // 到达此分支即「行中横线」（cellStops 已让 parseRow 在 \hline 前停住）：
        // 收集后必须紧接 \end，否则 invalid-character 指向记号反斜杠。
        const markStart = state.cursor;
        collectBoundaryHlines(boundaryMarks, rows.length);
        readers().skipWhitespace();
        if (!readers().matches('\\end')) {
          throw state.cursor === src.length
            ? new ParseError('unclosed-environment', state.cursor, `\\begin{${env}} is not closed`)
            : new ParseError('invalid-character', markStart, 'line mark is only allowed at a row boundary');
        }
        state.cursor += 4;
        const closeEnv = readers().readGroupName();
        if (closeEnv !== env) {
          throw new ParseError('mismatched-environment', state.cursor, `\\end{${closeEnv}} does not match \\begin{${env}}`);
        }
        break;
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

    // 丢弃末尾 \\/\cr 直接产生的空行（既有口径）；但若其后紧跟行级横线（纯行行，
    // boundary 恰好指向该空行上界），保留——QA 口径 a\\\hline\end 往返须保拼写。
    const trailingEmpty =
      rows.length > 1 && rows[rows.length - 1].length === 1 && rows[rows.length - 1][0].children.length === 0;
    const lastRowTop = rows.length - 1;
    const isPureLineRow = trailingEmpty && boundaryMarks.some((mark) => mark.boundary === lastRowTop);
    if (trailingEmpty && !isPureLineRow) {
      rows.pop();
      rowSeparators.pop();
    }

    const rowCount = rows.length;
    const columns = arrayColumns > 0 ? arrayColumns : Math.max(...rows.map((row) => row.length));
    const cells: FormulaRow[] = [];
    for (const row of rows) {
      for (let index = 0; index < columns; index += 1) {
        cells.push(row[index] ?? createRow());
      }
    }

    // hlines 二维（长度 rowCount+1）：boundary 钳制到 0..rowCount（丢尾空行后合并）。
    const hlines: MatrixHline[][] = Array.from({ length: rowCount + 1 }, () => []);
    for (const mark of boundaryMarks) {
      const boundary = Math.min(mark.boundary, rowCount);
      hlines[boundary].push(mark.kind);
    }
    const hasHline = boundaryMarks.length > 0;
    const arraystretch = readers().readArraystretch(beginStart);

    return {
      type: 'matrix',
      id: createNodeId('matrix'),
      env: env as FormulaMatrixEnv,
      columns,
      cells,
      ...(align !== undefined ? { align } : {}),
      ...(colSpec !== undefined ? { colSpec } : {}),
      ...(hasHline ? { hlines } : {}),
      ...(rowSeparators.some((separator) => separator === 'cr') ? { rowSeparators } : {}),
      ...(arraystretch !== undefined ? { arraystretch } : {}),
    };
  }


  /** 解析 \substack 体（5-P9）：单列居中行序列，`\\` 分行；末尾空行丢弃。 */
  function parseSubstack(): FormulaNode {
    readers().skipWhitespace();
    if (src[state.cursor] !== '{') {
      throw new ParseError('unclosed-group', state.cursor, 'expected a braced group for \\substack');
    }
    state.cursor += 1;
    const rows: FormulaRow[] = [];
    for (;;) {
      rows.push(readers().parseRow(['\\\\', '}'], { consume: false, eofReturns: true }));
      readers().skipWhitespace();
      if (src.startsWith('\\\\', state.cursor)) {
        state.cursor += 2;
        continue;
      }
      if (src[state.cursor] === '}') {
        state.cursor += 1;
        break;
      }
      if (state.cursor === src.length) {
        throw new ParseError('unclosed-group', state.cursor, 'expected } to close \\substack');
      }
      throw new ParseError('invalid-character', state.cursor, 'expected \\\\ or } inside \\substack');
    }
    const trailingEmpty = rows.length > 1 && rows[rows.length - 1].children.length === 0;
    if (trailingEmpty) {
      rows.pop();
    }
    return { type: 'substack', id: createNodeId('substack'), rows };
  }


  /** 收集连续 \hline/\hdashline 记号（boundary 由调用方按已完成行数传入）。 */
  function collectBoundaryHlines(target: Array<{ boundary: number; kind: MatrixHline }>, boundary: number): void {
    for (;;) {
      readers().skipWhitespace();
      if (readers().matches('\\hline')) {
        target.push({ boundary, kind: 'hline' });
        state.cursor += '\\hline'.length;
      } else if (readers().matches('\\hdashline')) {
        target.push({ boundary, kind: 'hdashline' });
        state.cursor += '\\hdashline'.length;
      } else {
        return;
      }
    }
  }


  /** 读取 {<spec>} 形式的 array 列规格，返回原始串与组内起点（供诊断定位）。 */
  function readColSpec(): { raw: string; innerStart: number } {
    readers().skipWhitespace();
    if (src[state.cursor] !== '{') {
      throw new ParseError('invalid-character', state.cursor, 'array requires a braced column spec');
    }
    state.cursor += 1;
    const innerStart = state.cursor;
    while (state.cursor < src.length && src[state.cursor] !== '}') {
      state.cursor += 1;
    }
    if (state.cursor === src.length) {
      throw new ParseError('unclosed-group', state.cursor, 'expected } to close the array column spec');
    }
    const raw = src.slice(innerStart, state.cursor);
    state.cursor += 1;
    return { raw, innerStart };
  }

  return { parseEnvironment, parseSubstack };
}
