import type {
  InlineMathReader,
  ParseReaders,
  ParseState,
  TextBoxScope,
  TextReadMode,
  TextReadResult,
} from './context';
import { ParseError, TEXT_CONTROL_WORD, WHITESPACE } from './cursor';
import type { FormulaBoxNode, FormulaNode, FormulaOverUnderNode, FormulaRow } from '../../types';
import { createNodeId } from '../../ids';
import { getTextAccent } from '../../accents';
import { foldTextAtoms, getText, isEscapedTextCharacter, readTextAtom } from '../../text';
import { createCommandSymbol, createRow, createSymbol } from '../../nodes';
import {
  makeBox,
  readBoxOption,
  readColorParameter,
  readRaiseDistance,
  readRule,
  readVerbatim,
  RULE_WHITESPACE,
} from './decor';
import { boxBodyMode, getBoxCommand } from '../../box';
import { getDeclaration } from '../../declarations';

export function readBracedTextRow(
  source: string, offset: number, mode: TextReadMode, readInline: InlineMathReader, boxScope?: TextBoxScope,
): TextReadResult {
  let cursor = offset;
  while (cursor < source.length && WHITESPACE.test(source[cursor])) cursor += 1;
  if (source[cursor] !== '{') {
    throw new ParseError('unclosed-group', cursor, 'expected a braced group');
  }
  return readTextRow(source, cursor + 1, mode, true, readInline, false, boxScope);
}

export function readUnderbar(source: string, offset: number, mode: TextReadMode, readInline: InlineMathReader, boxScope?: TextBoxScope): {
  node: FormulaOverUnderNode;
  end: number;
} {
  let cursor = offset;
  while (cursor < source.length && WHITESPACE.test(source[cursor])) cursor += 1;
  const glyph = source[cursor];
  const textMode = mode === 'paste' ? 'paste' : 'latex';
  const result = glyph === '{'
    ? readTextRow(source, cursor + 1, textMode, true, readInline, false, boxScope)
    : readBareUnderbarBody(source, cursor, readInline, boxScope);
  return {
    node: { type: 'overunder', id: createNodeId('overunder'), command: 'underbar', base: result.row },
    end: result.end,
  };
}

function readBareUnderbarBody(source: string, cursor: number, readInline: InlineMathReader, boxScope: TextBoxScope | undefined): TextReadResult {
  const glyph = source[cursor];
  if (glyph === undefined || glyph === '}') {
    throw new ParseError('unclosed-group', cursor, 'expected a text argument');
  }
  if (glyph === '\\' && getTextAccent(TEXT_CONTROL_WORD.exec(source.slice(cursor))?.[1] ?? source[cursor + 1] ?? '')) {
    return readTextAccentArgument(source, cursor, 'latex', readInline, boxScope);
  }
  if (glyph !== '\\' || isEscapedTextCharacter(source[cursor + 1] ?? '') || source[cursor + 1] === ' ') {
    const atom = readTextAtom(source, cursor, 'latex');
    if (atom && 'node' in atom) return { row: createRow([atom.node]), end: atom.end };
  }
  throw new ParseError('invalid-character', cursor, 'expected one literal text character or a braced argument');
}

function readTextCommand(source: string, offset: number, mode: TextReadMode, readInline: InlineMathReader, boxScope?: TextBoxScope): {
  node: FormulaNode;
  end: number;
} | undefined {
  const word = TEXT_CONTROL_WORD.exec(source.slice(offset));
  const command = word?.[1] ?? source[offset + 1] ?? '';
  const end = offset + (word?.[0].length ?? 2);
  const accent = getTextAccent(command);
  if (accent) {
    const argument = readTextAccentArgument(source, end, mode === 'paste' ? 'paste' : 'latex', readInline, boxScope);
    return { node: { type: 'accent', id: createNodeId('accent'), command: accent, base: argument.row }, end: argument.end };
  }
  if (command === 'underbar') return readUnderbar(source, end, mode, readInline, boxScope);
  if (command === 'verb') return readVerbatim(source, offset + 5);
  if (command === '(') {
    const { row, end: close } = readInline(end);
    return { node: { type: 'inlineMath', id: createNodeId('inlineMath'), body: row }, end: close };
  }
  if (command === ')') throw new ParseError('invalid-character', offset, 'unexpected inline math closer');
  const text = getText(command);
  if (text?.bareArgument) {
    const group = readTextAccentArgument(source, end, mode === 'paste' ? 'paste' : 'latex', readInline, boxScope);
    return { node: { type: 'text', id: createNodeId('text'), command: text.command, content: group.row }, end: group.end };
  }
  const box = getBoxCommand(command);
  if (box && boxBodyMode(box) !== 'math') return readTextBox(source, end, box, mode, readInline, boxScope);
  if (mode === 'literal' && !boxScope) return undefined;
  if (command === 'rule') return readRule(source, end);
  if (boxScope && (command === 'textcolor' || command === 'colorbox' || command === 'fcolorbox')) {
    const first = readColorParameter(source, end);
    const background = command === 'fcolorbox' ? readColorParameter(source, first.end) : first;
    const group = readBracedTextRow(source, background.end, mode, readInline, boxScope);
    const node: FormulaNode = command === 'textcolor'
      ? { type: 'color', id: createNodeId('color'), command, color: background.color, body: group.row, textBody: true }
      : { type: 'colorBox', id: createNodeId('colorBox'), background: background.color, body: group.row,
          ...(command === 'fcolorbox' ? { border: first.color } : {}) };
    return { node, end: group.end };
  }

  const declaration = getDeclaration(command);
  if (declaration) {
    return { node: { type: 'declaration', id: createNodeId('declaration'), command: declaration.command }, end };
  }
  if (text) {
    const group = readBracedTextRow(source, end, mode, readInline, boxScope);
    return { node: { type: 'text', id: createNodeId('text'), command: text.command, content: group.row }, end: group.end };
  }
  return undefined;
}

export function readTextAccentArgument(
  source: string, offset: number, mode: TextReadMode, readInline: InlineMathReader, boxScope?: TextBoxScope,
): TextReadResult {
  const glyph = source[offset];
  if (glyph === '{') return readTextRow(source, offset + 1, mode, true, readInline, false, boxScope);
  if (glyph === undefined || glyph === '}') {
    throw new ParseError('unclosed-group', offset, 'expected a text accent argument');
  }
  if (WHITESPACE.test(glyph)) {
    return { row: createRow([createCommandSymbol(' ', 'space')]), end: offset + 1 };
  }
  if (glyph === '$' && boxScope === 'explicit') {
    const inline = readInline(offset + 1, '$');
    return { row: createRow([{ type: 'inlineMath', id: createNodeId('inlineMath'), body: inline.row }]), end: inline.end };
  }
  const command = glyph === '\\' ? readTextCommand(source, offset, mode, readInline, boxScope) : undefined;
  const atom = command ?? readTextAtom(source, offset, mode);
  if (atom && 'diagnostic' in atom) {
    const { type, position, message } = atom.diagnostic;
    throw new ParseError(type, position, message);
  }
  if (atom) return { row: createRow([atom.node]), end: atom.end };
  if (glyph === '\\') throw new ParseError('unsupported-command', offset, 'unsupported text accent argument');
  throw new ParseError('invalid-character', offset, 'expected a supported text character');
}

function readTextBoxArgument(
  source: string, offset: number, mode: TextReadMode, readInline: InlineMathReader, boxScope: TextBoxScope | undefined,
): TextReadResult {
  const start = offset + RULE_WHITESPACE.exec(source.slice(offset))![0].length;
  return readTextAccentArgument(source, start, mode === 'paste' ? 'paste' : 'latex', readInline, boxScope);
}

export function readTextBox(
  source: string, offset: number, command: FormulaBoxNode['command'], mode: TextReadMode,
  readInline: InlineMathReader, boxScope?: TextBoxScope,
): { node: FormulaBoxNode; end: number } {
  if (command === 'mathstrut') return { node: { type: 'box', id: createNodeId('box'), command }, end: offset };
  if (command === 'raisebox') {
    const distance = readRaiseDistance(source, offset);
    const body = readTextBoxArgument(source, distance.end, mode, readInline, 'explicit');
    return {
      node: { type: 'box', id: createNodeId('box'), command, body: body.row, bodyMode: 'text', distance: distance.length },
      end: body.end,
    };
  }
  const options = readBoxOption(source, offset, command);
  const body = readTextBoxArgument(
    source, options.end, mode, readInline, boxBodyMode(command) === 'text' ? 'explicit' : boxScope ?? 'ambient',
  );
  return { node: makeBox(command, body.row, 'text', options.option), end: body.end };
}

export function readTextRow(
  source: string, offset: number, mode: TextReadMode, braced: boolean,
  readInline: InlineMathReader, allowPlus = false, boxScope?: TextBoxScope,
): TextReadResult {
  const nodes: FormulaNode[] = [];
  const end = braced ? source.length : source.trimEnd().length;
  let cursor = offset;
  while (cursor < end) {
    const glyph = source[cursor];
    if (braced && glyph === '}') {
      return { row: createRow(foldTextAtoms(nodes)), end: cursor + 1 };
    }
    if ((mode !== 'literal' || boxScope) && glyph === '{') {
      const group = readTextRow(source, cursor + 1, mode, true, readInline, allowPlus, boxScope);
      nodes.push({ type: 'group', id: createNodeId('group'), body: group.row });
      cursor = group.end;
      continue;
    }
    if (glyph === '$' && boxScope === 'explicit') {
      const inline = readInline(cursor + 1, '$');
      nodes.push({ type: 'inlineMath', id: createNodeId('inlineMath'), body: inline.row });
      cursor = inline.end;
      continue;
    }
    const command = glyph === '\\' ? readTextCommand(source, cursor, mode, readInline, boxScope) : undefined;
    if (command) {
      nodes.push(command.node);
      cursor = command.end;
      continue;
    }
    const atom = glyph === '+' && allowPlus
      ? { node: createSymbol(glyph), end: cursor + 1 }
      : readTextAtom(source, cursor, mode);
    if (atom && 'diagnostic' in atom) {
      const { type, position, message } = atom.diagnostic;
      throw new ParseError(type, position, message);
    }
    if (atom) {
      nodes.push(atom.node);
      cursor = atom.end;
      continue;
    }
    if (!braced || mode === 'paste') {
      throw new ParseError('invalid-character', cursor, 'cannot paste this content in text mode');
    }
    if (glyph === '\\') {
      throw new ParseError('unsupported-command', cursor, 'unsupported command in text content');
    }
    throw new ParseError('invalid-character', cursor, 'expected a supported text character');
  }
  if (braced) {
    throw new ParseError('unclosed-group', cursor, 'expected } to close the text group');
  }
  return { row: createRow(foldTextAtoms(nodes)), end: cursor };
}

export function createTextReaders(state: ParseState, readers: () => Pick<ParseReaders, 'parseRow'>) {
  const { src } = state;

  function readInlineMath(offset: number, closer: '\\)' | '$' = '\\)'): TextReadResult {
    const previousDepth = state.leftRightDepth;
    state.leftRightDepth = 0;
    state.inlineMathDepth += 1;
    state.cursor = offset;
    try {
      const row = readers().parseRow([closer, '}'], { consume: false });
      if (!src.startsWith(closer, state.cursor)) {
        throw new ParseError('unclosed-group', state.cursor, 'expected an inline math closer');
      }
      return { row, end: state.cursor + closer.length };
    } finally {
      state.inlineMathDepth -= 1;
      state.leftRightDepth = previousDepth;
    }
  }

  function parseTextContent(allowTextCommands = false): FormulaRow {
    const { row, end } = readBracedTextRow(src, state.cursor, allowTextCommands ? 'latex' : 'literal', readInlineMath);
    state.cursor = end;
    return row;
  }

  return { readInlineMath, parseTextContent };
}
