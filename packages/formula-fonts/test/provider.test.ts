import { describe, expect, test } from 'vitest';
import type { FontRequest } from '@formulaxjs/formula-editor/layout';
import { createFontPack, createKaTeXFontPack } from '../src/index';
import type { CompiledFontManifest } from '../src/index';

const resolveUrl = (fileName: string) => '/formula-fonts/' + fileName;
const compiled = createKaTeXFontPack({ resolveUrl });

function request(text: string, properties: Partial<FontRequest> = {}): FontRequest {
  return {
    text,
    legacyText: text,
    role: 'math-symbol',
    fontStyle: 'normal',
    fontWeight: 400,
    displayMode: false,
    ...properties,
  };
}

describe('KaTeX opt-in font package', () => {
  test.each([
    [request('y', { fontStyle: 'italic' }), 'Math-Italic', 'y'],
    [request('α', { fontStyle: 'italic' }), 'Math-Italic', 'α'],
    [request('Γ'), 'Main-Regular', 'Γ'],
    [request('x', { mathFamily: 'mathit', fontStyle: 'italic' }), 'Main-Italic', 'x'],
    [request('x', { mathFamily: 'mathbf', fontWeight: 700 }), 'Main-Bold', 'x'],
    [request('α', { mathFamily: 'boldsymbol', fontStyle: 'italic', fontWeight: 700 }), 'Math-BoldItalic', 'α'],
    [request('R', { legacyText: 'ℝ', mathFamily: 'mathbb' }), 'AMS-Regular', 'R'],
    [request('k', { legacyText: '𝕜', mathFamily: 'mathbb' }), 'AMS-Regular', 'k'],
    [request('A', { legacyText: '𝒜', mathFamily: 'mathscr' }), 'Script-Regular', 'A'],
    [request('A', { legacyText: '𝒜', mathFamily: 'mathcal', fontWeight: 700 }), 'Caligraphic-Bold', 'A'],
    [request('a', { legacyText: '𝔞', mathFamily: 'mathfrak' }), 'Fraktur-Regular', 'a'],
    [request('1', { mathFamily: 'mathfrak' }), 'Main-Regular', '1'],
    [request('x', { mathFamily: 'mathsf' }), 'SansSerif-Regular', 'x'],
    [request('x', { mathFamily: 'mathtt' }), 'Typewriter-Regular', 'x'],
    [request('ab ', { role: 'text', fontStyle: 'italic', fontWeight: 700 }), 'Main-BoldItalic', 'ab '],
    [request('ab', { role: 'text', textFamily: 'sans', fontStyle: 'italic' }), 'SansSerif-Italic', 'ab'],
    [request('∑', { role: 'operator' }), 'Size1-Regular', '∑'],
    [request('∑', { role: 'operator', displayMode: true }), 'Size2-Regular', '∑'],
    [request('∫', { role: 'operator', command: 'intop', displayMode: true }), 'Size1-Regular', '∫'],
    [request('∫', { role: 'operator', command: 'smallint', displayMode: true }), 'Size1-Regular', '∫'],
    [request('(', { role: 'delimiter', sizeLevel: 4 }), 'Size4-Regular', '('],
    [request('´', { role: 'accent', command: '\\acute' }), 'Main-Regular', 'ˊ'],
    [request('¯', { role: 'accent', command: 'bar' }), 'Main-Regular', 'ˉ'],
    [request('\u0060', { role: 'accent', command: 'grave' }), 'Main-Regular', 'ˋ'],
  ] as const)('pins the chosen font and literal for %j', (input, face, text) => {
    const run = compiled.provider.resolve(input);
    expect(run).toMatchObject({ faceId: face, text, fontFamily: compiled.faces[face].family });
    expect(run?.metrics.advance).toBeGreaterThan(0);
  });

  test.each([
    request('a', { legacyText: '𝕒', mathFamily: 'mathbb' }),
    request('a', { legacyText: '𝒶', mathFamily: 'mathcal' }),
    request('0', { legacyText: '𝟘', mathFamily: 'mathbb' }),
    request('∯', { role: 'operator' }),
    request('⏞', { role: 'accent' }),
    request('a©', { role: 'text' }),
    request('a\u0301', { role: 'text' }),
    request('a', { role: 'text', textFamily: 'sans', fontStyle: 'italic', fontWeight: 700 }),
    request('a', { role: 'text', textFamily: 'mono', fontWeight: 700 }),
    request('\uE006'),
    request('🦉'),
  ])('preserves safe fallback for %j', input => {
    expect(compiled.provider.resolve(input)).toBeUndefined();
  });

  test('counts exact advances and offsets run outlines, including spaces', () => {
    const first = compiled.provider.resolve(request('f'))!.metrics;
    const space = compiled.provider.resolve(request(' '))!.metrics;
    const second = compiled.provider.resolve(request('y'))!.metrics;
    const together = compiled.provider.resolve(request('f y'))!.metrics;
    expect(space.ink).toBeNull();
    expect(together.advance).toBe(first.advance + space.advance + second.advance);
    expect(together.ink?.right).toBeCloseTo(first.advance + space.advance + second.ink!.right, 10);
    expect(together.ink?.bottom).toBeGreaterThan(0);
    expect(Object.keys(compiled.faces)).toHaveLength(20);
    expect(compiled.faces['Math-Italic'].url).toBe('/formula-fonts/KaTeX_Math-Italic.woff2');
  });
});

const a = {
  id: 'Normal',
  fileName: 'Custom.woff2',
  sha256: 'a'.repeat(64),
  license: 'OFL-1.1',
  family: 'Testing Math',
  style: 'normal',
  weight: 400,
  ascent: 0.8,
  descent: 0.2,
  glyphs: {
    65: { advance: 0.6, ink: { left: -0.05, top: -0.8, right: 0.58, bottom: 0.05 } },
    128578: { advance: 1, ink: { left: 0, top: -0.75, right: 1, bottom: 0.2 } },
  },
} as const;
const b = { ...a, id: 'Italic', style: 'italic' } as const;
const manifest: CompiledFontManifest = {
  schema: 1,
  version: 'v1',
  faces: [a, b],
  routes: [
    { role: 'text', faces: ['Italic', 'Normal'], aliases: { '\u{1F913}': '\u{1F642}' } },
    { role: 'text', faces: ['Normal'] },
  ],
};

describe('custom provider', () => {
  test('matches final style, complete coverage, role and ordered alias', () => {
    const pack = createFontPack(manifest, { namespace: 'bundle-a', resolveUrl });
    expect(pack.provider.resolve(request('A', { role: 'text' }))).toMatchObject({
      faceId: 'Normal', fontFamily: '"bundle-a-Testing Math"', metrics: { advance: 0.6 },
    });
    expect(pack.provider.resolve(request('🤓A', { role: 'text' }))).toBeUndefined();
    expect(pack.provider.resolve(request('🤓', { role: 'text', fontStyle: 'italic' }))).toMatchObject({
      faceId: 'Italic', text: '🙂', fontStyle: 'italic', metrics: { advance: 1 },
    });
    expect(pack.provider.resolve(request('A'))).toBeUndefined();
  });

  test.each([
    { ...manifest, schema: 2 },
    { ...manifest, faces: [a, { ...b, id: a.id }] },
    { ...manifest, faces: [a, { ...b, style: 'normal' }] },
    { ...manifest, faces: [{ ...a, sha256: 'invalid' }, b] },
    { ...manifest, faces: [{ ...a, ascent: Number.NaN }, b] },
    { ...manifest, routes: [{ role: 'text', faces: ['Unknown'] }] },
    { ...manifest, routes: [{ role: 'text', faces: ['Normal'], aliases: { A: 'B' } }] },
  ])('rejects an invalid custom manifest', input => {
    expect(() => createFontPack(input as CompiledFontManifest, { resolveUrl })).toThrow(TypeError);
  });
});
