import { createNodeId } from '../ids';
import type {
  FormulaDiagnostic,
  FormulaDiagnosticType,
  FormulaDoc,
  FormulaFractionNode,
  FormulaNode,
  FormulaRow,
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
const DIGIT = /^[0-9]$/;
const WHITESPACE = /\s/;

export function parseLatex(source: string): ParseLatexResult {
  const src = source ?? '';
  let cursor = 0;

  const skipWhitespace = (): void => {
    while (cursor < src.length && WHITESPACE.test(src[cursor])) {
      cursor += 1;
    }
  };

  const parseRow = (depth: number): FormulaRow => {
    const children: FormulaNode[] = [];
    for (;;) {
      skipWhitespace();
      if (cursor >= src.length) {
        if (depth > 0) {
          throw new ParseError(
            'unclosed-group',
            src.length,
            'expected a closing brace for the open group',
          );
        }
        return { type: 'row', id: createNodeId('row'), children };
      }
      const char = src[cursor];
      if (char === '}') {
        if (depth === 0) {
          throw new ParseError('unexpected-close', cursor, "unexpected '}'");
        }
        return { type: 'row', id: createNodeId('row'), children };
      }
      if (LETTER.test(char) || DIGIT.test(char)) {
        children.push({ type: 'symbol', id: createNodeId('sym'), value: char });
        cursor += 1;
        continue;
      }
      if (char === '\\') {
        const commandStart = cursor;
        const name = readCommandName();
        if (name === 'frac') {
          const numerator = parseGroup();
          const denominator = parseGroup();
          const fraction: FormulaFractionNode = {
            type: 'frac',
            id: createNodeId('frac'),
            numerator,
            denominator,
          };
          children.push(fraction);
          continue;
        }
        throw new ParseError(
          'unsupported-command',
          commandStart,
          `unsupported LaTeX command \\${name}`,
        );
      }
      throw new ParseError(
        'invalid-character',
        cursor,
        'character is outside the supported formula subset',
      );
    }
  };

  const readCommandName = (): string => {
    cursor += 1;
    if (cursor >= src.length) {
      return '';
    }
    if (!LETTER.test(src[cursor])) {
      const single = src[cursor];
      cursor += 1;
      return single;
    }
    const start = cursor;
    while (cursor < src.length && LETTER.test(src[cursor])) {
      cursor += 1;
    }
    return src.slice(start, cursor);
  };

  const parseGroup = (): FormulaRow => {
    skipWhitespace();
    if (cursor >= src.length || src[cursor] !== '{') {
      throw new ParseError(
        'unclosed-group',
        Math.min(cursor, src.length),
        'expected a braced group for \\frac',
      );
    }
    cursor += 1;
    const row = parseRow(1);
    cursor += 1;
    return row;
  };

  try {
    const root = parseRow(0);
    return { ok: true, doc: { type: 'doc', id: createNodeId('doc'), root } };
  } catch (error) {
    if (error instanceof ParseError) {
      return { ok: false, diagnostics: [{ type: error.type, position: error.position, message: error.message }] };
    }
    throw error;
  }
}
