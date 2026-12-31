import { parseLatex, serializeFormulaDoc } from '@formulaxjs/formula-editor';
import type { FormulaDoc } from '@formulaxjs/formula-editor';
import { computeFormulaNumbering } from '@formulaxjs/formula-editor/numbering/core';
import type { FormulaNumberingError } from '@formulaxjs/formula-editor/numbering/core';
import { renderSvg, SvgOutputLimitError } from '@formulaxjs/formula-editor/svg';
import type {
  AnalyzeNumberingInput, AnalyzeNumberingResult, NumberingDiagnostic, NumberingReference,
  RenderFormulaSvgInput, RenderFormulaSvgResult, ToolFailure, ValidateLatexInput, ValidateLatexResult,
} from './contracts';
import { DIAGNOSTIC_COUNT, failure, RESPONSE_BYTES, SVG_BYTES, toolError } from './contracts';
import { staticFonts } from './fonts';
import { readNumbering, readRender, readValidate } from './inputs';
import { fitsJson } from './json';

export type {
  AnalyzeNumberingInput, AnalyzeNumberingResult, NumberingDiagnostic, NumberingReference,
  NumberingReferenceInput, ReferenceStatus, RenderFormulaSvgInput, RenderFormulaSvgResult,
  ToolErrorCode, ToolFailure, ValidateLatexInput, ValidateLatexResult,
} from './contracts';

function safely<T>(operation: () => T): T | ToolFailure {
  try {
    const result = operation();
    if (!fitsJson(result, RESPONSE_BYTES)) return failure('LIMIT_EXCEEDED');
    return result;
  } catch (error) {
    return error instanceof SvgOutputLimitError ? failure('LIMIT_EXCEEDED') : toolError(error);
  }
}

function environmentOf(doc: FormulaDoc) {
  const significant = doc.root.children.filter(node =>
    node.type !== 'declaration' && node.type !== 'breakControl' && node.type !== 'spacing');
  const node = significant[0];
  return significant.length === 1 && node?.type === 'multiline' ? node.env : null;
}

export function validateLatex(input: ValidateLatexInput): ValidateLatexResult {
  return safely((): ValidateLatexResult => {
    const { latex, display = 'inline' } = readValidate(input);
    const result = parseLatex(latex);
    if (!result.ok) return failure('INVALID_LATEX', result.diagnostics);
    return {
      ok: true,
      normalizedLatex: serializeFormulaDoc(result.doc),
      display,
      environment: environmentOf(result.doc),
      diagnostics: [],
    };
  });
}

export function renderFormulaSvg(input: RenderFormulaSvgInput): RenderFormulaSvgResult {
  return safely((): RenderFormulaSvgResult => {
    const { latex, display = 'inline', maxWidth } = readRender(input);
    const result = parseLatex(latex);
    if (!result.ok) return failure('INVALID_LATEX', result.diagnostics);
    return {
      ok: true,
      ...renderSvg(result.doc, { ...staticFonts(), title: latex, display, maxWidth, maxOutputBytes: SVG_BYTES }),
      diagnostics: [],
    };
  });
}

// Keep the same ID syntax as the pure numbering core; importing the browser host only for its validator would cross the DOM boundary.
const FORMULA_ID = /^[A-Za-z][A-Za-z0-9_-]{0,127}$/u;

export function analyzeNumbering(input: AnalyzeNumberingInput): AnalyzeNumberingResult {
  return safely((): AnalyzeNumberingResult => {
    const { formulas, references = [], startNumber = 1, mode = 'formula' } = readNumbering(input);
    const issues: FormulaNumberingError[] = [];
    const snapshot = computeFormulaNumbering(formulas, { startNumber, mode, onError: issue => issues.push(issue) });
    const byId = new Map(snapshot.entries.map(entry => [entry.id, entry]));
    const duplicateIds = new Set(issues.filter(issue => issue.code === 'duplicate-id').map(issue => issue.id));
    const invalidLatexIds = new Set(issues.filter(issue => issue.code === 'invalid-latex').map(issue => issue.id));
    const diagnostics: NumberingDiagnostic[] = [...issues];

    const results = references.map(({ targetId }, referenceIndex): NumberingReference => {
      const entry = byId.get(targetId);
      let status: Exclude<NumberingReference['status'], 'resolved'>;
      if (!FORMULA_ID.test(targetId)) status = 'invalid-id';
      else if (duplicateIds.has(targetId)) status = 'duplicate-id';
      else if (!entry) status = 'missing';
      else if (invalidLatexIds.has(targetId)) status = 'invalid-latex';
      else if (entry.primary) return { targetId, status: 'resolved', label: entry.primary.text };
      else status = 'unlabeled';
      diagnostics.push({ code: 'reference-issue', referenceIndex, targetId, status });
      return { targetId, status, label: null };
    });
    if (diagnostics.length > DIAGNOSTIC_COUNT) {
      const retained = DIAGNOSTIC_COUNT - 1;
      diagnostics.splice(retained, diagnostics.length - retained, {
        code: 'diagnostics-truncated',
        omitted: diagnostics.length - retained,
      });
    }
    return { ok: true, ...snapshot, references: results, diagnostics };
  });
}
