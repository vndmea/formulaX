import { ParseError, WHITESPACE } from './cursor';
import { parseColorValue } from '../../color';
import type { FormulaBoxNode, FormulaNode, FormulaRow, FormulaRuleNode } from '../../types';
import type { FractionLength } from '../../fraction';
import { readTexLength, ZERO_FRACTION_LENGTH } from '../../fraction';
import { createNodeId } from '../../ids';
import { scanVerbatim } from '../verbatim';

export const RULE_WHITESPACE = /^[ \t\r\n\f\v]*/;

const RULE_FIELD_BOUNDARY = /^(?:[}\]&)]|\\\\|\\\)|\\(?:right|middle|end)(?![A-Za-z]))/;

export function readColorParameter(source: string, offset: number): { color: string; end: number } {
  let start = offset;
  while (start < source.length && WHITESPACE.test(source[start])) start += 1;
  if (source[start] !== '{') throw new ParseError('unclosed-group', start, 'expected a braced color');
  start += 1;
  const end = source.indexOf('}', start);
  if (end < 0) throw new ParseError('unclosed-group', source.length, 'expected } to close the color group');
  const parsed = parseColorValue(source.slice(start, end));
  if (!parsed.ok) throw new ParseError('invalid-color', start, 'invalid color value');
  return { color: parsed.color, end: end + 1 };
}

export function readRule(source: string, offset: number): { node: FormulaRuleNode; end: number } {
  let cursor = offset;
  const skipWhitespace = () => { cursor += RULE_WHITESPACE.exec(source.slice(cursor))![0].length; };

  function readLength(field: 'raise' | 'width' | 'height'): FractionLength {
    skipWhitespace();
    const first = source[cursor];
    const closing = field === 'raise' ? ']' : first === '{' ? '}' : undefined;
    if (first === undefined || RULE_FIELD_BOUNDARY.test(source.slice(cursor))) {
      throw new ParseError('unclosed-group', cursor, 'expected a rule ' + field);
    }
    if (closing) {
      cursor += 1;
      skipWhitespace();
    }
    const end = closing ? source.indexOf(closing, cursor) : source.length;
    if (end < 0) throw new ParseError('unclosed-group', source.length, 'expected ' + closing + ' to close the rule ' + field);
    if (cursor === end && field !== 'raise' && closing) {
      cursor = end + 1;
      return ZERO_FRACTION_LENGTH;
    }
    const parsed = readTexLength(source.slice(cursor, end), closing !== undefined, 'rule');
    if ('error' in parsed) throw new ParseError('invalid-character', cursor + parsed.error, parsed.message);
    if (field !== 'raise' && parsed.length.coefficient < 0) {
      throw new ParseError('invalid-character', cursor, 'rule ' + field + ' cannot be negative');
    }
    cursor = closing ? end + 1 : cursor + parsed.consumed;
    return parsed.length;
  }

  skipWhitespace();
  const raise = source[cursor] === '[' ? readLength('raise') : undefined;
  const width = readLength('width');
  const height = readLength('height');
  return { node: { type: 'rule', id: createNodeId('rule'), width, height, ...(raise ? { raise } : {}) }, end: cursor };
}

export function readVerbatim(source: string, offset: number): { node: FormulaNode; end: number } {
  const result = scanVerbatim(source, offset);
  if ('diagnostic' in result) {
    const { type, position, message } = result.diagnostic;
    throw new ParseError(type, position, message);
  }
  const { end, ...literal } = result;
  return { node: { type: 'verbatim', id: createNodeId('verbatim'), ...literal }, end };
}

export function readBoxOption(source: string, offset: number, command: FormulaBoxNode['command']): { end: number; option?: string } {
  let cursor = offset + RULE_WHITESPACE.exec(source.slice(offset))![0].length;
  if (command !== 'smash' || source[cursor] !== '[') return { end: cursor };
  let option = '';
  for (cursor += 1; cursor < source.length; cursor += 1) {
    const glyph = source[cursor];
    if (glyph === ']') return { end: cursor + 1, option };
    if (glyph === 't' || glyph === 'b') option += glyph;
    else if (!/^[ \t\r\n\f\v]$/.test(glyph)) throw new ParseError('invalid-character', cursor, 'invalid smash option');
  }
  throw new ParseError('unclosed-group', cursor, 'expected ] to close the smash option');
}

export function readRaiseDistance(source: string, offset: number): { length: FractionLength; end: number } {
  let start = offset + RULE_WHITESPACE.exec(source.slice(offset))![0].length;
  if (source[start] === undefined || RULE_FIELD_BOUNDARY.test(source.slice(start))) {
    throw new ParseError('unclosed-group', start, 'expected a raisebox distance');
  }
  const braced = source[start] === '{';
  if (braced) {
    start += 1;
    start += RULE_WHITESPACE.exec(source.slice(start))![0].length;
  }
  const close = braced ? source.indexOf('}', start) : source.length;
  if (close < 0) throw new ParseError('unclosed-group', source.length, 'expected } to close the raisebox distance');
  const length = start === close && braced
    ? { length: ZERO_FRACTION_LENGTH, consumed: 0 }
    : readTexLength(source.slice(start, close), braced, 'rule');
  if ('error' in length) throw new ParseError('invalid-character', start + length.error, length.message);
  const end = braced ? close + 1 : start + length.consumed;
  const bodyStart = end + RULE_WHITESPACE.exec(source.slice(end))![0].length;
  if (source[bodyStart] === '[') {
    throw new ParseError('invalid-character', bodyStart, 'optional height or depth is not supported for raisebox');
  }
  return { length: length.length, end: bodyStart };
}

export function makeBox(
  command: Exclude<FormulaBoxNode['command'], 'mathstrut' | 'raisebox'>,
  body: FormulaRow, bodyMode: 'math' | 'text', option?: string,
): FormulaBoxNode {
  const box = { type: 'box' as const, id: createNodeId('box'), body, bodyMode };
  if (command === 'smash') return { ...box, command, option };
  return { ...box, command };
}
