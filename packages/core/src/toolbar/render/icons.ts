const SVG_NS = 'http://www.w3.org/2000/svg';

function toolbarGlyph(document: Document, viewBox: string, pathData: string): SVGSVGElement {
  const svg = document.createElementNS(SVG_NS, 'svg');
  const path = document.createElementNS(SVG_NS, 'path');
  svg.setAttribute('viewBox', viewBox);
  path.setAttribute('d', pathData);
  path.setAttribute('fill', 'currentColor');
  svg.append(path);
  return svg;
}

export const presetsIcon = (document: Document) => toolbarGlyph(document, '0 0 22 23',
  'M13.4 4.8c-.4-1-1.1-1.5-2-1.4-1.6.2-2.4 2.1-3 4.4L8 9.4h3.2l-.3 1H7.7L6 17c-.7 2.7-1.7 4-3.6 4.1' +
  '-.8 0-1.5-.4-1.5-1.1 0-.5.4-.9.9-.9.6 0 1 .4 1 1 .8-.3 1.2-1.2 1.7-3.3l1.6-6.4H3.8l.3-1h2.2l.4-1.4' +
  'c.9-3.6 2.5-5.6 5-5.6 1.3 0 2.5.6 2.6 1.4 0 .5-.4 1-.9 1Z' +
  'M11.6 12.1c.2-.5.8-.9 1.4-.9 1.2 0 1.8 1.6 2.3 3.4 1.2-2 2.5-3.5 4-3.5.8 0 1.3.5 1.2 1.2' +
  '-.1.5-.5.8-1 .8-.4 0-.8-.2-1-.6-.9.2-1.8 1.3-2.8 3l.4 1.6c.3 1.2.7 1.8 1.3 1.8.6 0 1.1-.5 1.5-1.1' +
  'l.6.4c-.7 1.1-1.7 1.9-2.7 1.9-1.1 0-1.8-.9-2.1-2.2l-.2-.9c-1 1.5-2.4 3.1-3.7 3.1' +
  '-.8 0-1.3-.5-1.2-1.1.1-.5.5-.8 1-.8.5 0 .8.2 1 .6.9-.4 1.8-1.5 2.5-2.8l-.4-1.6' +
  'c-.3-1.2-.6-1.7-1.2-1.7-.4 0-.7.3-1 .7l-.6-.3Z');
export const previousSymbolsIcon = (document: Document) => toolbarGlyph(document, '0 0 12 12', 'M2 9 6 3l4 6Z');
export const nextSymbolsIcon = (document: Document) => toolbarGlyph(document, '0 0 12 12', 'M2 3h8l-4 6Z');
export const expandSymbolsIcon = (document: Document) => toolbarGlyph(document, '0 0 12 12',
  'M2 3h8v1.25H2Z M2.5 5.25h7L6 9Z');

export function moreIcon(document: Document): SVGSVGElement {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('fill', 'currentColor');
  for (const center of [5, 12, 19]) {
    const dot = document.createElementNS(SVG_NS, 'circle');
    dot.setAttribute('cx', String(center));
    dot.setAttribute('cy', '12');
    dot.setAttribute('r', '2');
    svg.append(dot);
  }
  return svg;
}

export function resetIcon(document: Document): SVGSVGElement {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  const arrow = document.createElementNS(SVG_NS, 'path');
  arrow.setAttribute('d', 'M6 10a6 6 0 1 1 1 7M6 6v4h4');
  arrow.setAttribute('fill', 'none');
  arrow.setAttribute('stroke', 'currentColor');
  arrow.setAttribute('stroke-width', '1.5');
  arrow.setAttribute('stroke-linecap', 'round');
  arrow.setAttribute('stroke-linejoin', 'round');
  svg.appendChild(arrow);
  return svg;
}
