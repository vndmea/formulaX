import { parentPort, workerData } from 'node:worker_threads';
import type { AnalyzeNumberingInput, RenderFormulaSvgInput, ValidateLatexInput } from './contracts';
import { analyzeNumbering, renderFormulaSvg, validateLatex } from './index';
import type { ToolWork } from './queue';
import type { ToolResult } from './tools';

function runTool({ name, input }: ToolWork): ToolResult {
  // The public methods validate the wire values before using them.
  switch (name) {
    case 'validate_latex': return validateLatex(input as ValidateLatexInput);
    case 'render_formula_svg': return renderFormulaSvg(input as RenderFormulaSvgInput);
    case 'analyze_numbering': return analyzeNumbering(input as AnalyzeNumberingInput);
  }
}

parentPort?.postMessage(runTool(workerData as ToolWork));
