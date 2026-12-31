import { collectRequiredEmptyRows } from '../kernel/selection';
import { serializeFormulaDoc } from '../kernel/latex/serialize';
import type { FormulaDoc } from '../kernel/types';
import { escapeXml, hasInvalidXmlCharacters, utf8Length } from '../xml/encoding';
import { MATHML_NS, mathmlDiagnostic, type MathMLResult, type MathMLOptions, type MathMLTree, type MathMarkupCode, type MathMarkupDiagnostic } from './contracts';
import { parseBoundedLatex } from './latex';
import { presentation } from './presentation';
import { MAX_ANNOTATION_BYTES, MAX_OUTPUT_BYTES, validatePresentationInput } from './presentation/bounds';
import { element, PresentationError } from './presentation/tree';

type MathMLFailure = Extract<MathMLResult, { ok: false }>;
type MathMLTreeResult = MathMLFailure | {
  readonly ok: true;
  readonly tree: MathMLTree;
  readonly diagnostics: readonly MathMarkupDiagnostic[];
};

function failure(code: MathMarkupCode, position?: number): MathMLFailure {
  return { ok: false, diagnostics: [mathmlDiagnostic(code, position)] };
}

function hasExpression(tree: MathMLTree): boolean {
  return tree.children?.some(child => typeof child === 'string' ? child.trim() !== '' : hasExpression(child)) ?? false;
}

export function buildMathMLTree(input: FormulaDoc | string, options: MathMLOptions = {}): MathMLTreeResult {
  if (!options || typeof options !== 'object') return failure('INVALID_INPUT');
  const { display = 'inline', annotation = true } = options;
  if ((display !== 'inline' && display !== 'block') || typeof annotation !== 'boolean') return failure('INVALID_INPUT');
  try {
    let doc: FormulaDoc;
    let latex: string | undefined;
    if (typeof input === 'string') {
      if (input.length > MAX_ANNOTATION_BYTES || utf8Length(input) > MAX_ANNOTATION_BYTES) return failure('LIMIT_EXCEEDED');
      if (hasInvalidXmlCharacters(input)) return failure('INVALID_INPUT');
      const parsed = parseBoundedLatex(input);
      if (!parsed.ok) {
        const diagnostic = parsed.diagnostics[0];
        return failure(diagnostic?.type === 'macro-expansion-limit' ? 'LIMIT_EXCEEDED' : 'INVALID_LATEX', diagnostic?.position);
      }
      doc = parsed.doc;
      latex = input;
    } else {
      if (!input || typeof input !== 'object') return failure('INVALID_INPUT');
      doc = input;
    }
    validatePresentationInput(doc);
    if (collectRequiredEmptyRows(doc).length > 0) return failure('INVALID_LATEX');

    let styleDropped = false;
    const body = presentation(doc.root, { display: display === 'block' }, () => { styleDropped = true; });
    if (!hasExpression(body)) return failure('NO_FORMULA');
    const diagnostics: MathMarkupDiagnostic[] = [];
    let root = body;
    if (annotation) {
      const source = latex ?? serializeFormulaDoc(doc);
      if (source.length > MAX_ANNOTATION_BYTES || utf8Length(source) > MAX_ANNOTATION_BYTES) return failure('LIMIT_EXCEEDED');
      if (hasInvalidXmlCharacters(source)) {
        diagnostics.push(mathmlDiagnostic('ANNOTATION_IGNORED'));
      } else {
        const note = element('annotation', [source], { encoding: 'application/x-tex' });
        root = element('semantics', [body, note]);
      }
    }
    if (styleDropped) diagnostics.push(mathmlDiagnostic('LOSSY_STYLE'));
    return { ok: true, tree: element('math', [root], { xmlns: MATHML_NS, display }), diagnostics };
  } catch (error) {
    return failure(error instanceof PresentationError ? error.code : 'INVALID_INPUT');
  }
}

function serializeTree(root: MathMLTree): string {
  const parts: string[] = [];
  let remaining = MAX_OUTPUT_BYTES;
  function append(text: string): void {
    if (text.length > remaining) throw new PresentationError('LIMIT_EXCEEDED');
    remaining -= utf8Length(text);
    if (remaining < 0) throw new PresentationError('LIMIT_EXCEEDED');
    parts.push(text);
  }
  function writeText(text: string): void {
    if (text.length > remaining) throw new PresentationError('LIMIT_EXCEEDED');
    for (let offset = 0; offset < text.length;) {
      let end = Math.min(offset + 4096, text.length);
      const last = text.charCodeAt(end - 1);
      if (last >= 0xD800 && last <= 0xDBFF && end < text.length) end++;
      append(escapeXml(text.slice(offset, end)));
      offset = end;
    }
  }
  function write(node: MathMLTree): void {
    append('<' + node.tag);
    for (const [name, value] of Object.entries(node.attrs ?? {})) append(' ' + name + '="' + escapeXml(value, true) + '"');
    append('>');
    for (const child of node.children ?? []) {
      if (typeof child === 'string') writeText(child);
      else write(child);
    }
    append('</' + node.tag + '>');
  }
  write(root);
  return parts.join('');
}

export function toMathML(input: FormulaDoc | string, options?: MathMLOptions): MathMLResult {
  const result = buildMathMLTree(input, options);
  if (!result.ok) return result;
  try {
    return { ok: true, mathml: serializeTree(result.tree), diagnostics: result.diagnostics };
  } catch (error) {
    return failure(error instanceof PresentationError ? error.code : 'INVALID_INPUT');
  }
}
