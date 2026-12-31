import type { FormulaCaretSelection, FormulaCommandResult, FormulaDoc, FormulaSelection } from '../types';
import {
  clampSelection,
  findRowEntry,
  getSelectionRange,
  isActuarialTextSelection,
  textSelectionMode,
} from '../selection';
import { createTextSymbol, isFormulaTagCharacter, isTextCharacter, isTextInputCharacter } from '../text';
import { replaceRange, replaceSelection } from './range';
import {
  canAttachLiteralPrime,
  createLiteralPrime,
  createRow,
  createSymbol,
  createTypedSymbol,
  isFormulaCharacter,
  isOperatorNameCharacter,
  isPostfixPrime,
} from '../nodes';
import { isNumberingBlock } from './edit';
import { createNodeId } from '../ids';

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
