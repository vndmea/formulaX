export const FRACTION_INFIX_COMMANDS = ['over', 'atop', 'choose', 'brace', 'brack', 'above'] as const;

export type FractionInfixCommand = (typeof FRACTION_INFIX_COMMANDS)[number];

const ABSOLUTE_UNITS = {
  pt: 1,
  mm: 7227 / 2540,
  cm: 7227 / 254,
  in: 72.27,
  bp: 803 / 800,
  pc: 12,
  dd: 1238 / 1157,
  cc: 14856 / 1157,
  nd: 685 / 642,
  nc: 1370 / 107,
  sp: 1 / 65536,
  px: 803 / 800,
};

type AbsoluteUnit = keyof typeof ABSOLUTE_UNITS;
type LengthUnit = AbsoluteUnit | 'em' | 'ex' | 'mu';

export interface FractionLength {
  readonly decimal: string;
  readonly unit: LengthUnit;
  readonly coefficient: number;
}

const ASCII_SPACE = /^[ \t\n\r\f\v]*/;
const DECIMAL = /^([-+]?)[ \t\n\r\f\v]*(\d+(?:\.\d*)?|\.\d+)/;
const MAX_LENGTH_COEFFICIENT = 1024;

function isAbsoluteUnit(unit: string): unit is AbsoluteUnit {
  return Object.hasOwn(ABSOLUTE_UNITS, unit);
}

function isLengthUnit(unit: string): unit is LengthUnit {
  return isAbsoluteUnit(unit) || unit === 'em' || unit === 'ex' || unit === 'mu';
}

function normalizeLength(value: number, unit: LengthUnit): number {
  if (isAbsoluteUnit(unit)) return value * (ABSOLUTE_UNITS[unit] / 10);
  if (unit === 'mu') return value / 18;
  return unit === 'ex' ? value * 0.431 : value;
}

export const ZERO_FRACTION_LENGTH: FractionLength = { decimal: '0', unit: 'pt', coefficient: 0 };

type ReadLength =
  | { length: FractionLength; consumed: number }
  | { error: number; message: string };

export function readFractionLength(text: string, complete: boolean): ReadLength {
  return readTexLength(text, complete, 'fraction');
}

export function readTexLength(
  text: string,
  complete: boolean,
  kind: 'fraction' | 'spacing' | 'rule',
  units?: 'mu' | 'non-mu',
): ReadLength {
  const number = DECIMAL.exec(text);
  if (!number) return { error: 0, message: 'expected a decimal ' + kind + ' length' };

  const trailing = text.slice(number[0].length);
  const unitStart = number[0].length + ASCII_SPACE.exec(trailing)![0].length;
  const unit = text.slice(unitStart, unitStart + 2);
  if (!isLengthUnit(unit) || (units && (unit === 'mu') !== (units === 'mu'))) {
    return { error: unitStart, message: 'expected a supported ' + kind + ' length unit' };
  }

  const consumed = unitStart + 2;
  const end = consumed + ASCII_SPACE.exec(text.slice(consumed))![0].length;
  if (complete && end < text.length) return { error: end, message: 'unexpected text after ' + kind + ' length' };

  const [, sign, magnitude] = number;
  const [whole, fraction = ''] = magnitude.split('.');
  const digits = whole.replace(/^0+/, '') || '0';
  const decimals = fraction.replace(/0+$/, '');
  const zero = digits === '0' && decimals === '';
  const decimal = (sign === '-' && !zero ? '-' : '') + digits + (decimals ? '.' + decimals : '');
  const value = Number(decimal);
  const coefficient = normalizeLength(value, unit);
  if (!Number.isFinite(coefficient) || Math.abs(coefficient) > MAX_LENGTH_COEFFICIENT || (!zero && coefficient === 0)) {
    return { error: 0, message: kind + ' length is outside the supported range' };
  }
  return { length: { decimal, unit, coefficient }, consumed };
}

export function fractionRuleWidth(length: FractionLength, rootSize: number, localSize: number): number {
  return length.coefficient <= 0 ? 0 : texLengthPixels(length, rootSize, localSize);
}

export function texLengthPixels(length: FractionLength, rootSize: number, localSize: number): number {
  return scaleSpacingEm(length.coefficient, isAbsoluteUnit(length.unit) ? rootSize : localSize);
}

export function scaleSpacingEm(coefficient: number, size: number): number {
  if (coefficient === 0) return 0;
  const magnitude = Math.abs(coefficient);
  const limit = Number.MAX_SAFE_INTEGER;
  const pixels = size >= limit / magnitude ? limit : Math.max(Number.MIN_VALUE, magnitude * size);
  return Math.sign(coefficient) * pixels;
}
