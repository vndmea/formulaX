import type {
  FormulaDelimiter,
  FormulaFractionNode,
  FormulaFractionVariant,
  FormulaNode,
  FormulaRow,
} from '../../types';
import { ParseError } from './cursor';
import { createNodeId } from '../../ids';
import { getDelimiter } from '../../delimiters';
import type { FractionLength } from '../../fraction';
import { readFractionLength, ZERO_FRACTION_LENGTH } from '../../fraction';
import type { FractionCommand, ParseReaders, ParseState } from './context';

export function createFractionReaders(
  state: ParseState,
  readers: () => Pick<
    ParseReaders,
    | 'matchStop'
    | 'parseArgument'
    | 'parseBracedRow'
    | 'parseOptionalIndex'
    | 'parseRequiredArgument'
    | 'readCommandName'
    | 'skipWhitespace'
  >,
) {
  const { src } = state;

  function parseFractionAtom(
    command: FractionCommand,
    start: number,
    stops: readonly string[],
  ): FormulaNode {
    switch (command) {
      case 'binom':
      case 'dbinom':
      case 'tbinom':
        return makeFraction({ command }, readers().parseRequiredArgument(stops), readers().parseRequiredArgument(stops));
      case 'cfrac': {
        const alignment = readContinuedAlignment();
        return makeFraction({ command, alignment }, readers().parseRequiredArgument(stops), readers().parseRequiredArgument(stops));
      }
      case 'genfrac': {
        const open = readFractionDelimiter('open');
        const close = readFractionDelimiter('close');
        const field = readFractionField();
        const length = field.text ? parseLength(field.text, field.start, field.end).length : undefined;
        const style = readFractionStyle();
        return makeFraction({ command, open, close, length, style }, readers().parseBracedRow(true), readers().parseBracedRow(true));
      }
      case 'over':
      case 'atop':
      case 'choose':
      case 'brace':
      case 'brack':
      case 'above':
        throw new ParseError('invalid-character', start, 'infix fraction requires a math row');
      case 'frac':
        return { type: 'frac', id: createNodeId('frac'), numerator: readers().parseBracedRow(true), denominator: readers().parseBracedRow(true) };
      case 'dfrac':
        return { type: 'frac', id: createNodeId('frac'), style: 'display', numerator: readers().parseBracedRow(true), denominator: readers().parseBracedRow(true) };
      case 'tfrac':
        return { type: 'frac', id: createNodeId('frac'), style: 'text', numerator: readers().parseBracedRow(true), denominator: readers().parseBracedRow(true) };
      case 'sqrt': {
        readers().skipWhitespace();
        const index = src[state.cursor] === '[' ? readers().parseOptionalIndex() : undefined;
        return { type: 'radical', id: createNodeId('radical'), index, body: readers().parseArgument(stops) };
      }
    }
  }

  function makeFraction(variant: FormulaFractionVariant, numerator: FormulaRow, denominator: FormulaRow): FormulaFractionNode {
    return { type: 'frac', id: createNodeId('frac'), variant, numerator, denominator };
  }

  function trimFractionField(text: string, start: number): { text: string; start: number } {
    const leading = /^[ \t\n\r\f\v]*/.exec(text)![0].length;
    return { text: text.slice(leading).replace(/[ \t\n\r\f\v]+$/, ''), start: start + leading };
  }

  function readFractionField(): { text: string; start: number; end: number } {
    readers().skipWhitespace();
    if (src[state.cursor] !== '{') {
      throw new ParseError('unclosed-group', state.cursor, 'expected a braced fraction parameter');
    }
    const start = ++state.cursor;
    let depth = 1;
    while (state.cursor < src.length) {
      const token = src[state.cursor];
      if (token === '\\') {
        readers().readCommandName();
        continue;
      }
      if (token === '{') depth += 1;
      if (token === '}' && --depth === 0) {
        const end = state.cursor++;
        return { ...trimFractionField(src.slice(start, end), start), end };
      }
      state.cursor += 1;
    }
    throw new ParseError('unclosed-group', state.cursor, 'expected } to close the fraction parameter');
  }

  function readContinuedAlignment(): 'l' | 'r' | 'c' | undefined {
    readers().skipWhitespace();
    if (src[state.cursor] !== '[') return undefined;
    const start = ++state.cursor;
    const end = src.indexOf(']', start);
    if (end === -1) throw new ParseError('unclosed-group', src.length, 'expected ] to close fraction alignment');
    const field = trimFractionField(src.slice(start, end), start);
    const value = field.text[0];
    if (value !== 'l' && value !== 'r' && value !== 'c') {
      throw new ParseError('invalid-character', field.start, 'expected fraction alignment l, r or c');
    }
    if (field.text.length !== 1) throw new ParseError('invalid-character', field.start + 1, 'expected one alignment letter');
    state.cursor = end + 1;
    return value;
  }

  function readFractionDelimiter(side: 'open' | 'close'): FormulaDelimiter | undefined {
    const field = readFractionField();
    if (!field.text || field.text === '.') return undefined;
    const token = /^\\(?:[A-Za-z]+|[\s\S])/.exec(field.text)?.[0] ?? field.text[0];
    const entry = getDelimiter(token);
    if (!entry?.sizeable || entry.mathClass !== side) {
      throw new ParseError('invalid-character', field.start, 'expected a sizeable ' + side + ' delimiter');
    }
    const rest = trimFractionField(field.text.slice(token.length), field.start + token.length);
    if (rest.text) throw new ParseError('invalid-character', rest.start, 'expected one fraction delimiter');
    return token as FormulaDelimiter;
  }

  function readFractionStyle(): '0' | '1' | '2' | '3' | undefined {
    const field = readFractionField();
    if (!field.text) return undefined;
    const value = field.text[0];
    if (value !== '0' && value !== '1' && value !== '2' && value !== '3') {
      throw new ParseError('invalid-character', field.start, 'expected fraction style 0, 1, 2 or 3');
    }
    if (field.text.length !== 1) throw new ParseError('invalid-character', field.start + 1, 'expected one style digit');
    return value;
  }

  function parseLength(text: string, start: number, end?: number): { length: FractionLength; consumed: number } {
    const result = readFractionLength(text, end !== undefined);
    if ('error' in result) {
      const position = result.error === text.length && end !== undefined ? end : start + result.error;
      throw new ParseError('invalid-character', position, result.message);
    }
    return result;
  }

  function readAboveLength(stops: readonly string[]): FractionLength {
    readers().skipWhitespace();
    if (state.cursor === src.length || stops.some(readers().matchStop) || readers().matchStop('\\\\')) {
      throw new ParseError('unclosed-group', state.cursor, 'expected a fraction length');
    }
    if (src[state.cursor] === '{') {
      const field = readFractionField();
      return field.text ? parseLength(field.text, field.start, field.end).length : ZERO_FRACTION_LENGTH;
    }
    const result = parseLength(src.slice(state.cursor), state.cursor);
    state.cursor += result.consumed;
    return result.length;
  }

  return { parseFractionAtom, makeFraction, readAboveLength };
}
