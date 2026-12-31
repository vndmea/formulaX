import {
  MATHML_NS, OMML_NS, mathmlDiagnostic, type MathMarkupCode, type MathMarkupDiagnostic,
  type MathMarkupImportOptions, type MathMarkupImportResult, type MathMarkupSource,
} from './contracts';
import { parseBoundedLatex } from './latex';
import { annotationCandidates, convertMath, findSemantics, validatePresentation } from './reader/math';
import { readFormula, textOnly } from './reader/markup';
import { convertOffice } from './reader/office';
import { MarkupError } from './reader/tokens';

function failed(code: MathMarkupCode, position?: number): MathMarkupImportResult {
  return { ok: false, latex: null, source: null, diagnostics: [mathmlDiagnostic(code, position)] };
}

function success(
  latex: string,
  source: MathMarkupSource,
  diagnostics: readonly MathMarkupDiagnostic[],
): MathMarkupImportResult {
  return { ok: true, latex, source, diagnostics };
}

function latexError(source: string): MathMarkupCode | undefined {
  if (!source.trim()) return 'NO_FORMULA';
  const parsed = parseBoundedLatex(source);
  if (parsed.ok) return parsed.doc.root.children.length ? undefined : 'NO_FORMULA';
  return parsed.diagnostics.some(diagnostic => diagnostic.type === 'macro-expansion-limit')
    ? 'LIMIT_EXCEEDED'
    : 'INVALID_LATEX';
}

function runImport(
  input: string,
  options: MathMarkupImportOptions | undefined,
  expected?: typeof MATHML_NS | typeof OMML_NS,
): MathMarkupImportResult {
  if (typeof input !== 'string') return failed('INVALID_INPUT');
  try {
    const root = readFormula(input, expected !== undefined);
    if (expected && root.namespace !== expected) return failed('NO_FORMULA', root.position);
    const source = root.namespace === MATHML_NS ? 'mathml' : 'omml';
    const semantics = source === 'mathml' && options?.preferAnnotation !== false ? findSemantics(root) : undefined;
    const candidates = semantics ? annotationCandidates(semantics) : [];
    if (candidates.length === 1 && candidates[0].children.every(child => typeof child === 'string')) {
      // The whole XML tree has passed namespace and activity checks. Validate presentation
      // structure before the annotation can bypass an unsupported layout conversion.
      if (!validatePresentation(root)) return failed('NO_FORMULA', root.position);
      const original = textOnly(candidates[0]);
      if (!latexError(original)) return success(original, 'annotation', []);
    }
    const writer = source === 'mathml' ? convertMath(root) : convertOffice(root);
    const latex = writer.finish();
    if (!latex.trim()) return failed('NO_FORMULA', root.position);
    if (candidates.length) writer.diagnostics.push(mathmlDiagnostic('ANNOTATION_IGNORED', candidates[0].position));
    const error = latexError(latex);
    return error ? failed(error, root.position) : success(latex, source, writer.diagnostics);
  } catch (error) {
    if (error instanceof MarkupError) return failed(error.code, error.position);
    // Structured boundary: exception messages may contain data from the input or application.
    return failed('INVALID_INPUT');
  }
}

export function fromMathML(xml: string, options?: MathMarkupImportOptions): MathMarkupImportResult {
  return runImport(xml, options, MATHML_NS);
}

export function fromOmml(xml: string, _options?: MathMarkupImportOptions): MathMarkupImportResult {
  return runImport(xml, undefined, OMML_NS);
}

export function importMathMarkup(input: string, options?: MathMarkupImportOptions): MathMarkupImportResult {
  return runImport(input, options);
}
