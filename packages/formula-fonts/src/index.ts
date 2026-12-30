import type { FontRequest, FormulaFontPack } from '@formulaxjs/formula-editor/layout';
import katexMetrics from './katex-metrics.json';
import { createConfiguredFontPack } from './manifest';
import type { CompiledFontManifest, CreateFontPackOptions, FontCandidate } from './manifest';

export type { CompiledFontFace, CompiledFontManifest, CompiledFontRoute, CreateFontPackOptions } from './manifest';

export const KATEX_VERSION = '0.19.1';

const upright = ['Main-Regular', 'AMS-Regular'];
const delimiterMasters = ['Size1-Regular', 'Size2-Regular', 'Size3-Regular', 'Size4-Regular'];
const accentAliases: Readonly<Record<string, { source: string; target: string }>> = {
  acute: { source: '\u00B4', target: '\u02CA' },
  bar: { source: '\u00AF', target: '\u02C9' },
  grave: { source: '\u0060', target: '\u02CB' },
};

function mastersThrough(level: number): string[] {
  return delimiterMasters.slice(0, level).reverse();
}

function serifFaces(request: FontRequest, natural: boolean): readonly string[] {
  if (request.fontStyle === 'italic') {
    if (request.fontWeight === 700) return natural ? ['Math-BoldItalic', 'Main-BoldItalic'] : ['Main-BoldItalic'];
    return natural ? ['Math-Italic', 'Main-Italic'] : ['Main-Italic', 'Math-Italic'];
  }
  return request.fontWeight === 700 ? ['Main-Bold'] : upright;
}

function familyFaces(request: FontRequest): readonly string[] {
  if (request.textFamily === 'mono' || request.mathFamily === 'mathtt') return ['Typewriter-Regular'];
  if (request.textFamily === 'sans' || request.mathFamily === 'mathsf') {
    return ['SansSerif-Regular', 'SansSerif-Italic', 'SansSerif-Bold'];
  }
  const natural = request.role === 'math-symbol' && request.mathFamily !== 'mathit';
  return serifFaces(request, natural);
}

/** ASCII aliases are checked against the actual cmap independently of the legacy projection. */
function projectedFaces(request: FontRequest): readonly string[] | undefined {
  if (!/^[A-Za-z0-9]$/u.test(request.text)) return undefined;
  switch (request.mathFamily) {
    case 'mathbb':
      return /^[A-Zk]$/u.test(request.text) ? ['AMS-Regular'] : [];
    case 'mathcal':
      return /^[A-Z]$/u.test(request.text) ? ['Caligraphic-Regular', 'Caligraphic-Bold'] : [];
    case 'mathscr':
      return /^[A-Z]$/u.test(request.text) ? ['Script-Regular'] : [];
    case 'mathfrak':
      return /^[A-Za-z]$/u.test(request.text) ? ['Fraktur-Regular', 'Fraktur-Bold'] : [];
    default:
      return undefined;
  }
}

function* katexCandidates(request: FontRequest): Iterable<FontCandidate> {
  const { role, text, legacyText } = request;
  const command = request.command?.replace(/^\\/u, '');
  if (role === 'math-symbol') {
    const projection = projectedFaces(request);
    if (projection?.length) {
      yield { faces: projection, text };
      return;
    }
    // Uncovered styled letters preserve the legacy projected Unicode glyph.
    if (projection && text !== legacyText) return;
  }
  if (role === 'accent' || role === 'text-accent') {
    const alias = command && Object.hasOwn(accentAliases, command) ? accentAliases[command] : undefined;
    const displayText = alias?.source === legacyText ? alias.target : legacyText;
    const level = request.sizeLevel ?? (command === 'widehat' || command === 'widetilde' ? 4 : 0);
    yield { faces: [...mastersThrough(level), ...serifFaces(request, false)], text: displayText };
    return;
  }
  if (role === 'delimiter') {
    yield { faces: [...mastersThrough(request.sizeLevel ?? 0), ...upright], text: legacyText };
    return;
  }
  if (role === 'operator') {
    const compact = command === 'smallint' || command === 'intop';
    const level = request.sizeLevel ?? (request.displayMode && !compact ? 2 : 1);
    yield {
      faces: [...mastersThrough(level), ...serifFaces(request, false)],
      text: legacyText,
    };
    return;
  }
  yield { faces: familyFaces(request), text: legacyText };
  if (role === 'math-symbol' && request.mathFamily === undefined && request.fontStyle === 'italic') {
    // The default italic intent may use an upright symbol (for example punctuation)
    // after verifying the upright face covers the literal glyph.
    yield { faces: upright, text: legacyText, style: 'normal' };
  }
}

export function createFontPack(manifest: CompiledFontManifest, options: CreateFontPackOptions): FormulaFontPack {
  return createConfiguredFontPack(manifest, options);
}

export function createKaTeXFontPack(options: CreateFontPackOptions): FormulaFontPack {
  return createConfiguredFontPack(
    // The JSON import widens literal fields; createConfiguredFontPack validates it.
    katexMetrics as unknown as CompiledFontManifest,
    { ...options, namespace: options.namespace ?? 'fx-katex-0-19-1-metrics-1' },
    katexCandidates,
  );
}
