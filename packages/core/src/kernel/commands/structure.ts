import type {
  FormulaCommandResult,
  FormulaDoc,
  FormulaMatrixNode,
  FormulaMultilineNode,
  FormulaNode,
  FormulaOperatorNode,
  FormulaRow,
  FormulaSelection,
  FormulaStructure,
} from '../types';
import { clampSelection, findRowEntry, getSelectionRange, textSelectionMode, updateRow } from '../selection';
import { isEquationEnv, isNumberingControl, isNumberingEnv } from '../multiline-env';
import { bracketDecoration, canReplaceWith, isNumberingBlock, replaceItems } from './edit';
import { canAttachScript, closeDelimiterOf, createRow, isLiteralPrime, isPostfixPrime } from '../nodes';
import { createNodeId } from '../ids';
import { getDelimiter, getSizeCommand } from '../delimiters';
import { bracketNoteRole } from '../accents';
import { getBigOperator, getFunctionAtom, getSymbol } from '../symbols';
import { isMatrixEnv } from '../matrix-env';

export function insertFractionAtSelection(
  doc: FormulaDoc,
  selection: FormulaSelection,
): FormulaCommandResult {
  return insertStructureAtSelection(doc, selection, { type: 'frac' });
}

export function insertStructureAtSelection(
  doc: FormulaDoc,
  selection: FormulaSelection,
  structure: FormulaStructure,
): FormulaCommandResult {
  const caret = clampSelection(doc, selection);
  const range = getSelectionRange(doc, selection);
  const row = range?.row ?? findRowEntry(doc.root, caret.rowId)?.row;
  if (!row || range?.followingCells || textSelectionMode(doc, { rowId: row.id, offset: 0 })) {
    return { doc, selection, changed: false };
  }
  const start = range?.start ?? caret.offset;
  const end = range?.end ?? caret.offset;
  const chosen = range ? row.children.slice(start, end) : [];

  if (structure.type !== 'multilineEdit' && structure.type !== 'formulaTag' &&
    (chosen.some((node) => isNumberingControl(node) || isNumberingBlock(node)) ||
      (row === doc.root && row.children.some(isNumberingBlock)))
  ) {
    return { doc, selection, changed: false };
  }
  switch (structure.type) {
    case 'multilineEdit':
      return editMultilineAtSelection(doc, selection, structure.action);
    case 'formulaTag': {
      const content = createRow();
      const tag: FormulaNode = { type: 'formulaTag', id: createNodeId('tag'), starred: structure.starred === true, content };
      return canReplaceWith(doc, row, start, start, [tag])
        ? replaceItems(doc, row, start, start, [tag], { rowId: content.id, offset: 0 })
        : { doc, selection, changed: false };
    }
    case 'frac': {
      const numerator = createRow(chosen);
      const denominator = createRow();
      const node: FormulaNode = { type: 'frac', id: createNodeId('frac'), numerator, denominator };
      const slot = range ? denominator : numerator;
      return replaceItems(doc, row, start, end, [node], { rowId: slot.id, offset: 0 });
    }
    case 'radical': {
      const index = structure.indexed ? createRow() : undefined;
      const body = createRow(chosen);
      const node: FormulaNode = { type: 'radical', id: createNodeId('radical'), index, body };
      const slot = index ?? body;
      return replaceItems(doc, row, start, end, [node], { rowId: slot.id, offset: 0 });
    }
    case 'delimiters': {
      // 窄字面量并集的运行时守卫：
      // 宿主若以 `as any` 注入非法 open/stretchy，原子拒绝而非产生
      // `closeDelimiterOf(非法)=undefined` 之类的坏节点。
      // open/close 可以是字面字符或定界符命令拼写；缺省 close 取旧字面配对。
      const openEntry = getDelimiter(structure.open);
      const close = structure.close ?? closeDelimiterOf(structure.open);
      if (
        !openEntry || close === undefined || !getDelimiter(close)
        || (structure.stretchy === true && (!openEntry.sizeable || !getDelimiter(close)!.sizeable))
        || (structure.stretchy !== undefined && typeof structure.stretchy !== 'boolean')
      ) {
        return { doc, selection, changed: false };
      }
      const body = createRow(chosen);
      const node: FormulaNode = {
        type: 'delimiters',
        id: createNodeId('delimiters'),
        open: structure.open,
        close,
        stretchy: structure.stretchy ?? false,
        body,
      };
      return replaceItems(doc, row, start, end, [node], { rowId: body.id, offset: chosen.length });
    }
    case 'delimiterSize': {
      // 尺寸命令 + sizeable 定界符；level 由命令族决定，不接受宿主注入。
      const sizeEntry = getSizeCommand(structure.command);
      const delimiterEntry = getDelimiter(structure.delimiter);
      if (!sizeEntry || !delimiterEntry || !delimiterEntry.sizeable) {
        return { doc, selection, changed: false };
      }
      const node: FormulaNode = {
        type: 'delimiterSize',
        id: createNodeId('delimiterSize'),
        command: sizeEntry.command,
        level: sizeEntry.level,
        delimiter: structure.delimiter,
      };
      return replaceItems(doc, row, start, end, [node, ...chosen], { rowId: row.id, offset: start + 1 });
    }
    case 'scripts': {
      // 同上：role 仅接受 'sub' | 'sup'，非法值原子拒绝。
      if (structure.role !== 'sub' && structure.role !== 'sup') {
        return { doc, selection, changed: false };
      }
      const baseStart = range ? start : start - 1;
      const baseItems = range ? chosen : row.children.slice(Math.max(0, baseStart), start);
      const item = baseItems.length === 1 ? baseItems[0] : undefined;
      if (!range && structure.role === 'sup'
        && (item?.type === 'scripts' || item?.type === 'operator' || item?.type === 'customOperator')
        && item.sup && isLiteralPrime(item.sup.children[0]) && item.sup.children.every(isPostfixPrime)) {
        return { doc, changed: false, selection: { rowId: item.sup.id, offset: item.sup.children.length } };
      }
      const existing = item?.type === 'customOperator' || (!range && item?.type === 'scripts') ? item : undefined;
      const hasBase = baseItems.some((node) => node.type !== 'declaration');
      const script = createRow();
      if (!range && !hasBase && structure.allowEmptyBase === true) {
        const base = createRow();
        const node: FormulaNode = { type: 'scripts', id: createNodeId('scripts'), base, [structure.role]: script };
        return replaceItems(doc, row, start, end, [node], { rowId: base.id, offset: 0 });
      }
      if (!hasBase || (!range && !existing && !canAttachScript(item)) || existing?.[structure.role]) {
        return { doc, selection, changed: false };
      }
      const bracket = bracketDecoration(item);
      if (bracket && bracketNoteRole(bracket.command) === structure.role) {
        if (bracket.note) return { doc, selection, changed: false };
        const decorated = { ...bracket, note: script };
        const node = item?.type === 'scripts'
          ? { ...item, base: { ...item.base, children: [decorated] } }
          : decorated;
        return replaceItems(doc, row, baseStart, end, [node], { rowId: script.id, offset: 0 });
      }
      const base = item?.type === 'group' ? item.body : createRow(baseItems);
      const node: FormulaNode = existing
        ? { ...existing, [structure.role]: script }
        : { type: 'scripts', id: createNodeId('scripts'), base, [structure.role]: script };
      return replaceItems(doc, row, baseStart, end, [node], { rowId: script.id, offset: 0 });
    }
    case 'function': {
      // 未知载荷一律返回 false 且原子不变（不抛错、不改动 doc/selection/撤销栈）。
      if (typeof structure.name !== 'string' || !getFunctionAtom(structure.name)) {
        return { doc, selection, changed: false };
      }
      const node: FormulaNode = { type: 'function', id: createNodeId('func'), name: structure.name };
      return replaceItems(doc, row, start, end, [node, ...chosen], { rowId: row.id, offset: start + 1 });
    }
    case 'symbol': {
      if (typeof structure.command !== 'string') {
        return { doc, selection, changed: false };
      }
      // 定界符命令（\langle 等）不在 symbols 表，字形取自定界符表。
      const symbolEntry = getSymbol(structure.command);
      const delimiterEntry = getDelimiter('\\' + structure.command);
      if (!symbolEntry && !delimiterEntry) {
        return { doc, selection, changed: false };
      }
      const node: FormulaNode = {
        type: 'symbol',
        id: createNodeId('sym'),
        value: (symbolEntry ?? delimiterEntry)!.glyph,
        command: structure.command,
      };
      return replaceItems(doc, row, start, end, [node, ...chosen], { rowId: row.id, offset: start + 1 });
    }
    case 'operator': {
      // 运算符命令合法性与规范拼写统一取自运算符表（parse 同源）。
      const operatorSpec = typeof structure.command === 'string'
        ? getBigOperator(structure.command)
        : undefined;
      if (!operatorSpec) {
        return { doc, selection, changed: false };
      }
      const sub = createRow();
      const sup = operatorSpec.limitsMode === 'under' ? undefined : createRow();
      const node: FormulaOperatorNode = {
        type: 'operator',
        id: createNodeId('op'),
        command: operatorSpec.command,
        sub,
        sup,
      };
      return replaceItems(doc, row, start, end, [node, ...chosen], { rowId: sub.id, offset: 0 });
    }
    case 'matrix': {
      // rows/columns 必须为有限整数且 >= 1；非法载荷原子返回 false。
      const { rows, columns, env } = structure;
      if (
        typeof rows !== 'number' || !Number.isInteger(rows) || rows < 1
        || typeof columns !== 'number' || !Number.isInteger(columns) || columns < 1
        || typeof env !== 'string' || !isMatrixEnv(env)
      ) {
        return { doc, selection, changed: false };
      }
      const cells = Array.from({ length: rows * columns }, () => createRow());
      cells[0] = createRow(chosen);
      // array 是唯一带必选 {colSpec} 的环境，insert 路径若不合成
      // 列规格，save() 会得到 \begin{array}&\\&\end{array}（无 {spec}），再导入即
      // invalid-character@13。全居中 'c'.repeat(columns) 与非 array 环境的默认对齐档 c
      // 同义；显式列规格仍经导入路径，insert 载荷契约不变。
      const node: FormulaMatrixNode = {
        type: 'matrix',
        id: createNodeId('matrix'),
        env: structure.env,
        columns,
        cells,
        ...(structure.env === 'array' ? { colSpec: 'c'.repeat(columns) } : {}),
      };
      return replaceItems(doc, row, start, end, [node], { rowId: cells[0].id, offset: chosen.length });
    }
    default:
      return { doc, selection, changed: false };
  }
}

function editMultilineAtSelection(
  doc: FormulaDoc,
  selection: FormulaSelection,
  action: Extract<FormulaStructure, { type: 'multilineEdit' }>['action'],
): FormulaCommandResult {
  const unchanged = { doc, selection, changed: false };
  const parent = findRowEntry(doc.root, selection.rowId)?.parent;
  const node = parent?.node;
  if (!parent || node?.type !== 'multiline' || !isNumberingEnv(node.env) || isEquationEnv(node.env)) {
    return unchanged;
  }
  const rowIndex = node.rows.findIndex((cells) => cells.some((cell) => cell.id === selection.rowId));
  if (rowIndex < 0) {
    return unchanged;
  }
  const column = node.rows[rowIndex].findIndex((cell) => cell.id === selection.rowId);
  const rows = [...node.rows];
  const rowGaps = node.rowGaps?.slice();
  const rowSeparators = node.rowSeparators?.slice();
  let target: FormulaRow;
  let offset = 0;
  switch (action) {
    case 'insertRow': {
      const newRow = Array.from({ length: column + 1 }, () => createRow());
      rows.splice(rowIndex + 1, 0, newRow);
      // The original separator and its gap belong to the row that precedes them.
      rowGaps?.splice(rowIndex + 1, 0, null);
      rowSeparators?.splice(rowIndex + 1, 0, 'linebreak');
      target = newRow[column];
      break;
    }
    case 'deleteRow': {
      if (rows.length === 1) {
        rows[0] = [createRow()];
      } else {
        const boundary = Math.min(rowIndex, rows.length - 2);
        rows.splice(rowIndex, 1);
        rowGaps?.splice(boundary, 1);
        rowSeparators?.splice(boundary, 1);
      }
      const nearest = rows[Math.min(rowIndex, rows.length - 1)];
      target = nearest[Math.min(column, nearest.length - 1)];
      offset = Math.min(selection.offset, target.children.length);
      break;
    }
    case 'insertColumn': {
      const insertAt = column + 1;
      const pairs = node.pairs;
      const activeRow = rows[rowIndex];
      // 补齐短行的下一格可以复用同一对齐块已有的列，无须移动其他行。
      if (pairs !== undefined && insertAt === activeRow.length && rows.some((cells) => cells.length > insertAt)) {
        target = createRow();
        rows[rowIndex] = [...activeRow, target];
        break;
      }
      if (pairs !== undefined && rows.some((cells) =>
        cells.length >= insertAt && Math.ceil((cells.length + 1) / 2) > pairs
      )) {
        return unchanged;
      }
      const inserted = createRow();
      rows.forEach((cells, index) => {
        if (cells.length >= insertAt) {
          rows[index] = [
            ...cells.slice(0, insertAt),
            index === rowIndex ? inserted : createRow(),
            ...cells.slice(insertAt),
          ];
        }
      });
      target = inserted;
      break;
    }
    case 'deleteColumn': {
      rows.forEach((cells, index) => {
        const removed = cells[column];
        if (!removed) {
          return;
        }
        const next = cells.filter((_, i) => i !== column);
        if (next.length === 0) {
          next.push(createRow());
        }
        const destination = Math.min(column, next.length - 1);
        const annotations = removed.children.filter(isNumberingControl);
        if (annotations.length > 0) {
          const cell = next[destination];
          next[destination] = {
            ...cell,
            children: destination === column ? [...annotations, ...cell.children] : [...cell.children, ...annotations],
          };
        }
        rows[index] = next;
      });
      target = rows[rowIndex][Math.min(column, rows[rowIndex].length - 1)];
      offset = Math.min(selection.offset, target.children.length);
      break;
    }
    default:
      return unchanged;
  }
  const replacement: FormulaMultilineNode = { ...node, rows, rowGaps, rowSeparators };
  const nextDoc = updateRow(doc, parent.row.id, (row) => ({
    ...row,
    children: row.children.map((item, index) => index === parent.index ? replacement : item),
  }));
  return { doc: nextDoc, selection: { rowId: target.id, offset }, changed: true };
}
