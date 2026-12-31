import assert from 'node:assert/strict';
import { cpus, platform, release, totalmem } from 'node:os';
import { performance } from 'node:perf_hooks';
import { parseArgs } from 'node:util';

import { parseLatex } from '../packages/core/dist/index.js';
import { layoutFormula } from '../packages/core/dist/layout.js';
import { fromMathML, fromOmml, toMathML } from '../packages/core/dist/mathml.js';
import { createNumberingCoordinator } from '../packages/core/dist/numbering.js';
import { renderSvg } from '../packages/core/dist/svg.js';

const { values } = parseArgs({
  options: {
    samples: { type: 'string', default: '120' },
    warmup: { type: 'string', default: '30' },
  },
});
const sampleCount = Number(values.samples);
const warmupCount = Number(values.warmup);
assert(Number.isSafeInteger(sampleCount) && sampleCount >= 1 && sampleCount <= 10000, 'samples must be 1–10000');
assert(Number.isSafeInteger(warmupCount) && warmupCount >= 0 && warmupCount <= 10000, 'warmup must be 0–10000');

for (const name of ['window', 'document', 'DOMParser', 'HTMLElement', 'SVGElement']) {
  assert(!(name in globalThis), `The Node benchmark requires no DOM globals: ${name}`);
}

const officeRun = text => `<m:r><m:t>${text}</m:t></m:r>`;
const office = content => `<m:oMath xmlns:m="http://schemas.openxmlformats.org/officeDocument/2006/math">${content}</m:oMath>`;
const officeFraction = (numerator, denominator) =>
  `<m:f><m:num>${officeRun(numerator)}</m:num><m:den>${officeRun(denominator)}</m:den></m:f>`;
const officeScript = (kind, base, exponent) =>
  `<m:${kind}><m:e>${officeRun(base)}</m:e><m:${kind === 'sSup' ? 'sup' : 'sub'}>${officeRun(exponent)}</m:${kind === 'sSup' ? 'sup' : 'sub'}></m:${kind}>`;
const officeMatrixRow = cells => `<m:mr>${cells.map(cell => `<m:e>${officeRun(cell)}</m:e>`).join('')}</m:mr>`;
const longTerms = Array.from({ length: 32 }, (_, index) => `x_{${index + 1}}`);
const fixtures = [
  {
    name: 'simple', latex: 'E=mc^2',
    omml: office(officeRun('E=m') + officeScript('sSup', 'c', '2')),
  },
  {
    name: 'medium', latex: String.raw`\frac{-b\pm\sqrt{b^2-4ac}}{2a}`,
    omml: office(`<m:f><m:num>${officeRun('-b±')}<m:rad><m:deg/><m:e>${officeScript('sSup', 'b', '2') + officeRun('-4ac')}</m:e></m:rad></m:num><m:den>${officeRun('2a')}</m:den></m:f>`),
  },
  {
    name: 'complex',
    latex: String.raw`\begin{aligned}\int_0^1x^2\,dx&=\frac{1}{3} \\ A&=\begin{pmatrix}a&b\\c&d\end{pmatrix}\end{aligned}`,
    omml: office(`<m:nary><m:sub>${officeRun('0')}</m:sub><m:sup>${officeRun('1')}</m:sup><m:e>${officeScript('sSup', 'x', '2')}${officeRun('dx')}</m:e></m:nary>${officeRun('=')}${officeFraction('1', '3')}${officeRun('+')}<m:d><m:e><m:m>${officeMatrixRow(['a', 'b'])}${officeMatrixRow(['c', 'd'])}</m:m></m:e></m:d>`),
  },
  {
    name: 'long', latex: longTerms.join('+'), wrapWidth: 240,
    omml: office(longTerms.map((_, index) => officeScript('sSub', 'x', index + 1)).join(officeRun('+'))),
  },
];

function checked(result, label) {
  assert(result.ok, `${label}: ${JSON.stringify(result.diagnostics)}`);
  return result;
}

function measure(fixture, operation, run) {
  for (let iteration = 0; iteration < warmupCount; iteration++) run();
  const samplesMs = [];
  for (let iteration = 0; iteration < sampleCount; iteration++) {
    const start = performance.now();
    run();
    samplesMs.push(performance.now() - start);
  }
  const sorted = [...samplesMs].sort((a, b) => a - b);
  const percentile = fraction => sorted[Math.ceil(sorted.length * fraction) - 1];
  return {
    fixture,
    operation,
    p50Ms: percentile(0.5),
    p95Ms: percentile(0.95),
    meanMs: samplesMs.reduce((sum, value) => sum + value, 0) / samplesMs.length,
    samplesMs,
  };
}

const results = [];
for (const { name, latex, omml, wrapWidth } of fixtures) {
  const document = checked(parseLatex(latex), name).doc;
  const layoutOptions = { display: 'block', displayMode: true, fontSize: 24 };
  const svgOptions = { display: 'block' };
  if (wrapWidth !== undefined) {
    Object.assign(layoutOptions, { maxWidth: wrapWidth, wrap: {} });
    Object.assign(svgOptions, { maxWidth: wrapWidth });
    assert(layoutFormula(document, layoutOptions).lines.length > 1, 'long fixture must wrap');
  }

  const mathmlOptions = { display: 'block', annotation: false };
  const mathml = checked(toMathML(latex, mathmlOptions), `${name} export`).mathml;
  assert(checked(fromMathML(mathml, { preferAnnotation: false }), `${name} MathML import`).latex.length > 0);
  assert(checked(fromOmml(omml), `${name} OMML import`).latex.length > 0);
  assert(renderSvg(document, svgOptions).svg.startsWith('<svg '), `${name} SVG output missing`);

  results.push(
    measure(name, 'parse + layout', () => layoutFormula(parseLatex(latex).doc, layoutOptions)),
    measure(name, 'renderSvg', () => renderSvg(document, svgOptions)),
    measure(name, 'toMathML', () => toMathML(latex, mathmlOptions)),
    measure(name, 'fromMathML', () => fromMathML(mathml, { preferAnnotation: false })),
    measure(name, 'fromOmml', () => fromOmml(omml)),
  );
}

const formulas = Array.from({ length: 50 }, (_, index) => ({
  id: `formula-${index + 1}`,
  latex: `x_{${index + 1}} = \\frac{${index + 1}}{2}`,
  display: 'block',
  numbered: true,
}));

// Fresh coordinator per call forces a full sync with no cached numbering source or labels.
function synchronizeNumbering() {
  const coordinator = createNumberingCoordinator();
  try {
    coordinator.setFormulas(formulas);
    return coordinator.getSnapshot();
  } finally {
    coordinator.destroy();
  }
}
const snapshot = synchronizeNumbering();
assert.equal(snapshot.entries.length, formulas.length);
assert.equal(snapshot.nextNumber, 51);
results.push(measure('50 distinct formulas', 'setFormulas', synchronizeNumbering));

const cpuInfo = cpus();
process.stdout.write(JSON.stringify({
  environment: {
    platform: platform(), release: release(), arch: process.arch, node: process.version,
    cpu: cpuInfo[0]?.model, logicalCpus: cpuInfo.length, memoryBytes: totalmem(),
  },
  samples: sampleCount,
  warmup: warmupCount,
  unit: 'milliseconds per operation',
  fixtures: fixtures.map(({ name, latex, wrapWidth }) => ({ name, latex, wrapWidth })),
  results,
}, null, 2) + '\n');
