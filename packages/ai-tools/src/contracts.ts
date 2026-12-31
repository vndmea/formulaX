import type {
  FormulaDiagnostic,
  FormulaMultilineNode,
} from '@formulaxjs/formula-editor';
import type {
  FormulaDisplay,
  FormulaNumberingEntry,
  FormulaNumberingError,
  FormulaNumberingInput,
  FormulaNumberMode,
} from '@formulaxjs/formula-editor/numbering/core';

export interface ValidateLatexInput {
  readonly latex: string;
  readonly display?: FormulaDisplay;
}

export interface RenderFormulaSvgInput extends ValidateLatexInput {
  readonly maxWidth?: number;
}

export interface NumberingReferenceInput {
  readonly targetId: string;
}

export interface AnalyzeNumberingInput {
  readonly formulas: readonly FormulaNumberingInput[];
  readonly references?: readonly NumberingReferenceInput[];
  readonly startNumber?: number;
  readonly mode?: FormulaNumberMode;
}

export type ToolErrorCode =
  | 'INVALID_INPUT'
  | 'LIMIT_EXCEEDED'
  | 'TIMEOUT'
  | 'INTERNAL_ERROR'
  | 'INVALID_LATEX';

export interface ToolFailure {
  readonly ok: false;
  readonly error: { readonly code: ToolErrorCode; readonly message: string };
  readonly diagnostics: readonly FormulaDiagnostic[];
}

export type ValidateLatexResult = ToolFailure | {
  readonly ok: true;
  readonly normalizedLatex: string;
  readonly display: FormulaDisplay;
  readonly environment: FormulaMultilineNode['env'] | null;
  readonly diagnostics: readonly [];
};

export type RenderFormulaSvgResult = ToolFailure | {
  readonly ok: true;
  readonly svg: string;
  readonly width: number;
  readonly height: number;
  readonly depth: number;
  readonly diagnostics: readonly [];
};

export type ReferenceStatus =
  | 'invalid-id'
  | 'duplicate-id'
  | 'missing'
  | 'invalid-latex'
  | 'unlabeled'
  | 'resolved';

export interface NumberingReference extends NumberingReferenceInput {
  readonly status: ReferenceStatus;
  readonly label: string | null;
}

export type NumberingDiagnostic =
  | FormulaNumberingError
  | {
    readonly code: 'reference-issue';
    readonly referenceIndex: number;
    readonly targetId: string;
    readonly status: Exclude<ReferenceStatus, 'resolved'>;
  }
  | {
    readonly code: 'diagnostics-truncated';
    readonly omitted: number;
  };

export type AnalyzeNumberingResult = ToolFailure | {
  readonly ok: true;
  readonly entries: readonly FormulaNumberingEntry[];
  readonly nextNumber: number | null;
  readonly references: readonly NumberingReference[];
  readonly diagnostics: readonly NumberingDiagnostic[];
};

export const FRAME_BYTES = 256 * 1024;
export const LATEX_BYTES = 8 * 1024;
export const TOTAL_LATEX_BYTES = 128 * 1024;
export const FORMULA_COUNT = 256;
export const REFERENCE_COUNT = 512;
export const DIAGNOSTIC_COUNT = 128;
export const SVG_BYTES = 1024 * 1024;
export const RESPONSE_BYTES = 4 * 1024 * 1024;
export const MIN_WIDTH = 16;
export const MAX_WIDTH = 4096;

const messages: Record<ToolErrorCode, string> = {
  INVALID_INPUT: 'Invalid tool input.',
  LIMIT_EXCEEDED: 'Tool limit exceeded.',
  TIMEOUT: 'Tool execution timed out.',
  INTERNAL_ERROR: 'Tool execution failed.',
  INVALID_LATEX: 'Invalid LaTeX.',
};

export function failure(code: ToolErrorCode, diagnostics: readonly FormulaDiagnostic[] = []): ToolFailure {
  return { ok: false, error: { code, message: messages[code] }, diagnostics };
}

export class InputError extends Error {
  constructor(readonly code: 'INVALID_INPUT' | 'LIMIT_EXCEEDED') {
    super(messages[code]);
  }
}

export function toolError(error: unknown): ToolFailure {
  if (error instanceof InputError) return failure(error.code);
  if (error instanceof RangeError && /maximum call stack size exceeded/i.test(error.message)) {
    return failure('LIMIT_EXCEEDED');
  }
  return failure('INTERNAL_ERROR');
}

export function isJsonObject(value: unknown): value is Record<string, unknown> {
  if (value === null || typeof value !== 'object') return false;
  const prototype: unknown = Object.getPrototypeOf(value);
  return prototype === null || prototype === Object.prototype;
}
