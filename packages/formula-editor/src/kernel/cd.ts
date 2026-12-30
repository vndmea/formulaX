import { createNodeId } from './ids';
import { tokenizeLatex } from './latex/gullet';
import type { FormulaRow } from './types';

type LabeledDelimiter = '>' | '<' | 'V' | 'A';
type UnlabeledDelimiter = '=' | '|' | '.';
type CdDelimiter = LabeledDelimiter | UnlabeledDelimiter;
type CdSeparator = '\\\\' | '\\cr' | '&';

export type CdArrow = { kind: 'arrow'; id: string } & (
  | { delimiter: LabeledDelimiter; labels: [FormulaRow, FormulaRow] }
  | { delimiter: UnlabeledDelimiter; labels?: undefined }
);

export type CdCell = { kind: 'object'; row: FormulaRow } | CdArrow;

export interface FormulaCdNode {
  type: 'cd';
  id: string;
  rows: CdCell[][];
  separators: CdSeparator[];
}

interface CdParser {
  readRow(offset: number, stops: readonly string[], labelDelimiter?: LabeledDelimiter): { row: FormulaRow; end: number };
  readEnd(offset: number): { name: string; end: number };
  isTokenBoundary?(offset: number): boolean;
  fail(type: 'invalid-character' | 'unclosed-environment' | 'mismatched-environment', offset: number, message: string): never;
}

const CD_SEPARATORS = ['\\\\', '\\cr', '&'] as const;
const CD_BOUNDARIES = ['@', ...CD_SEPARATORS, '\\end'];
const ARROW_DIRECTION = {
  '>': 'right', '<': 'left', V: 'down', A: 'up', '=': 'equal', '|': 'parallel', '.': 'gap',
} satisfies Record<CdDelimiter, string>;

export function parseCd(source: string, bodyStart: number, parser: CdParser): { node: FormulaCdNode; end: number } {
  let cursor = bodyStart;
  const rows: CdCell[][] = [];
  const separators: CdSeparator[] = [];

  function skipWhitespace(): void {
    while (cursor < source.length && /\s/.test(source[cursor])) cursor += 1;
  }

  function matchesWord(word: string): boolean {
    const end = cursor + word.length;
    return source.startsWith(word, cursor) && (
      !/[A-Za-z]/.test(source[end] ?? '') || parser.isTokenBoundary?.(end) === true
    );
  }

  function readSeparator(): CdSeparator | undefined {
    return CD_SEPARATORS.find((candidate) => candidate === '\\cr'
      ? matchesWord(candidate) : source.startsWith(candidate, cursor));
  }

  function readLabel(delimiter: LabeledDelimiter): FormulaRow {
    const label = parser.readRow(cursor, [delimiter, ...CD_BOUNDARIES], delimiter);
    cursor = label.end;
    if (source[cursor] !== delimiter) {
      parser.fail('invalid-character', cursor, `expected ${delimiter} to close the CD arrow label`);
    }
    cursor += 1;
    return label.row;
  }

  function readArrow(): CdArrow {
    cursor += 1;
    skipWhitespace();
    const delimiter = source[cursor];
    switch (delimiter) {
      case '>': case '<': case 'V': case 'A':
        cursor += 1;
        return { kind: 'arrow', id: createNodeId(`cd-arrow-${ARROW_DIRECTION[delimiter]}`), delimiter,
          labels: [readLabel(delimiter), readLabel(delimiter)] };
      case '=': case '|': case '.':
        cursor += 1;
        return { kind: 'arrow', id: createNodeId(`cd-arrow-${ARROW_DIRECTION[delimiter]}`), delimiter };
      default: return parser.fail('invalid-character', cursor, 'expected a CD arrow type after @');
    }
  }

  for (;;) {
    const objects = rows.length % 2 === 0;
    const row: CdCell[] = [];
    for (;;) {
      skipWhitespace();
      if (objects) {
        const object = parser.readRow(cursor, CD_BOUNDARIES);
        row.push({ kind: 'object', row: object.row });
        cursor = object.end;
      }
      if (source[cursor] !== '@') break;
      row.push(readArrow());
    }
    rows.push(row);

    const separator = readSeparator();
    if (separator) {
      cursor += separator.length;
      if (separator === '\\\\' && source[cursor] === '[') {
        parser.fail('invalid-character', cursor, 'a CD row does not accept an optional distance');
      }
      separators.push(separator);
      continue;
    }
    if (matchesWord('\\end')) {
      const close = parser.readEnd(cursor);
      if (close.name !== 'CD') {
        parser.fail('mismatched-environment', cursor, `\\end{${close.name}} does not match \\begin{CD}`);
      }
      const trailingEmpty = row.length === 0 || (
        row.length === 1 && row[0].kind === 'object' && row[0].row.children.length === 0
      );
      if (rows.length > 1 && trailingEmpty) {
        rows.pop();
        separators.pop();
      }
      return { node: { type: 'cd', id: createNodeId('cd'), rows, separators }, end: close.end };
    }
    if (cursor === source.length) {
      parser.fail('unclosed-environment', cursor, '\\begin{CD} is not closed');
    }
    parser.fail('invalid-character', cursor, 'a CD connection row contains only arrows');
  }
}

export function cdChildRows(node: FormulaCdNode): { role: 'cell'; row: FormulaRow }[] {
  return node.rows.flatMap((row) => row.flatMap((cell) => {
    const rows = cell.kind === 'object' ? [cell.row] : cell.labels ?? [];
    return rows.map((child) => ({ role: 'cell', row: child }));
  }));
}

export function updateCdRows(node: FormulaCdNode, update: (row: FormulaRow) => FormulaRow): FormulaCdNode {
  let changed = false;
  const rows = node.rows.map((row) => row.map((cell): CdCell => {
    if (cell.kind === 'object') {
      const object = update(cell.row);
      if (object === cell.row) return cell;
      changed = true;
      return { ...cell, row: object };
    }
    if (!cell.labels) return cell;
    const [first, second] = cell.labels;
    const nextFirst = update(first);
    const nextSecond = update(second);
    if (nextFirst === first && nextSecond === second) return cell;
    changed = true;
    return { ...cell, labels: [nextFirst, nextSecond] };
  }));
  return changed ? { ...node, rows } : node;
}

function serializeLabel(label: string, delimiter: LabeledDelimiter): string {
  const tokens = tokenizeLatex(label);
  let depth = 0;
  for (const token of tokens) {
    if (token.kind === 'groupStart') depth += 1;
    else if (token.kind === 'groupEnd') depth -= 1;
    else if (depth === 0 && token.kind === 'char' && token.raw === delimiter) {
      // A user can type the delimiter in a label after importing the diagram.
      return '{' + label + '}';
    }
  }
  const last = tokens.at(-1);
  return /[A-Za-z]/.test(delimiter) && last?.kind === 'command' && /^\\[A-Za-z]+$/.test(last.raw)
    ? label + ' ' : label;
}

export function serializeCd(node: FormulaCdNode, serializeRow: (row: FormulaRow) => string): string {
  let body = '';
  for (const [index, row] of node.rows.entries()) {
    const contents = row.map((cell) => {
      if (cell.kind === 'object') return serializeRow(cell.row);
      const { delimiter, labels } = cell;
      if (!labels) return '@' + delimiter;
      return '@' + delimiter + labels.map((label) => serializeLabel(serializeRow(label), delimiter) + delimiter).join('');
    }).join('');
    const separator = node.separators[index - 1];
    if (separator !== undefined) body += separator === '\\cr' && /^[A-Za-z]/.test(contents) ? '\\cr ' : separator;
    body += contents;
  }
  return '\\begin{CD}' + body + '\\end{CD}';
}
