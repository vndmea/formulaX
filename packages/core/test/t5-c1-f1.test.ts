import { describe, expect, it } from 'vitest';
import { parseLatex, serializeFormulaDoc } from '../src/index';
import { expandLatex } from '../src/kernel/latex/gullet';

const tex = String.raw;

function expanded(source: string) {
  const result = expandLatex(source);
  if (!result.ok) throw new Error(JSON.stringify(result.diagnostics));
  expect(result.posMap).toHaveLength(result.text.length);
  expect(result.posMap.every((pos) => pos >= 0 && pos <= source.length)).toBe(true);
  return result;
}

function parsed(source: string) {
  const result = parseLatex(source);
  if (!result.ok) throw new Error(JSON.stringify(result.diagnostics));
  return result.doc;
}

describe('T5-C1 zero-argument builtins in macro bodies and arguments', () => {
  it.each([
    [tex`\def\x{\R}\x`, tex`\mathbb{R}`],
    [tex`\newcommand{\x}{\R}\x`, tex`\mathbb{R}`],
    [tex`\def\a{\b}\def\b{\R}\a`, tex`\mathbb{R}`],
    [tex`\def\x{\R\R}\x`, tex`\mathbb{R}\mathbb{R}`],
    [tex`\def\x{\larr}\x`, tex`\leftarrow`],
    [tex`\def\x{\R}\def\R{1}\x`, '1'],
  ])('resolves %s at call time', (source, expected) => {
    expect(serializeFormulaDoc(parsed(source))).toBe(expected);
  });

  it.each(['edef', 'xdef'])('captures builtins in %s unless noexpand defers resolution', (definition) => {
    expect(serializeFormulaDoc(parsed('\\' + definition + tex`\x{\R}\def\R{1}\x`))).toBe(tex`\mathbb{R}`);
    expect(serializeFormulaDoc(parsed('\\' + definition + tex`\x{\noexpand\R}\def\R{1}\x`))).toBe('1');
  });

  it.each(['edef', 'xdef'])('keeps the boundary after a command preserved by noexpand in %s', (definition) => {
    const source = tex`\def\leftarrow{\noexpand\alpha}` + '\\' + definition + tex`\f#1{\larr#1}\f{x}`;
    const { text, posMap } = expanded(source);
    expect(text).toBe(tex`\alpha x`);
    expect(posMap[0]).toBe(source.indexOf(tex`\alpha`));
    expect(posMap[text.length - 1]).toBe(source.lastIndexOf('x'));
    const doc = parsed(source);
    const expectedSymbols = [
      { type: 'symbol', command: 'alpha' },
      { type: 'symbol', value: 'x' },
    ];
    expect(doc.root.children).toMatchObject(expectedSymbols);
    expect(parsed(serializeFormulaDoc(doc)).root.children).toMatchObject(expectedSymbols);
  });

  it('retains the global capture made by xdef inside a group', () => {
    const source = tex`{\xdef\x{\R}}\def\R{1}\x`;
    expect(expanded(source).text).toBe(tex`{}\mathbb{R}`);
    expect(serializeFormulaDoc(parsed(source))).toContain(tex`\mathbb{R}`);
  });

  it.each([
    ['def', 14],
    ['edef', 15],
    ['xdef', 15],
  ] as const)('preserves the control-word boundary and original space for %s', (definition, spacePos) => {
    const joined = '\\' + definition + tex`\f#1{\larr#1}\f{x}`;
    const spaced = '\\' + definition + tex`\f#1{\larr #1}\f{x}`;

    for (const source of [joined, spaced]) {
      expect(expanded(source).text).toBe(tex`\leftarrow x`);
      expect(parsed(source).root.children).toMatchObject([
        { type: 'symbol', command: 'leftarrow' },
        { type: 'symbol', value: 'x' },
      ]);
    }

    const spacedResult = expanded(spaced);
    expect(spacedResult.posMap[spacedResult.text.indexOf(' ')]).toBe(spacePos);
  });

  it('retains the boundary between a new expansion and a following macro output', () => {
    const source = tex`\def\f{\larr}\def\g{x}\f\g`;
    expect(expanded(source).text).toBe(tex`\leftarrow x`);
    expect(parsed(source).root.children).toHaveLength(2);
  });

  it.each([
    [tex`\bra{\R}`, 5],
    [tex`\def\f#1{#1}\f{\R}`, 15],
    [tex`\def\f#1{\R #1}\f{x}`, 15],
    [tex`\def\x{q\R}\x`, 11],
    [tex`\edef\x{\R}\x`, 8],
  ] as const)('maps the generated command in %s to offset %i', (source, expectedPos) => {
    parsed(source);
    const { text, posMap } = expanded(source);
    const commandStart = text.indexOf(tex`\mathbb`);
    expect(commandStart).toBeGreaterThanOrEqual(0);
    expect(posMap[commandStart]).toBe(expectedPos);
  });

  it('keeps ordinary source positions and remaps an error following a builtin', () => {
    const { posMap } = expanded(tex`\def\x{q\R}\x`);
    expect(posMap[0]).toBe(7);
    expect(parseLatex(tex`\def\x{\R\bogus}\x`)).toMatchObject({
      ok: false, diagnostics: [{ type: 'unsupported-command', position: 9 }],
    });
  });

  it('does not expand primitives or parameterized builtins from an ordinary macro body', () => {
    for (const source of [
      tex`\def\x{\noexpand\R}\x`,
      tex`\def\x{\bra{a}}\x`,
      tex`\def\x{\Braket{a|b}}\x`,
    ]) {
      expect(parseLatex(source)).toMatchObject({
        ok: false, diagnostics: [{ type: 'unsupported-command', position: 7 }],
      });
    }
  });

  it.each([
    [tex`\noexpand\R a`, ' a', [11, 12]],
    [tex`\def\f#1{q #1}\f{x}`, 'q x', [9, 10, 17]],
    [tex`\larr x`, tex`\leftarrow x`, [0, 1, 2, 3, 4, 5, 6, 7, 7, 7, 5, 6]],
    [
      tex`\Braket{a|b}`,
      tex`\left\langle a\,\middle\vert\,b\right\rangle`,
      [0, 1, 2, 3, 4, 0, 1, 2, 3, 4, 5, 6, 0, 8, 9, 10, 9, 10, 11, 12, 12, 12, 12,
        9, 10, 11, 12, 12, 9, 10, 10, 0, 1, 2, 3, 4, 5, 0, 1, 2, 3, 4, 5, 6],
    ],
    [tex`\R`, tex`\mathbb{R}`, [0, 1, 2, 2, 2, 2, 2, 2, 2, 2]],
  ] as const)('preserves baseline output and positions for %s', (source, text, posMap) => {
    expect(expanded(source)).toMatchObject({ text, posMap });
  });

  it('shares the existing budget across definition and call time', () => {
    const call = (n: number) => tex`\def\x{${tex`\R`.repeat(n)}}\x`;
    const definition = (n: number) => tex`\edef\x{${tex`\R`.repeat(n)}}`;

    expect(expanded(call(999)).text).toHaveLength(9990);
    expect(expanded(definition(1000)).text).toBe('');
    expect(expanded(definition(999) + tex`\x`).text).toHaveLength(9990);

    for (const [source, position] of [
      [call(1000), call(1000).length - 2],
      [definition(1001), 0],
      [definition(1000) + tex`\x`, definition(1000).length],
      [tex`\def\x{\x}\x`, 10],
    ] as const) {
      expect(expandLatex(source)).toMatchObject({
        ok: false, diagnostics: [{ type: 'macro-expansion-limit', position }],
      });
    }
  });
});
