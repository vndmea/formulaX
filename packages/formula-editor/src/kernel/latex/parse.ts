import { createNodeId } from '../ids';
import { canAttachScript, closeDelimiter, createRow, createSymbol, isFormulaCharacter } from '../nodes';
import type {
  FormulaDiagnostic,
  FormulaDiagnosticType,
  FormulaDoc,
  FormulaNode,
  FormulaRow,
  FormulaScriptRole,
} from '../types';

export type ParseLatexResult =
  | { ok: true; doc: FormulaDoc }
  | { ok: false; diagnostics: FormulaDiagnostic[] };

class ParseError extends Error {
  constructor(
    readonly type: FormulaDiagnosticType,
    readonly position: number,
    message: string,
  ) {
    super(message);
  }
}

const LETTER = /^[A-Za-z]$/;
const WHITESPACE = /\s/;

export function parseLatex(source: string): ParseLatexResult {
  const src = source ?? '';
  let cursor = 0;

  function skipWhitespace(): void {
    while (cursor < src.length && WHITESPACE.test(src[cursor])) {
      cursor += 1;
    }
  }

  function matches(end: string): boolean {
    return src.startsWith(end, cursor)
      && (!end.startsWith('\\') || !LETTER.test(src[cursor + end.length] ?? ''));
  }

  function parseRow(end?: string): FormulaRow {
    const children: FormulaNode[] = [];
    for (;;) {
      skipWhitespace();
      if (end && matches(end)) {
        cursor += end.length;
        return createRow(children);
      }
      if (cursor === src.length) {
        if (end) {
          throw new ParseError('unclosed-group', cursor, 'expected ' + end + ' to close the group');
        }
        return createRow(children);
      }
      const token = src[cursor];
      if (token === '^' || token === '_') {
        const previous = children.at(-1);
        const position = cursor++;
        const role: FormulaScriptRole = token === '^' ? 'sup' : 'sub';
        if (!canAttachScript(previous)) {
          throw new ParseError('missing-base', position, 'a script requires a base');
        }
        if (previous.type === 'scripts' && previous[role]) {
          throw new ParseError('duplicate-script', position, 'the base already has this script');
        }
        const script = parseArgument();
        children[children.length - 1] = previous.type === 'scripts'
          ? { ...previous, [role]: script }
          : { type: 'scripts', id: createNodeId('scripts'), base: previous.type === 'group' ? previous.body : createRow([previous]), [role]: script };
      } else {
        children.push(parseAtom());
      }
    }
  }

  function parseAtom(): FormulaNode {
    const start = cursor;
    const char = src[cursor];
    if (isFormulaCharacter(char)) {
      cursor += 1;
      return createSymbol(char);
    }
    if (char === '{') {
      return { type: 'group', id: createNodeId('group'), body: parseBracedRow() };
    }
    if (char === '(' || char === '[') {
      cursor += 1;
      const body = parseRow(closeDelimiter[char]);
      return { type: 'delimiters', id: createNodeId('delimiters'), open: char, stretchy: false, body };
    }
    if (char === '}' || char === ')' || char === ']') {
      throw new ParseError('unexpected-close', start, 'unexpected ' + char);
    }
    if (char !== '\\') {
      throw new ParseError('invalid-character', start, 'expected a supported formula item');
    }
    const command = readCommandName();
    switch (command) {
      case 'frac':
        return { type: 'frac', id: createNodeId('frac'), numerator: parseBracedRow(), denominator: parseBracedRow() };
      case 'sqrt': {
        skipWhitespace();
        const index = src[cursor] === '[' ? parseOptionalIndex() : undefined;
        return { type: 'radical', id: createNodeId('radical'), index, body: parseArgument() };
      }
      case 'left': {
        skipWhitespace();
        const open = src[cursor];
        if (open !== '(' && open !== '[') {
          throw new ParseError('invalid-character', cursor, 'expected a supported opening delimiter');
        }
        cursor += 1;
        const body = parseRow('\\right');
        skipWhitespace();
        if (src[cursor] !== closeDelimiter[open]) {
          throw new ParseError('unexpected-close', cursor, 'expected a matching delimiter');
        }
        cursor += 1;
        return { type: 'delimiters', id: createNodeId('delimiters'), open, stretchy: true, body };
      }
      case 'right':
        throw new ParseError('unexpected-close', start, 'unexpected \\right');
      default:
        throw new ParseError('unsupported-command', start, 'unsupported LaTeX command \\' + command);
    }
  }

  function parseOptionalIndex(): FormulaRow {
    cursor += 1;
    return parseRow(']');
  }

  function parseArgument(): FormulaRow {
    skipWhitespace();
    return src[cursor] === '{' ? parseBracedRow() : createRow([parseAtom()]);
  }

  function parseBracedRow(): FormulaRow {
    skipWhitespace();
    if (src[cursor] !== '{') {
      throw new ParseError('unclosed-group', cursor, 'expected a braced group');
    }
    cursor += 1;
    return parseRow('}');
  }

  function readCommandName(): string {
    cursor += 1;
    const start = cursor;
    if (cursor < src.length && !LETTER.test(src[cursor])) {
      cursor += 1;
    } else {
      while (cursor < src.length && LETTER.test(src[cursor])) {
        cursor += 1;
      }
    }
    return src.slice(start, cursor);
  }

  try {
    return { ok: true, doc: { type: 'doc', id: createNodeId('doc'), root: parseRow() } };
  } catch (error) {
    if (error instanceof ParseError) {
      return { ok: false, diagnostics: [{ type: error.type, position: error.position, message: error.message }] };
    }
    throw error;
  }
}
