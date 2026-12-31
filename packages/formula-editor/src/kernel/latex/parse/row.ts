import type { ParseReaders, ParseState, RowOptions } from './context';
import type { FormulaFractionVariant, FormulaNode, FormulaRow, FormulaScriptRole } from '../../types';
import { canAttachLiteralPrime, canAttachScript, createRow } from '../../nodes';
import { ParseError, TEXT_CONTROL_WORD } from './cursor';
import { FRACTION_INFIX_COMMANDS } from '../../fraction';
import { isNumberingControl, isNumberingEnv } from '../../multiline-env';
import { createNodeId } from '../../ids';
import { getDeclaration } from '../../declarations';

export function createRowReaders(
  state: ParseState,
  readers: () => Pick<
    ParseReaders,
    | 'makeFraction'
    | 'matchStop'
    | 'matches'
    | 'parseAtom'
    | 'parsePrimeSuperscript'
    | 'readAboveLength'
    | 'skipWhitespace'
  >,
) {
  const { infixRows, src } = state;

  function parseRow(
    stops: readonly string[] = [],
    options: RowOptions = {},
    topLevel = false,
  ): FormulaRow {
    let children: FormulaNode[] = [];
    const completed: FormulaNode[] = [];
    const numberingControls: FormulaNode[] = [];
    let numerator: FormulaRow | undefined;
    let variant: FormulaFractionVariant | undefined;

    function finishSegment(): FormulaNode[] {
      return numerator && variant
        ? [readers().makeFraction(variant, numerator, createRow(children)), ...numberingControls]
        : children;
    }

    function finishRow(): FormulaRow {
      const segment = finishSegment();
      const row = createRow(completed.length ? [...completed, ...segment] : segment);
      if (variant && completed.length === 0) infixRows.add(row);
      return row;
    }

    for (;;) {
      readers().skipWhitespace();
      const stop = stops.find(readers().matchStop);
      if (stop !== undefined) {
        if (options.consume ?? true) {
          state.cursor += stop.length;
        }
        return finishRow();
      }
      if (state.cursor === src.length) {
        if (stops.length > 0 && !options.eofReturns) {
          throw new ParseError('unclosed-group', state.cursor, 'expected ' + stops.join(' or ') + ' to close the group');
        }
        return finishRow();
      }
      const token = src[state.cursor];
      const infix = token === '\\' && FRACTION_INFIX_COMMANDS.find((name) => readers().matches('\\' + name));
      if (infix) {
        if (options.stopAtInfix) return finishRow();
        if (variant) throw new ParseError('invalid-character', state.cursor, 'only one infix fraction per math row');
        state.cursor += infix.length + 1;
        variant = infix === 'above' ? { command: infix, length: readers().readAboveLength(stops) } : { command: infix };
        // Numbering controls annotate the row, not the numerator or denominator.
        const body: FormulaNode[] = [];
        for (const node of children) {
          (isNumberingControl(node) ? numberingControls : body).push(node);
        }
        numerator = createRow(body);
        children = [];
        continue;
      }
      if (token === "'" || readers().matches('\\rq')) {
        const previous = children.at(-1);
        const attach = token === "'" ? canAttachLiteralPrime(previous) : canAttachScript(previous);
        if (!attach && token !== "'") {
          throw new ParseError('missing-base', state.cursor, 'a prime requires a base');
        }
        if (previous?.type === 'scripts' && previous.sup) {
          throw new ParseError('duplicate-script', state.cursor, 'the base already has a superscript');
        }
        const sup = readers().parsePrimeSuperscript(stops);
        if (attach && previous) {
          children[children.length - 1] = previous.type === 'scripts'
            ? { ...previous, sup }
            : { type: 'scripts', id: createNodeId('scripts'), base: previous.type === 'group' ? previous.body : createRow([previous]), sup };
        } else {
          children.push({ type: 'scripts', id: createNodeId('scripts'), base: createRow(), sup });
        }
      } else if (token === '^' || token === '_') {
        const previous = children.at(-1);
        const position = state.cursor++;
        const role: FormulaScriptRole = token === '^' ? 'sup' : 'sub';
        if (!canAttachScript(previous)) {
          throw new ParseError('missing-base', position, 'a script requires a base');
        }
        if (previous.type === 'scripts' && previous[role]) {
          throw new ParseError('duplicate-script', position, 'the base already has this script');
        }
        const script = parseArgument(stops);
        children[children.length - 1] = previous.type === 'scripts'
          ? { ...previous, [role]: script }
          : {
              type: 'scripts', id: createNodeId('scripts'),
              base: previous.type === 'group' ? previous.body : createRow([previous]),
              ...(previous.type === 'group' && previous.body.children.length === 0 ? { explicitEmptyBase: true } : {}),
              [role]: script,
            };
      } else {
        const start = state.cursor;
        const atom = readers().parseAtom(stops, topLevel, variant !== undefined, options.numbering);
        if (atom.type === 'multiline' && isNumberingEnv(atom.env)) {
          if (children.length > 0 || completed.length > 0 || variant) {
            throw new ParseError('invalid-character', start, 'a numbered environment must be the entire formula');
          }
          readers().skipWhitespace();
          if (state.cursor < src.length) {
            throw new ParseError('invalid-character', state.cursor, 'a numbered environment must be the entire formula');
          }
        }
        if (atom.type === 'cr' && topLevel) {
          completed.push(...finishSegment(), atom);
          numerator = undefined;
          variant = undefined;
          children = [];
          numberingControls.length = 0;
        } else if (variant && isNumberingControl(atom)) {
          numberingControls.push(atom);
        } else {
          children.push(atom);
        }
      }
    }
  }

  function parseRequiredArgument(stops: readonly string[]): FormulaRow {
    readers().skipWhitespace();
    if (state.cursor === src.length || '})]'.includes(src[state.cursor]) || stops.some(readers().matchStop)
      || readers().matches('\\right') || readers().matches('\\end')) {
      throw new ParseError('unclosed-group', state.cursor, 'expected a mathematical argument');
    }
    return parseArgument(stops);
  }

  function parseArgument(stops: readonly string[]): FormulaRow {
    readers().skipWhitespace();
    if (src[state.cursor] === '{') return parseBracedRow();
    const position = state.cursor;
    const atom = readers().parseAtom(stops);
    if (atom.type === 'declaration') {
      throw new ParseError('invalid-character', position, 'a declaration requires a braced argument');
    }
    return createRow([atom]);
  }

  function parseBracedRow(fractionArgument = false): FormulaRow {
    readers().skipWhitespace();
    if (src[state.cursor] !== '{') {
      const command = fractionArgument ? TEXT_CONTROL_WORD.exec(src.slice(state.cursor))?.[1] : undefined;
      if (command && getDeclaration(command)) {
        throw new ParseError('invalid-character', state.cursor, 'a declaration requires a braced argument');
      }
      throw new ParseError('unclosed-group', state.cursor, 'expected a braced group');
    }
    state.cursor += 1;
    return parseRow(['}']);
  }

  function parseOptionalIndex(arrowLabel = false): FormulaRow {
    state.cursor += 1;
    const previous = state.inArrowLabel;
    state.inArrowLabel ||= arrowLabel;
    try {
      return parseRow([']']);
    } finally {
      state.inArrowLabel = previous;
    }
  }

  return { parseRow, parseRequiredArgument, parseArgument, parseBracedRow, parseOptionalIndex };
}
