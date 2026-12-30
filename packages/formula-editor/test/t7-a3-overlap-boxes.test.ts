import { describe, expect, it } from 'vitest';
import { createKernelSession, parseLatex, serializeFormulaDoc } from '../src/index';
import { layoutFormula } from '../src/layout/layout';
import type { FormulaMetrics } from '../src/layout/types';

const fontSize = 56;
const metrics: FormulaMetrics = {
  measureText: (value, style) => ({ width: Array.from(value).length * style.fontSize / 2, height: style.fontSize }),
};

function parse(source: string) {
  const result = parseLatex(source);
  if (!result.ok) throw new Error(source + ' ' + JSON.stringify(result.diagnostics));
  return result.doc;
}

function boxes(source: string) {
  return layoutFormula(parse(source), metrics, { fontSize }).root.children!;
}

it.each(['phantom', 'hphantom', 'vphantom', 'smash', 'mathllap', 'mathrlap', 'mathclap', 'llap', 'rlap'])(
  'retains %s spelling, accepts a bare argument and saves explicit empty arguments',
  (name) => {
    const command = '\\' + name;
    expect(serializeFormulaDoc(parse(command + ' x'))).toBe(command + '{x}');
    const session = createKernelSession();
    expect(session.loadLatex(command + '{}')).toEqual({ ok: true });
    expect(session.save()).toEqual({ ok: true, latex: command + '{}' });
    expect(parseLatex(command)).toMatchObject({
      ok: false, diagnostics: [{ type: 'unclosed-group', position: command.length }],
    });
  },
);

it.each(['phantom', 'hphantom', 'vphantom', 'smash', 'llap', 'rlap'])(
  'accepts %s as an atom inside ordinary text and color boxes',
  (name) => {
    const content = 'a\\' + name + '{wide}b';
    for (const source of ['\\text{' + content + '}', '\\text{\\sout{' + content + '}}', '\\colorbox{red}{' + content + '}']) {
      expect(serializeFormulaDoc(parse(source))).toBe(source);
    }
  },
);

it('covers math-only and inline math entry points independently', () => {
  for (const name of ['mathllap', 'mathrlap', 'mathclap']) {
    expect(parseLatex('\\text{a\\' + name + '{x}b}')).toMatchObject({
      ok: false, diagnostics: [{ type: 'unsupported-command', position: 7 }],
    });
    const source = '\\text{a\\(\\' + name + '{x}\\)b}';
    expect(serializeFormulaDoc(parse(source))).toBe(source);
  }
  expect(serializeFormulaDoc(parse('\\llap{a $x$ b}'))).toBe('\\llap{a \\(x\\) b}');
  expect(parseLatex('\\text{a $x$ b}')).toMatchObject({ ok: false });
});

it('traverses an invisible editable row and keeps reinsertion in text box mode', () => {
  const session = createKernelSession();
  expect(session.loadLatex('a\\phantom{b}\\llap{x}')).toEqual({ ok: true });
  const root = session.getDoc().root;
  const [, phantom, lap] = root.children;
  if (phantom.type !== 'box' || phantom.command !== 'phantom'
    || lap.type !== 'box' || lap.command !== 'llap') throw new Error('expected editable boxes');
  session.setCaret(root.id, 1);
  session.moveCaretRight();
  expect(session.getSelection()).toMatchObject({ rowId: phantom.body.id, offset: 0 });
  session.setCaret(lap.body.id, 1);
  expect(session.pasteLatex('$y$')).toEqual({ ok: true });
  expect(session.save()).toEqual({ ok: true, latex: 'a\\phantom{b}\\llap{x\\(y\\)}' });
});

describe('logical box metrics and painted coordinates', () => {
  const body = '\\frac{g}{y}';

  it('suppresses all paint but keeps the corresponding phantom dimensions', () => {
    const original = boxes(body)[0];
    const phantom = boxes('\\phantom{' + body + '}')[0];
    const horizontal = boxes('\\hphantom{' + body + '}')[0];
    const vertical = boxes('\\vphantom{' + body + '}')[0];
    expect(phantom).toMatchObject({ width: original.width, height: original.height, hiddenContent: true });
    expect(horizontal).toMatchObject({ width: original.width, height: 0, hiddenContent: true });
    expect(vertical).toMatchObject({ width: 0, height: original.height, hiddenContent: true });
    expect(boxes('\\mathstrut')[0]).toMatchObject({ width: 0, height: fontSize });
    expect(serializeFormulaDoc(parse('\\text{a\\mathstrut b}'))).toBe('\\text{a\\mathstrut b}');
    const colored = '\\text{a\\phantom{\\textcolor{red}{gyp}\\fcolorbox{black}{red}{w}}b}';
    expect(serializeFormulaDoc(parse(colored))).toBe(colored);
  });

  it('keeps smash ink on its original row alignment as it suppresses logical height', () => {
    const [, reference] = boxes('x' + body);
    const referenceRule = reference.ruleY!;
    for (const [option, top, bottom] of [
      ['', false, false], ['[t]', false, true], ['[b]', true, false],
      ['[bt]', false, false], ['[]', true, true],
    ] as const) {
      const [left, smash] = boxes('x\\smash' + option + '{' + body + '}');
      expect(smash).toMatchObject({ width: reference.width, paintOverflow: true });
      const height = (top ? referenceRule + 0.5 : 0) + (bottom ? reference.height - referenceRule - 0.5 : 0);
      expect(smash.height).toBeCloseTo(height, 6);
      expect(smash.children![0].children![0].ruleY! + 0.5).toBeCloseTo(left.y + left.height / 2, 6);
    }
    expect(serializeFormulaDoc(parse('\\smash[ b t t ]{x}'))).toBe('\\smash[btt]{x}');
    expect(parseLatex('\\smash[tq]{x}')).toMatchObject({
      ok: false, diagnostics: [{ type: 'invalid-character', position: 8 }],
    });
  });

  it.each([['mathllap', -1], ['mathrlap', 0], ['mathclap', -0.5], ['llap', -1], ['rlap', 0]])(
    'places the %s body at the expected fractional shift without advance',
    (name, shift) => {
      const [left, lap, right] = boxes('a\\' + name + '{wide}b');
      const child = lap.children![0];
      expect(lap).toMatchObject({ width: 0, paintOverflow: true });
      expect(child.x - lap.x).toBeCloseTo(child.width * shift, 7);
      expect(right.x).toBeCloseTo(left.x + left.width, 7);
    },
  );

  it('inherits both edge classes only for full phantom', () => {
    const equal = boxes('a=b');
    const phantom = boxes('a\\phantom{=}b');
    const smash = boxes('a\\smash{=}b');
    const lap = boxes('a\\mathllap{=}b');
    expect(phantom[2].x).toBe(equal[2].x);
    expect(smash[2].x).toBe(2 * smash[0].width);
    expect(lap[2].x).toBe(lap[0].width);
  });
});
