import { Buffer } from 'node:buffer';
import { describe, expect, it } from 'vitest';
import { analyzeNumbering, renderFormulaSvg, validateLatex } from '../src/index';
import type { AnalyzeNumberingInput, ValidateLatexInput } from '../src/index';

describe('AI tools', () => {
  it('expands and normalizes LaTeX, preserves display, and reports top-level environments', () => {
    expect(validateLatex({ latex: String.raw`\def\R{r}\R+\frac{a}{b}` })).toEqual({
      ok: true, normalizedLatex: String.raw`r+\frac{a}{b}`, display: 'inline', environment: null, diagnostics: [],
    });
    expect(validateLatex({ latex: String.raw`\begin{align}x&=y\\y&=z\end{align}`, display: 'block' }))
      .toMatchObject({ ok: true, display: 'block', environment: 'align' });
  });

  it('reports offsets from the original source', () => {
    expect(validateLatex({ latex: String.raw`a+\invalidCommand` })).toMatchObject({
      ok: false, error: { code: 'INVALID_LATEX' }, diagnostics: [{ position: 2, type: 'unsupported-command' }],
    });
  });

  it('enforces closed fields and does not invoke accessors', () => {
    const object = Object.defineProperty({}, 'latex', { enumerable: true, get() { throw new Error('called'); } });
    for (const input of [null, [], { latex: 'x', display: null }, { latex: 'x', extra: true }, object]) {
      expect(validateLatex(input as ValidateLatexInput)).toMatchObject({ ok: false, error: { code: 'INVALID_INPUT' } });
    }
  });

  it('limits UTF-8 source bytes instead of character count', () => {
    const accepted = '%' + 'é'.repeat(4095) + 'x';
    expect(Buffer.byteLength(accepted)).toBe(8192);
    expect(validateLatex({ latex: accepted }).ok).toBe(true);
    expect(validateLatex({ latex: accepted + 'x' })).toMatchObject({ error: { code: 'LIMIT_EXCEEDED' } });
  });

  it('produces a deterministic self-contained SVG preview and honors wrapping bounds', () => {
    const latex = String.raw`\frac{a}{b}+c+d+e+f+g+h+i+j+k+l+m+n+o+p+q+r+s+t`;
    const wide = renderFormulaSvg({ latex, display: 'block' });
    const narrow = renderFormulaSvg({ latex, display: 'block', maxWidth: 100 });
    expect(narrow).toEqual(renderFormulaSvg({ latex, display: 'block', maxWidth: 100 }));
    if (!wide.ok || !narrow.ok) throw new Error('Expected both previews to render');
    expect(narrow.width).toBeLessThan(wide.width);
    expect(narrow.height + narrow.depth).toBeGreaterThan(wide.height + wide.depth);
    expect(wide.svg).toContain('data:font/woff2;base64,');
    expect(wide.svg).not.toMatch(/(?:<script|<foreignObject|<image|<!DOCTYPE|href=)/u);
    expect(renderFormulaSvg({ latex: 'x', maxWidth: 16 }).ok).toBe(true);
    expect(renderFormulaSvg({ latex: 'x', maxWidth: 4096 }).ok).toBe(true);
    for (const maxWidth of [15, 4097, Infinity, Number.NaN]) {
      expect(renderFormulaSvg({ latex, maxWidth })).toMatchObject({ error: { code: 'INVALID_INPUT' } });
    }
  });

  it('reports every reference status and excludes every duplicate from numbering', () => {
    const formulas: AnalyzeNumberingInput['formulas'] = [
      { id: '1invalid', latex: 'x', display: 'block' },
      { id: 'dupe', latex: 'x', display: 'block' },
      { id: 'dupe', latex: 'y', display: 'block' },
      { id: 'bad', latex: String.raw`\badCommand`, display: 'block' },
      { id: 'unlabeled', latex: 'z', display: 'inline' },
      { id: 'ok', latex: 'w', display: 'block' },
    ];
    const references = ['1invalid', 'dupe', 'missing', 'bad', 'unlabeled', 'ok'].map(targetId => ({ targetId }));
    const analysis = analyzeNumbering({ formulas, references, startNumber: 7 });
    expect(analysis).toMatchObject({
      ok: true,
      entries: [{ id: 'bad' }, { id: 'unlabeled' }, { id: 'ok' }],
      nextNumber: 8,
      references: [
        { status: 'invalid-id', label: null },
        { status: 'duplicate-id', label: null },
        { status: 'missing', label: null },
        { status: 'invalid-latex', label: null },
        { status: 'unlabeled', label: null },
        { status: 'resolved', label: '(7)' },
      ],
      diagnostics: expect.arrayContaining([
        expect.objectContaining({ code: 'invalid-id', id: '1invalid' }),
        expect.objectContaining({ code: 'duplicate-id', id: 'dupe' }),
        expect.objectContaining({ code: 'invalid-latex', id: 'bad' }),
        { code: 'reference-issue', referenceIndex: 4, targetId: 'unlabeled', status: 'unlabeled' },
      ]),
    });
  });

  it('keeps row labels, manual tags and safe-integer overflow behavior', () => {
    expect(analyzeNumbering({
      formulas: [
        { id: 'rows', latex: String.raw`\begin{align}x&=y\\y&=z\tag*{R}\end{align}`, display: 'block' },
        { id: 'overflow', latex: 'z', display: 'block' },
      ],
      mode: 'rows',
      startNumber: Number.MAX_SAFE_INTEGER,
    })).toMatchObject({
      ok: true,
      entries: [
        { labels: [{ kind: 'auto', number: Number.MAX_SAFE_INTEGER }, { kind: 'tag', text: 'R' }] },
        { labels: [] },
      ],
      nextNumber: null,
      diagnostics: [{ code: 'sequence-overflow', id: 'overflow' }],
    });
    expect(analyzeNumbering({ formulas: [], startNumber: Number.MAX_SAFE_INTEGER + 1 }))
      .toMatchObject({ error: { code: 'INVALID_INPUT' } });
  });

  it('limits cumulative source, array counts and diagnostics independently', () => {
    const formulas = Array.from({ length: 256 }, (_, index) => ({
      id: 'f' + index, display: 'inline' as const, latex: 'x',
    }));
    const references = Array.from({ length: 512 }, (_, index) => ({ targetId: 'missing' + index }));
    const result = analyzeNumbering({ formulas, references });
    if (!result.ok) throw new Error('Expected the boundary analysis to complete');
    expect(result.references).toHaveLength(512);
    expect(result.diagnostics).toHaveLength(128);
    expect(result.diagnostics.at(-1)).toEqual({ code: 'diagnostics-truncated', omitted: 385 });
    expect(analyzeNumbering({ formulas, references: [...references, references[0]] }))
      .toMatchObject({ error: { code: 'LIMIT_EXCEEDED' } });
    expect(analyzeNumbering({ formulas: [...formulas, formulas[0]] }))
      .toMatchObject({ error: { code: 'LIMIT_EXCEEDED' } });
    const large = formulas.slice(0, 17).map(formula => ({ ...formula, latex: '%' + 'x'.repeat(8191) }));
    expect(analyzeNumbering({ formulas: large.slice(0, -1) }).ok).toBe(true);
    expect(analyzeNumbering({ formulas: large })).toMatchObject({ error: { code: 'LIMIT_EXCEEDED' } });
  });
});
