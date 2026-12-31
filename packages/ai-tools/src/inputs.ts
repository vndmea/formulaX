import { Buffer } from 'node:buffer';
import type { FormulaDisplay } from '@formulaxjs/formula-editor/numbering/core';
import {
  FORMULA_COUNT, FRAME_BYTES, InputError, isJsonObject, LATEX_BYTES,
  MAX_WIDTH, MIN_WIDTH, REFERENCE_COUNT, TOTAL_LATEX_BYTES,
} from './contracts';
import type { AnalyzeNumberingInput, RenderFormulaSvgInput, ValidateLatexInput } from './contracts';
import { fitsJson } from './json';

function invalid(): never {
  throw new InputError('INVALID_INPUT');
}

function exceeded(): never {
  throw new InputError('LIMIT_EXCEEDED');
}

function fields<const Key extends string>(input: unknown, allowed: readonly Key[]): Partial<Record<Key, unknown>> {
  if (!isJsonObject(input)) return invalid();
  const result: Partial<Record<Key, unknown>> = Object.create(null);
  for (const key of Reflect.ownKeys(input)) {
    if (typeof key !== 'string' || !allowed.includes(key as Key)) return invalid();
    const descriptor = Object.getOwnPropertyDescriptor(input, key);
    if (!descriptor?.enumerable || !('value' in descriptor) || descriptor.value === undefined) return invalid();
    result[key as Key] = descriptor.value;
  }
  return result;
}

function text(value: unknown): string {
  return typeof value === 'string' ? value : invalid();
}

function latexText(value: unknown): string {
  const latex = text(value);
  if (Buffer.byteLength(latex) > LATEX_BYTES) return exceeded();
  return latex;
}

function displayValue(value: unknown): FormulaDisplay {
  return value === 'inline' || value === 'block' ? value : invalid();
}

function arrayOf<T>(value: unknown, maximum: number, read: (entry: unknown) => T): T[] {
  if (!Array.isArray(value)) return invalid();
  if (value.length > maximum) return exceeded();
  return Array.from({ length: value.length }, (_, index) => {
    const descriptor = Object.getOwnPropertyDescriptor(value, index);
    if (!descriptor?.enumerable || !('value' in descriptor)) return invalid();
    return read(descriptor.value);
  });
}

function checkedSize<T>(input: T): T {
  if (!fitsJson(input, FRAME_BYTES)) return exceeded();
  return input;
}

export function readValidate(input: unknown): ValidateLatexInput {
  const { latex, display } = fields(input, ['latex', 'display']);
  return checkedSize({ latex: latexText(latex), ...(display === undefined ? {} : { display: displayValue(display) }) });
}

export function readRender(input: unknown): RenderFormulaSvgInput {
  const { latex, display, maxWidth } = fields(input, ['latex', 'display', 'maxWidth']);
  const parsed = {
    latex: latexText(latex),
    ...(display === undefined ? {} : { display: displayValue(display) }),
  };
  if (maxWidth === undefined) return checkedSize(parsed);
  if (typeof maxWidth !== 'number' || !Number.isFinite(maxWidth) || maxWidth < MIN_WIDTH || maxWidth > MAX_WIDTH) {
    return invalid();
  }
  return checkedSize({ ...parsed, maxWidth });
}

export function readNumbering(input: unknown): AnalyzeNumberingInput {
  const { formulas, references, startNumber, mode } = fields(input, ['formulas', 'references', 'startNumber', 'mode']);
  if (startNumber !== undefined
    && (typeof startNumber !== 'number' || !Number.isSafeInteger(startNumber) || startNumber < 1)) return invalid();
  if (mode !== undefined && mode !== 'formula' && mode !== 'rows') return invalid();

  let sourceBytes = 0;
  let textBytes = 0;
  function addBytes(value: string): string {
    textBytes += Buffer.byteLength(value);
    if (textBytes > FRAME_BYTES) return exceeded();
    return value;
  }

  const items = arrayOf(formulas, FORMULA_COUNT, (entry) => {
    const { id, latex, display, numbered } = fields(entry, ['id', 'latex', 'display', 'numbered']);
    const source = addBytes(latexText(latex));
    sourceBytes += Buffer.byteLength(source);
    if (sourceBytes > TOTAL_LATEX_BYTES) return exceeded();
    if (numbered !== undefined && typeof numbered !== 'boolean') return invalid();
    return {
      id: addBytes(text(id)),
      latex: source,
      display: displayValue(display),
      ...(numbered === undefined ? {} : { numbered }),
    };
  });
  const links = references === undefined ? undefined : arrayOf(references, REFERENCE_COUNT, (entry) => {
    const { targetId } = fields(entry, ['targetId']);
    return { targetId: addBytes(text(targetId)) };
  });
  return checkedSize({
    formulas: items,
    ...(links === undefined ? {} : { references: links }),
    ...(startNumber === undefined ? {} : { startNumber }),
    ...(mode === undefined ? {} : { mode }),
  });
}
