import {
  FORMULA_COUNT, LATEX_BYTES, MAX_WIDTH, MIN_WIDTH, REFERENCE_COUNT, TOTAL_LATEX_BYTES,
} from './contracts';
import type {
  AnalyzeNumberingResult, RenderFormulaSvgResult,
  ValidateLatexResult,
} from './contracts';

function object(properties: Record<string, object>, required: readonly string[]) {
  return { type: 'object', properties, required, additionalProperties: false };
}

const latex = {
  type: 'string',
  maxLength: LATEX_BYTES,
  description: 'FormulaX LaTeX, at most ' + LATEX_BYTES + ' UTF-8 bytes.',
};
const display = { type: 'string', enum: ['inline', 'block'] };

export const descriptions = [
  {
    name: 'validate_latex',
    description: 'Parse FormulaX LaTeX and return its normalized form and diagnostics.',
    inputSchema: object({ latex, display: { ...display, default: 'inline' } }, ['latex']),
  },
  {
    name: 'render_formula_svg',
    description: 'Render FormulaX LaTeX as a self-contained static SVG preview with dimensions.',
    inputSchema: object({
      latex,
      display: { ...display, default: 'inline' },
      maxWidth: { type: 'number', minimum: MIN_WIDTH, maximum: MAX_WIDTH },
    }, ['latex']),
  },
  {
    name: 'analyze_numbering',
    description: 'Compute formula numbers and report unresolved or ambiguous references.',
    inputSchema: object({
      formulas: {
        type: 'array',
        maxItems: FORMULA_COUNT,
        description: 'At most ' + TOTAL_LATEX_BYTES + ' UTF-8 bytes of LaTeX across all formulas.',
        items: object({ id: { type: 'string' }, latex, display, numbered: { type: 'boolean' } }, ['id', 'latex', 'display']),
      },
      references: {
        type: 'array',
        maxItems: REFERENCE_COUNT,
        default: [],
        items: object({ targetId: { type: 'string' } }, ['targetId']),
      },
      startNumber: { type: 'integer', minimum: 1, maximum: Number.MAX_SAFE_INTEGER, default: 1 },
      mode: { type: 'string', enum: ['formula', 'rows'], default: 'formula' },
    }, ['formulas']),
  },
] as const;

export type ToolName = typeof descriptions[number]['name'];
export type ToolResult = ValidateLatexResult | RenderFormulaSvgResult | AnalyzeNumberingResult;

export function isToolName(name: unknown): name is ToolName {
  return descriptions.some(tool => tool.name === name);
}
