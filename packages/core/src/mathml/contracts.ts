export const MATHML_NS = 'http://www.w3.org/1998/Math/MathML';
export const OMML_NS = 'http://schemas.openxmlformats.org/officeDocument/2006/math';

export interface MathMLOptions {
  display?: 'inline' | 'block';
  annotation?: boolean;
}

export interface MathMarkupImportOptions {
  preferAnnotation?: boolean;
}

export type MathMarkupSource = 'mathml' | 'omml' | 'annotation';
export type MathMarkupCode =
  | 'INVALID_INPUT' | 'INVALID_XML' | 'UNSAFE_MARKUP' | 'LIMIT_EXCEEDED'
  | 'NO_FORMULA' | 'MULTIPLE_FORMULAS' | 'UNSUPPORTED_STRUCTURE'
  | 'INVALID_LATEX' | 'ANNOTATION_IGNORED' | 'LOSSY_STYLE';

export interface MathMarkupDiagnostic {
  readonly code: MathMarkupCode;
  readonly message: string;
  readonly position?: number;
}

export type MathMLResult =
  | { readonly ok: true; readonly mathml: string; readonly diagnostics: readonly MathMarkupDiagnostic[] }
  | { readonly ok: false; readonly diagnostics: readonly MathMarkupDiagnostic[] };

export type MathMarkupImportResult =
  | { readonly ok: true; readonly latex: string; readonly source: MathMarkupSource;
      readonly diagnostics: readonly MathMarkupDiagnostic[] }
  | { readonly ok: false; readonly latex: null; readonly source: null;
      readonly diagnostics: readonly MathMarkupDiagnostic[] };

export interface MathMLTree {
  readonly tag: string;
  readonly attrs?: Readonly<Record<string, string>>;
  readonly children?: readonly (MathMLTree | string)[];
}

const diagnosticMessages: Record<MathMarkupCode, string> = {
  INVALID_INPUT: 'Expected formula markup or a supported formula input.',
  INVALID_XML: 'The formula markup is not well-formed XML.',
  UNSAFE_MARKUP: 'The formula markup contains a disallowed construct.',
  LIMIT_EXCEEDED: 'The formula exceeds a conversion limit.',
  NO_FORMULA: 'No formula was found.',
  MULTIPLE_FORMULAS: 'Only one formula can be imported at a time.',
  UNSUPPORTED_STRUCTURE: 'The formula contains an unsupported structure.',
  INVALID_LATEX: 'The formula cannot be represented as valid FormulaX LaTeX.',
  ANNOTATION_IGNORED: 'The LaTeX annotation could not be used.',
  LOSSY_STYLE: 'Some presentation details were omitted.',
};

export function mathmlDiagnostic(code: MathMarkupCode, position?: number): MathMarkupDiagnostic {
  return position === undefined
    ? { code, message: diagnosticMessages[code] }
    : { code, message: diagnosticMessages[code], position };
}
