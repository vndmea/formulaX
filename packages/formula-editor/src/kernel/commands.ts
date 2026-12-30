import { createNodeId } from './ids';
import { bracketNoteRole, getTextAccent, hasGeometricDecoration } from './accents';
import {
  canAttachLiteralPrime,
  canAttachScript,
  closeDelimiterOf,
  createLiteralPrime,
  createRow,
  createSymbol,
  createTypedSymbol,
  getChildRows,
  isFormulaCharacter,
  isLiteralPrime,
  isPostfixPrime,
  isOperatorNameCharacter,
  slotRequired,
} from './nodes';
import { getBigOperator, getFunctionAtom, getSymbol } from './symbols';
import { getDelimiter, getSizeCommand } from './delimiters';
import { createTextSymbol, getText, isFormulaTagCharacter, isTextCharacter, isTextInputCharacter } from './text';
import { isEquationEnv, isNumberingControl, isNumberingEnv } from './multiline-env';
import { isMatrixEnv } from './matrix-env';
import { clampSelection, findRowEntry, getSelectionRange, isActuarialTextSelection, textSelectionMode, updateRow } from './selection';
import type { FormulaRange, FormulaRowEntry } from './selection';
import type {
  FormulaCaretSelection,
  FormulaCommandResult,
  FormulaDoc,
  FormulaMatrixNode,
  FormulaMultilineNode,
  FormulaNode,
  FormulaOperatorNode,
  FormulaOverUnderNode,
  FormulaRow,
  FormulaSelection,
  FormulaStructure,
} from './types';

export function createEmptyDoc(): FormulaDoc {
  return { type: 'doc', id: createNodeId('doc'), root: createRow() };
}

export function replaceSelection(
  doc: FormulaDoc,
  selection: FormulaSelection,
  inserted: FormulaNode[],
): FormulaCommandResult {
  const caret = clampSelection(doc, selection);
  const range = getSelectionRange(doc, selection);
  const row = range?.row ?? findRowEntry(doc.root, caret.rowId)?.row;
  if (!row || (!range && inserted.length === 0)) {
    return { doc, selection, changed: false };
  }
  return replaceRange(doc, selection, range ?? { row, start: caret.offset, end: caret.offset }, inserted);
}

function replaceRange(
  doc: FormulaDoc,
  selection: FormulaSelection,
  range: FormulaRange,
  inserted: FormulaNode[],
): FormulaCommandResult {
  const { row, start, end, followingCells } = range;
  if (followingCells) {
    return replaceAcrossNumberedCells(doc, selection, range, followingCells, inserted);
  }
  if (!canReplaceWith(doc, row, start, end, inserted)) {
    return { doc, selection, changed: false };
  }
  return replaceItems(doc, row, start, end, inserted, { rowId: row.id, offset: start + inserted.length });
}

function replaceAcrossNumberedCells(
  doc: FormulaDoc,
  selection: FormulaSelection,
  range: FormulaRange,
  followingCells: NonNullable<FormulaRange['followingCells']>,
  inserted: FormulaNode[],
): FormulaCommandResult {
  const unchanged = { doc, selection, changed: false };
  const parent = findRowEntry(doc.root, range.row.id)?.parent;
  if (!parent || !isNumberingBlock(parent.node) || inserted.some(isNumberingControl) ||
      !canReplaceWith(doc, range.row, range.start, range.end, inserted)) {
    return unchanged;
  }
  const changedCells = new Map<FormulaRow, FormulaRow>();
  for (const { row, start, end } of [range, ...followingCells]) {
    const replacement = row === range.row ? inserted : [];
    const selected = row.children.slice(start, end);
    const controls = selected.filter(isNumberingControl);
    if (replacement.length || selected.length !== controls.length) {
      changedCells.set(row, {
        ...row,
        children: [...row.children.slice(0, start), ...replacement, ...controls, ...row.children.slice(end)],
      });
    }
  }
  const originalRows = parent.node.rows;
  const rows = originalRows.map((cells) => cells.map((cell) => changedCells.get(cell) ?? cell));
  // 保留物理行与编号控制，避免多格替换制造无法保存的空行。
  if (!changedCells.size || rows.some((cells, index) =>
    originalRows[index].some((cell) => changedCells.has(cell)) &&
    cells.every((cell) => cell.children.every(isNumberingControl))
  )) {
    return unchanged;
  }
  const block = { ...parent.node, rows };
  return replaceItems(doc, parent.row, parent.index, parent.index + 1, [block], {
    rowId: range.row.id,
    offset: range.start + inserted.length,
  });
}

export function insertTextAtSelection(
  doc: FormulaDoc,
  selection: FormulaSelection,
  text: string,
): FormulaCommandResult {
  const characters = Array.from(text);
  if (characters.length === 0) {
    return { doc, selection, changed: false };
  }
  // 按实际替换行选择输入模式，跨槽选区不能沿用起点所在的标号模式。
  const mode = textSelectionMode(doc, selection);
  if (mode === 'formulaTag') {
    if (!characters.every(isFormulaTagCharacter)) return { doc, selection, changed: false };
    return replaceSelection(doc, selection, characters.map(createSymbol));
  }
  const isCharacter = mode === 'text' ? isTextInputCharacter
    : mode === 'colorBox' ? (glyph: string) => isTextCharacter(glyph) || glyph === '%' || glyph === '~' || glyph === '\u00A0'
    : mode === 'operatorName' ? isOperatorNameCharacter : isFormulaCharacter;
  const allowPlus = mode === 'text' && isActuarialTextSelection(doc, selection);
  if (!characters.every((character) => isCharacter(character) || (allowPlus && character === '+'))) {
    return { doc, selection, changed: false };
  }
  if (!mode && characters.includes("'")) return insertMathWithPrimes(doc, selection, characters);
  return replaceSelection(doc, selection, characters.map(mode ? createTextSymbol : createTypedSymbol));
}

function insertMathWithPrimes(
  doc: FormulaDoc,
  selection: FormulaSelection,
  characters: string[],
): FormulaCommandResult {
  const caret = clampSelection(doc, selection);
  const range = getSelectionRange(doc, selection);
  const row = range?.row ?? findRowEntry(doc.root, caret.rowId)!.row;
  const start = range?.start ?? caret.offset;
  const end = range?.end ?? caret.offset;
  const owner = findRowEntry(doc.root, row.id)?.parent?.node;
  if ((owner?.type === 'scripts' || owner?.type === 'operator' || owner?.type === 'customOperator')
    && owner.sup === row && isPostfixPrime(row.children[0])) {
    const firstQuote = characters.indexOf("'");
    const firstText = characters.findIndex((glyph) => glyph !== "'");
    if (firstQuote !== 0 || (firstText !== -1 && characters.slice(firstText).includes("'"))
      || row.children.slice(0, start).some((node) => !isPostfixPrime(node))) {
      return { doc, selection, changed: false };
    }
    const nodes = characters.map((glyph) => glyph === "'" ? createLiteralPrime() : createTypedSymbol(glyph));
    return replaceSelection(doc, selection, nodes);
  }

  const children = row.children.slice(0, start);
  for (const glyph of characters) {
    if (glyph !== "'") {
      children.push(createTypedSymbol(glyph));
      continue;
    }
    const base = children.at(-1);
    if (base?.type === 'scripts' || base?.type === 'operator' || base?.type === 'customOperator') {
      if (base.sup?.children.some((node) => !isPostfixPrime(node))) return { doc, selection, changed: false };
      const sup = base.sup ?? createRow();
      children[children.length - 1] = { ...base, sup: { ...sup, children: [...sup.children, createLiteralPrime()] } };
    } else {
      const target = canAttachLiteralPrime(base) && !isNumberingBlock(base) ? children.pop() : undefined;
      const body = target?.type === 'group' ? target.body : createRow(target ? [target] : []);
      children.push({ type: 'scripts', id: createNodeId('scripts'), base: body, sup: createRow([createLiteralPrime()]) });
    }
  }
  const replaceStart = start > 0 && children[start - 1] !== row.children[start - 1] ? start - 1 : start;
  return replaceRange(doc, selection, {
    row, start: replaceStart, end, followingCells: range?.followingCells,
  }, children.slice(replaceStart));
}

export function pasteMathAtSelection(
  doc: FormulaDoc,
  selection: FormulaSelection,
  nodes: FormulaNode[],
): FormulaCommandResult | undefined {
  const [first, ...rest] = nodes;
  if (first?.type !== 'scripts' || first.base.children.length > 0 || first.sub
    || !first.sup || !isLiteralPrime(first.sup.children[0])) return replaceSelection(doc, selection, nodes);

  const caret = clampSelection(doc, selection);
  const range = getSelectionRange(doc, selection);
  const row = range?.row ?? findRowEntry(doc.root, caret.rowId)!.row;
  const start = range?.start ?? caret.offset;
  const end = range?.end ?? caret.offset;
  const previous = row.children[start - 1];
  const replacementRange = { row, start: start - 1, end, followingCells: range?.followingCells };
  if (previous?.type === 'scripts' || previous?.type === 'operator' || previous?.type === 'customOperator') {
    if (previous.sup?.children.some((node) => !isPostfixPrime(node))) return undefined;
    const sup = previous.sup
      ? { ...previous.sup, children: [...previous.sup.children, ...first.sup.children] }
      : first.sup;
    return replaceRange(doc, selection, replacementRange, [{ ...previous, sup }, ...rest]);
  }
  if (!canAttachLiteralPrime(previous) || isNumberingBlock(previous)) return replaceSelection(doc, selection, nodes);
  const base = previous.type === 'group' ? previous.body : createRow([previous]);
  return replaceRange(doc, selection, replacementRange, [{ ...first, base }, ...rest]);
}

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
      // 窄字面量并集的运行时守卫（pro0813 §10.3 非阻断观察的对称补齐）：
      // 宿主若以 `as any` 注入非法 open/stretchy，原子拒绝而非产生
      // `closeDelimiterOf(非法)=undefined` 之类的坏节点。
      // 5-I11：open/close 可以是字面字符或定界符命令拼写；缺省 close 取旧字面配对。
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
      if (!hasBase || (!range && !existing && !canAttachScript(item)) || existing?.[structure.role]) {
        return { doc, selection, changed: false };
      }
      const script = createRow();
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
      // 5-I11：定界符命令（\langle 等）不在 symbols 表，字形取自定界符表。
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
      // 5-I14（M4）：运算符命令合法性与规范拼写统一取自运算符表（parse 同源）。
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
      // rows/columns 必须为有限整数且 >= 1（C3-22）；非法载荷原子返回 false。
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
      // F1 判修（glm 9a56d65）：array 是唯一带必选 {colSpec} 的环境，insert 路径若不合成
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

function isNumberingBlock(node: FormulaNode): node is FormulaMultilineNode {
  return node.type === 'multiline' && isNumberingEnv(node.env);
}

function canReplaceWith(doc: FormulaDoc, row: FormulaRow, start: number, end: number, inserted: FormulaNode[]): boolean {
  if (inserted.length === 0) {
    return true;
  }
  const next = [...row.children.slice(0, start), ...inserted, ...row.children.slice(end)];
  if (next.some(isNumberingBlock)) {
    return row === doc.root && next.length === 1;
  }
  if (row !== doc.root && inserted.some((node) => node.type === 'cr')) {
    const owner = findRowEntry(doc.root, row.id)?.parent?.node;
    if ((owner && isNumberingBlock(owner)) || inserted.some((node) => node.type === 'cr' && node.command === 'newline')) {
      return false;
    }
  }
  if (!next.some(isNumberingControl)) {
    return true;
  }
  const tagCount = next.filter((node) => node.type === 'formulaTag').length;
  if (row === doc.root) {
    return tagCount <= 1 && !next.some((node) => node.type === 'cr' || node.type === 'numberSuppression');
  }
  const parent = findRowEntry(doc.root, row.id)?.parent?.node;
  if (!parent || !isNumberingBlock(parent) || next.some((node) => node.type === 'cr')) {
    return false;
  }
  const cells = parent.rows.find((items) => items.includes(row));
  return tagCount + (cells ?? []).reduce((count, cell) =>
    count + (cell === row ? 0 : cell.children.filter((node) => node.type === 'formulaTag').length), 0
  ) <= 1;
}

export function closeDelimiterAtCaret(
  doc: FormulaDoc,
  selection: FormulaSelection,
  delimiter: ')' | ']',
): FormulaCaretSelection | null {
  if (selection.anchor) {
    return null;
  }
  const entry = findRowEntry(doc.root, selection.rowId);
  const parent = entry?.parent;
  if (!parent || parent.node.type !== 'delimiters' || parent.node.close !== delimiter
    || entry.row.children.length !== selection.offset) {
    return null;
  }
  return { rowId: parent.row.id, offset: parent.index + 1 };
}

export function deleteBackwardAtSelection(doc: FormulaDoc, selection: FormulaSelection): FormulaCommandResult {
  return deleteAtSelection(doc, selection, -1);
}

export function deleteForwardAtSelection(doc: FormulaDoc, selection: FormulaSelection): FormulaCommandResult {
  return deleteAtSelection(doc, selection, 1);
}

function deleteAtSelection(
  doc: FormulaDoc,
  selection: FormulaSelection,
  direction: -1 | 1,
): FormulaCommandResult {
  const range = getSelectionRange(doc, selection);
  if (range) {
    if (range.start === 0 && range.end === range.row.children.length && range.row.children.some(isLiteralPrime)) {
      const parent = findRowEntry(doc.root, range.row.id)?.parent;
      if ((parent?.node.type === 'scripts' || parent?.node.type === 'operator' || parent?.node.type === 'customOperator')
        && parent.node.sup === range.row) return removePrimeSuperscript(doc, parent, []);
    }
    return replaceSelection(doc, selection, []);
  }
  const caret = clampSelection(doc, selection);
  const entry = findRowEntry(doc.root, caret.rowId);
  const row = entry?.row;
  if (!row) {
    return { doc, selection: caret, changed: false };
  }
  const index = direction === -1 ? caret.offset - 1 : caret.offset;
  const item = row.children[index];
  if (!item) {
    return { doc, selection: moveHorizontally(doc, caret, direction), changed: false };
  }
  const start = { rowId: row.id, offset: index };
  if (direction === -1 && (item.type === 'scripts' || item.type === 'operator' || item.type === 'customOperator')
    && isLiteralPrime(item.sup?.children.at(-1))) {
    return removePrimeSuperscript(doc, { node: item, row, index }, item.sup!.children.slice(0, -1));
  }
  const parent = entry?.parent;
  if (isLiteralPrime(item) && row.children.length === 1
    && (parent?.node.type === 'scripts' || parent?.node.type === 'operator' || parent?.node.type === 'customOperator')
    && parent.node.sup === row) return removePrimeSuperscript(doc, parent, []);
  if (item.type !== 'symbol' && item.type !== 'declaration') {
    const end = { rowId: row.id, offset: index + 1 };
    return { doc, changed: false, selection: direction === -1 ? { ...start, anchor: end } : { ...end, anchor: start } };
  }
  return replaceItems(doc, row, index, index + 1, [], start);
}

function removePrimeSuperscript(
  doc: FormulaDoc,
  parent: NonNullable<FormulaRowEntry['parent']>,
  remaining: FormulaNode[],
): FormulaCommandResult {
  const { node, row, index } = parent;
  if (node.type !== 'scripts' && node.type !== 'operator' && node.type !== 'customOperator') throw new Error('expected a script');
  const replacement = remaining.length === 0 && node.type === 'scripts' && !node.sub
    ? node.base.children.length > 1 ? [{ type: 'group' as const, id: createNodeId('group'), body: node.base }] : node.base.children
    : [{ ...node, sup: remaining.length > 0 ? { ...node.sup!, children: remaining } : undefined }];
  return replaceItems(doc, row, index, index + 1, replacement, { rowId: row.id, offset: index + replacement.length });
}

export function moveCaretLeft(doc: FormulaDoc, selection: FormulaCaretSelection): FormulaCaretSelection {
  return moveHorizontally(doc, selection, -1);
}

export function moveCaretRight(doc: FormulaDoc, selection: FormulaCaretSelection): FormulaCaretSelection {
  return moveHorizontally(doc, selection, 1);
}

function moveHorizontally(
  doc: FormulaDoc,
  selection: FormulaCaretSelection,
  direction: -1 | 1,
): FormulaCaretSelection {
  const caret = clampSelection(doc, selection);
  const entry = findRowEntry(doc.root, caret.rowId);
  if (!entry) {
    return caret;
  }
  const sibling = entry.row.children[caret.offset - Number(direction === -1)];
  const siblingSlots = sibling && (sibling.type === 'formulaTag' || isNumberingBlock(sibling))
    ? getChildRows(sibling)
    : editableCommandRows(doc, entry.row, sibling);
  const inside = direction === 1 ? siblingSlots?.[0]?.row : siblingSlots?.at(-1)?.row;
  if (inside) return { rowId: inside.id, offset: direction === 1 ? 0 : inside.children.length };
  const offset = caret.offset + direction;
  if (offset >= 0 && offset <= entry.row.children.length) {
    return { rowId: caret.rowId, offset };
  }
  if (!entry.parent) {
    return caret;
  }
  const { node, row, index } = decorationParent(doc, entry);
  const slots = decoratedBracketSlots(node) ?? getChildRows(node);
  const slotIndex = slots.findIndex((slot) => slot.row.id === caret.rowId);
  const next = slots[slotIndex + direction]?.row;
  if (next) {
    return { rowId: next.id, offset: direction === -1 ? next.children.length : 0 };
  }
  return { rowId: row.id, offset: direction === -1 ? index : index + 1 };
}

export function moveCaretUp(doc: FormulaDoc, selection: FormulaCaretSelection): FormulaCaretSelection {
  return moveVertically(doc, selection, true);
}

export function moveCaretDown(doc: FormulaDoc, selection: FormulaCaretSelection): FormulaCaretSelection {
  return moveVertically(doc, selection, false);
}

function moveVertically(
  doc: FormulaDoc,
  selection: FormulaCaretSelection,
  up: boolean,
): FormulaCaretSelection {
  const caret = clampSelection(doc, selection);
  const entry = findRowEntry(doc.root, caret.rowId);
  if (!entry?.parent) {
    return caret;
  }
  const { node } = entry.parent;
  let target: FormulaRow | undefined;
  if (node.type === 'matrix' && entry.role === 'cell') {
    // 矩阵内上/下移到同列相邻行的单元；边界处回落到既有视觉行规则。
    const position = node.cells.findIndex((cell) => cell.id === caret.rowId);
    const targetIndex = position + (up ? -node.columns : node.columns);
    const cell = position >= 0 ? node.cells[targetIndex] : undefined;
    return cell
      ? { rowId: cell.id, offset: Math.min(caret.offset, cell.children.length) }
      : caret;
  }
  if (node.type === 'multiline' && entry.role === 'cell') {
    // 多行对齐内上/下移到相邻行的同列单元（行参差，目标行无该列则回落）。
    for (let row = 0; row < node.rows.length; row += 1) {
      const column = node.rows[row].findIndex((cell) => cell.id === caret.rowId);
      if (column >= 0) {
        const target = node.rows[row + (up ? -1 : 1)]?.[column];
        return target
          ? { rowId: target.id, offset: Math.min(caret.offset, target.children.length) }
          : caret;
      }
    }
  }
  if (node.type === 'substack' && entry.role === 'cell') {
    // \substack 内上/下移到相邻行（单列）。
    const position = node.rows.findIndex((cell) => cell.id === caret.rowId);
    const target = node.rows[position + (up ? -1 : 1)];
    return target
      ? { rowId: target.id, offset: Math.min(caret.offset, target.children.length) }
      : caret;
  }
  if (node.type === 'operator') {
    target = up
      ? (entry.role === 'sub' ? node.sup : undefined)
      : (entry.role === 'sup' ? node.sub : undefined);
  }
  if (node.type === 'customOperator') {
    if (entry.role === 'body') {
      target = up ? node.sup : node.sub;
    } else if (entry.role === (up ? 'sub' : 'sup')) {
      target = node.body;
    }
  }
  if (node.type === 'overunder' && node.command === 'stackrel' && entry.role === (up ? 'base' : 'note')) {
    target = up ? node.note : node.base;
  }
  if (node.type === 'overunder' && node.note) {
    const noteRole = bracketNoteRole(node.command);
    if (noteRole) {
      const towardNote = up === (noteRole === 'sup');
      if (entry.role === (towardNote ? 'base' : 'note')) target = towardNote ? node.note : node.base;
    }
  }
  if (node.type === 'stretchyArrow' && entry.role === (up ? 'below' : 'above')) {
    target = up ? node.above : node.below;
  }
  if (node.type === 'frac' && entry.role === (up ? 'denominator' : 'numerator')) {
    target = up ? node.numerator : node.denominator;
    if (!node.variant) return { rowId: target.id, offset: up ? target.children.length : 0 };
  }
  if (node.type === 'radical' && entry.role === (up ? 'body' : 'index')) {
    target = up ? node.index : node.body;
  }
  if (node.type === 'scripts') {
    if (entry.role === 'base') {
      target = up ? node.sup : node.sub;
    } else if (entry.role === (up ? 'sub' : 'sup')) {
      target = node.base;
    }
  }
  return target ? { rowId: target.id, offset: Math.min(caret.offset, target.children.length) } : caret;
}

export function moveNextPlaceholderTarget(doc: FormulaDoc, selection: FormulaCaretSelection): FormulaCaretSelection | null {
  const caret = clampSelection(doc, selection);
  const entry = findRowEntry(doc.root, caret.rowId);
  const commandTarget = moveCommandTab(doc, entry, caret.offset, true);
  if (commandTarget) return commandTarget;
  const parent = entry?.parent;
  if (parent) {
    const { node, row, index } = parent;
    // 矩阵内 Tab 按行主序移到下一单元，末单元移出矩阵（C3-13 落点）。
    if (node.type === 'matrix') {
      const position = node.cells.findIndex((cell) => cell.id === caret.rowId);
      if (position >= 0) {
        const next = node.cells[position + 1];
        if (next) {
          return { rowId: next.id, offset: 0 };
        }
        return { rowId: row.id, offset: index + 1 };
      }
    }
    // 多行对齐/子栈内 Tab 按行主序移到下一单元格，末单元格移出（matrix 同口径）。
    if (node.type === 'formulaTag') {
      return { rowId: row.id, offset: index + 1 };
    }
    if (node.type === 'multiline') {
      const tag = entry?.row.children.slice(caret.offset).find((item) => item.type === 'formulaTag');
      if (tag) {
        return { rowId: tag.content.id, offset: 0 };
      }
      const flat = node.rows.flat();
      const position = flat.findIndex((cell) => cell.id === caret.rowId);
      if (position >= 0) {
        const next = flat[position + 1];
        if (next) {
          return { rowId: next.id, offset: 0 };
        }
        return { rowId: row.id, offset: index + 1 };
      }
    }
    if (node.type === 'substack') {
      const position = node.rows.findIndex((cell) => cell.id === caret.rowId);
      if (position >= 0) {
        const next = node.rows[position + 1];
        if (next) {
          return { rowId: next.id, offset: 0 };
        }
        return { rowId: row.id, offset: index + 1 };
      }
    }
    // 运算符限位：sub → sup；末限位 Tab 落到后继项行内容（无后继项时为运算符后行内位置）。
    if (node.type === 'operator') {
      if (entry?.role === 'sub' && node.sup) {
        return { rowId: node.sup.id, offset: 0 };
      }
      return { rowId: row.id, offset: index + 1 };
    }
  }
  const tag = entry?.row.children.slice(caret.offset).find((item) => item.type === 'formulaTag');
  return tag ? { rowId: tag.content.id, offset: 0 } : findAdjacentPlaceholder(doc, selection, true);
}

export function movePreviousPlaceholderTarget(doc: FormulaDoc, selection: FormulaCaretSelection): FormulaCaretSelection | null {
  const caret = clampSelection(doc, selection);
  const entry = findRowEntry(doc.root, caret.rowId);
  return moveCommandTab(doc, entry, caret.offset, false) ?? findAdjacentPlaceholder(doc, selection, false);
}

function editableCommandRows(doc: FormulaDoc, row: FormulaRow, node: FormulaNode | undefined) {
  const bracketSlots = decoratedBracketSlots(node);
  if (bracketSlots) return bracketSlots;
  if (node?.type === 'scripts' && node.sup?.children.some(isLiteralPrime)) {
    return getChildRows(node).filter((slot) => slot.role !== 'base' || slot.row.children.length > 0);
  }
  if (node?.type === 'mathClass' || node?.type === 'mod' || node?.type === 'customOperator' || node?.type === 'inlineMath'
    || node?.type === 'mathAnnotation' || node?.type === 'box' || node?.type === 'cd'
    || (node?.type === 'overunder' && node.command === 'stackrel')
    || (node?.type === 'frac' && node.variant) || (node && hasGeometricDecoration(node))
    || (node?.type === 'accent' && getTextAccent(node.command))) {
    return getChildRows(node);
  }
  if (node?.type === 'text' && (node.command === 'textmd' || node.command === 'textup' || getText(node.command)?.bareArgument
    || node.content.children.some((child) => child.type === 'declaration' || child.type === 'group' || child.type === 'text' || child.type === 'inlineMath' || child.type === 'box'
      || (child.type === 'accent' && getTextAccent(child.command))))) {
    return getChildRows(node);
  }
  if ((node?.type === 'text' || node?.type === 'group') && textSelectionMode(doc, { rowId: row.id, offset: 0 }) === 'text') {
    return getChildRows(node);
  }
  return undefined;
}

function bracketDecoration(node: FormulaNode | undefined): FormulaOverUnderNode | undefined {
  const base = node?.type === 'scripts' && node.base.children.length === 1 ? node.base.children[0] : node;
  if (base?.type !== 'overunder') return undefined;
  const noteRole = bracketNoteRole(base.command);
  return noteRole && !(node?.type === 'scripts' && node[noteRole]) ? base : undefined;
}

function decoratedBracketSlots(node: FormulaNode | undefined) {
  if (node?.type !== 'scripts') return undefined;
  const bracket = bracketDecoration(node);
  if (!bracket) return undefined;
  return [...getChildRows(bracket), ...getChildRows(node).slice(1)];
}

function decorationParent(doc: FormulaDoc, entry: FormulaRowEntry) {
  const parent = entry.parent!;
  if (bracketDecoration(parent.node)) {
    const outer = findRowEntry(doc.root, parent.row.id)?.parent;
    if (outer?.node.type === 'scripts' && bracketDecoration(outer.node) === parent.node) return outer;
  }
  return parent;
}

function moveCommandTab(
  doc: FormulaDoc,
  entry: FormulaRowEntry | undefined,
  offset: number,
  forward: boolean,
): FormulaCaretSelection | null {
  if (!entry) return null;
  const nodeAtCaret = entry.row.children[offset - Number(!forward)];
  const childSlots = editableCommandRows(doc, entry.row, nodeAtCaret);
  const childTarget = forward ? childSlots?.[0]?.row : childSlots?.at(-1)?.row;
  const parent = entry.parent && decorationParent(doc, entry);
  // Within a text scope, enter an adjacent nested wrapper or group before leaving the parent.
  if (childTarget && (nodeAtCaret?.type === 'text' || nodeAtCaret?.type === 'group' || nodeAtCaret?.type === 'box'
    || (nodeAtCaret?.type === 'overunder' && nodeAtCaret.command === 'underbar'))
    && textSelectionMode(doc, { rowId: entry.row.id, offset }) === 'text') {
    return { rowId: childTarget.id, offset: 0 };
  }
  if (parent) {
    const { node, row, index } = parent;
    const slots = node.type === 'stretchyArrow' ? getChildRows(node) : editableCommandRows(doc, row, node);
    if (slots) {
      const current = slots.findIndex((slot) => slot.row.id === entry.row.id);
      if (current !== -1) {
        const adjacent = slots[current + (forward ? 1 : -1)]?.row;
        return adjacent
          ? { rowId: adjacent.id, offset: 0 }
          : { rowId: row.id, offset: index + Number(forward) };
      }
    }
  }
  return childTarget ? { rowId: childTarget.id, offset: 0 } : null;
}

function findAdjacentPlaceholder(
  doc: FormulaDoc,
  selection: FormulaCaretSelection,
  forward: boolean,
): FormulaCaretSelection | null {
  const caret = clampSelection(doc, selection);
  const caretMarker = Symbol('caret');

  function* visit(row: FormulaRow, required: boolean): Generator<string | typeof caretMarker> {
    if (required && row.children.length === 0 && row.id !== caret.rowId) {
      yield row.id;
    }
    for (let offset = 0; offset <= row.children.length; offset += 1) {
      if (row.id === caret.rowId && offset === caret.offset) {
        yield caretMarker;
      }
      const child = row.children[offset];
      if (child) {
        for (const slot of getChildRows(child)) {
          yield* visit(slot.row, slotRequired(slot.role));
        }
      }
    }
  }

  let previous: string | null = null;
  let passedCaret = false;
  for (const target of visit(doc.root, false)) {
    if (target === caretMarker) {
      if (!forward) {
        return previous === null ? null : { rowId: previous, offset: 0 };
      }
      passedCaret = true;
    } else if (passedCaret) {
      return { rowId: target, offset: 0 };
    } else {
      previous = target;
    }
  }
  return null;
}

function replaceItems(
  doc: FormulaDoc,
  row: FormulaRow,
  start: number,
  end: number,
  nodes: FormulaNode[],
  selection: FormulaCaretSelection,
): FormulaCommandResult {
  const children = [...row.children.slice(0, start), ...nodes, ...row.children.slice(end)];
  return {
    doc: updateRow(doc, row.id, (oldRow) => ({ ...oldRow, children })),
    selection,
    changed: true,
  };
}
