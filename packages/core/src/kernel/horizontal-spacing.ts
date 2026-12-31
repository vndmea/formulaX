import { readTexLength, ZERO_FRACTION_LENGTH } from './fraction';
import { createNodeId } from './ids';
import type { FormulaDiagnostic, FormulaSpacingNode, SpacingCommand } from './types';

export const HORIZONTAL_SPACING = {
  ' ': { em: 0.25, text: 'space' },
  '>': { em: 4 / 18 },
  space: { em: 0.25, text: 'space' },
  nobreakspace: { em: 0.25, text: 'space' },
  negmedspace: { em: -4 / 18, text: -0.2222 },
  negthickspace: { em: -5 / 18, text: -0.277 },
  kern: { units: 'non-mu', text: true, empty: true },
  mkern: { units: 'mu' },
  mskip: { units: 'mu' },
  hskip: { units: 'non-mu', text: true, empty: true },
  hspace: { units: 'non-mu', text: true, braced: true },
} as const satisfies Partial<Record<SpacingCommand, HorizontalSpacing>>;

interface HorizontalSpacing {
  em?: number;
  text?: 'space' | number | true;
  units?: 'mu' | 'non-mu';
  empty?: boolean;
  braced?: boolean;
}

export function getHorizontalSpacing(command: string): HorizontalSpacing | undefined {
  return Object.hasOwn(HORIZONTAL_SPACING, command)
    ? HORIZONTAL_SPACING[command as keyof typeof HORIZONTAL_SPACING] : undefined;
}

type ScanResult = { node: FormulaSpacingNode; end: number } | { diagnostic: FormulaDiagnostic };
const ASCII_SPACE = /[ \t\n\r\f\v]/;
const CONTROL_SEQUENCE = /^\\([A-Za-z]+|[^\r\n])/;
const LENGTH_BOUNDARY = /^(?:[}\]&)]|\\\\|\\(?:right|middle|end)(?![A-Za-z]))/;

function skipSpaces(source: string, start: number): number {
  let end = start;
  while (end < source.length && ASCII_SPACE.test(source[end])) end += 1;
  return end;
}

function error(type: FormulaDiagnostic['type'], position: number, message: string): ScanResult {
  return { diagnostic: { type, position, message } };
}

export function readHorizontalSpacing(
  source: string,
  start: number,
  mode: 'math' | 'latex' | 'paste',
): ScanResult | undefined {
  if (source[start] !== '\\') return undefined;
  const match = CONTROL_SEQUENCE.exec(source.slice(start));
  if (!match) return undefined;
  const command = match[1] as keyof typeof HORIZONTAL_SPACING;
  const entry = getHorizontalSpacing(command);
  if (!entry || (command === 'space' && mode !== 'math')) return undefined;
  if (mode !== 'math' && entry.text === undefined) {
    return error(mode === 'paste' ? 'invalid-character' : 'unsupported-command', start, 'spacing command requires math mode');
  }

  const afterCommand = start + match[0].length;
  if (!entry.units) {
    const end = /^[A-Za-z]/.test(command) ? skipSpaces(source, afterCommand) : afterCommand;
    return { node: { type: 'spacing', id: createNodeId('spacing'), command }, end };
  }

  const argument = skipSpaces(source, afterCommand);
  const braced = source[argument] === '{';
  if (entry.braced && source[argument] === '*') {
    return error('invalid-character', argument, 'unsupported spacing command suffix');
  }
  if ((!braced && entry.braced) || argument === source.length || LENGTH_BOUNDARY.test(source.slice(argument))) {
    return error('unclosed-group', argument, 'expected a spacing length');
  }

  const valueStart = braced ? skipSpaces(source, argument + 1) : argument;
  const close = braced ? source.indexOf('}', valueStart) : source.length;
  if (close === -1) return error('unclosed-group', source.length, 'expected } to close the spacing length');
  if (valueStart === close && entry.empty) {
    return { node: { type: 'spacing', id: createNodeId('spacing'), command, length: ZERO_FRACTION_LENGTH }, end: close + 1 };
  }

  const parsed = readTexLength(source.slice(valueStart, close), braced, 'spacing', entry.units);
  if ('error' in parsed) return error('invalid-character', valueStart + parsed.error, parsed.message);

  const end = valueStart + parsed.consumed;
  if (!braced) {
    const glue = /^[ \t\n\r\f\v]+(?:plus|minus)[ \t\n\r\f\v]+/.exec(source.slice(end));
    if (glue && 'length' in readTexLength(source.slice(end + glue[0].length), false, 'spacing')) {
      return error('invalid-character', skipSpaces(source, end), 'stretchable spacing glue is unsupported');
    }
  }
  return {
    node: { type: 'spacing', id: createNodeId('spacing'), command, length: parsed.length },
    end: braced ? close + 1 : end,
  };
}
