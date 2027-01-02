function formula(document: Document, display: 'inline' | 'block', id: string, latex: string): HTMLElement {
  const node = document.createElement(display === 'block' ? 'div' : 'span');
  node.dataset.fxType = 'formula';
  node.dataset.fxDisplay = display;
  node.dataset.fxId = id;
  node.dataset.latex = latex;
  node.textContent = latex;
  return node;
}

export function sampleContent(document: Document, longId = 'observations'): string {
  const sample = document.createElement('section');
  const intro = document.createElement('p');
  intro.append('Take ', formula(document, 'inline', 'samples', 'n=12'), ' measurements and compute their mean.');
  const average = formula(document, 'block', 'average', String.raw`\bar{x}=\frac{1}{n}\sum_{k=1}^{n} x_k`);
  const reference = document.createElement('span');
  reference.dataset.fxType = 'ref';
  reference.dataset.fxTarget = longId;
  reference.textContent = 'the next formula';
  const note = document.createElement('p');
  note.append('The total in ', reference, ' wraps automatically as the editor narrows.');
  const total = formula(document, 'block', longId, 'S=x_1+x_2+x_3+x_4+x_5+x_6+x_7+x_8+x_9+x_{10}+x_{11}+x_{12}');
  const tail = document.createElement('p');
  tail.textContent = 'Try editing a formula or inserting a new one.';
  sample.append(intro, average, note, total, tail);
  return sample.innerHTML;
}
