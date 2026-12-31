import { OMML_NS } from '../contracts';
import { attr, elements, textOnly, type XmlElement } from './markup';
import { bigOperator, delimiter, LatexWriter, unsupported } from './latex-writer';
import { MarkupError } from './tokens';

const WORD_NS = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';

function children(node: XmlElement): XmlElement[] {
  if (node.children.some(child => typeof child === 'string' && child.trim() !== '')) unsupported(node);
  return elements(node);
}

function props(node: XmlElement, accepted: readonly string[]): ReadonlyMap<string, string> {
  const values = new Map<string, string>();
  for (const child of children(node)) {
    if (child.namespace === WORD_NS && child.name === 'rPr') continue;
    if (child.namespace !== OMML_NS || !accepted.includes(child.name) || values.has(child.name)) unsupported(child);
    if (child.name === 'ctrlPr') {
      for (const run of children(child)) if (run.namespace !== WORD_NS || run.name !== 'rPr') unsupported(run);
      values.set(child.name, '');
      continue;
    }
    if (children(child).length && child.name !== 'mcs') unsupported(child);
    values.set(child.name, attr(child, 'val', OMML_NS) ?? attr(child, 'val') ?? '1');
  }
  return values;
}

function structure(node: XmlElement, propertyName: string, accepted: readonly string[], expected?: readonly string[]): {
  slots: XmlElement[];
  properties: ReadonlyMap<string, string>;
} {
  const slots = children(node);
  if (slots.some(child => child.namespace !== OMML_NS)) unsupported(node);
  const properties = slots[0]?.name === propertyName ? props(slots.shift()!, accepted) : new Map<string, string>();
  if (expected && (slots.length !== expected.length || slots.some((slot, index) => slot.name !== expected[index]))) {
    unsupported(node);
  }
  return { slots, properties };
}

function truthy(value: string | undefined): boolean {
  return value === '1' || value === 'true' || value === 'on';
}

function hasContent(node: XmlElement): boolean {
  return node.children.some(child => typeof child === 'string' ? child.trim().length : true);
}

function content(writer: LatexWriter, node: XmlElement): void {
  for (const child of children(node)) writeOffice(writer, child);
}

function arg(writer: LatexWriter, node: XmlElement): () => void {
  return () => content(writer, node);
}

function script(writer: LatexWriter, marker: string, node?: XmlElement): void {
  if (node && hasContent(node)) {
    writer.write(marker);
    writer.group(arg(writer, node));
  }
}

function writeRun(writer: LatexWriter, node: XmlElement): void {
  const items = children(node);
  const properties = items[0]?.namespace === OMML_NS && items[0].name === 'rPr'
    ? props(items.shift()!, ['lit', 'scr', 'sty', 'aln', 'nor', 'brk', 'ctrlPr'])
    : new Map<string, string>();
  while (items[0]?.namespace === WORD_NS && items[0].name === 'rPr') items.shift();
  if (items.length === 0 || items.some(item => item.namespace !== OMML_NS || item.name !== 't')) unsupported(node);
  if (properties.has('scr') || properties.has('sty')) writer.warnStyle(node);
  for (const item of items) {
    const text = textOnly(item);
    if (!text.trim()) continue;
    if (truthy(properties.get('nor'))) writer.text(text);
    else writer.atom(text, item, 'run');
  }
}

function writeScripts(writer: LatexWriter, node: XmlElement): void {
  const { slots } = structure(node, node.name + 'Pr', ['ctrlPr'],
    node.name === 'sPre' ? ['sub', 'sup', 'e'] :
      node.name === 'sSubSup' ? ['e', 'sub', 'sup'] :
        node.name === 'sSub' ? ['e', 'sub'] : ['e', 'sup']);
  if (node.name === 'sPre') {
    if (hasContent(slots[0]) || hasContent(slots[1])) writer.write('{}');
    script(writer, '_', slots[0]);
    script(writer, '^', slots[1]);
    content(writer, slots[2]);
  } else {
    if (!hasContent(slots[0])) unsupported(node);
    writer.group(arg(writer, slots[0]));
    script(writer, node.name === 'sSup' ? '^' : '_', slots[1]);
    if (node.name === 'sSubSup') script(writer, '^', slots[2]);
  }
}

function writeNary(writer: LatexWriter, node: XmlElement): void {
  const { slots: [sub, sup, body], properties } = structure(node, 'naryPr',
    ['chr', 'limLoc', 'grow', 'subHide', 'supHide', 'ctrlPr'], ['sub', 'sup', 'e']);
  const glyph = properties.get('chr') ?? '∫';
  const command = bigOperator(glyph);
  if (!command) unsupported(node);
  const location = properties.get('limLoc');
  if (location && location !== 'undOvr' && location !== 'subSup') unsupported(node);
  writer.command(command);
  if (location) writer.command(location === 'undOvr' ? 'limits' : 'nolimits');
  if (!truthy(properties.get('subHide'))) script(writer, '_', sub);
  if (!truthy(properties.get('supHide'))) script(writer, '^', sup);
  content(writer, body);
}

function writeDelimiters(writer: LatexWriter, node: XmlElement): void {
  const { slots, properties } = structure(node, 'dPr', ['begChr', 'endChr', 'sepChr', 'shp', 'grow', 'ctrlPr']);
  if (!slots.length || slots.some(slot => slot.name !== 'e')) unsupported(node);
  const open = delimiter(properties.get('begChr') ?? '(', node);
  const close = delimiter(properties.get('endChr') ?? ')', node);
  const separator = properties.get('sepChr') ?? '|';
  writer.command('left');
  writer.write(open);
  slots.forEach((slot, index) => {
    if (index && separator) {
      if (separator === ',' || separator === ';') writer.atom(separator, node, 'operator');
      else {
        writer.command('middle');
        writer.write(delimiter(separator, node));
      }
    }
    content(writer, slot);
  });
  writer.command('right');
  writer.write(close);
}

function writeMatrix(writer: LatexWriter, node: XmlElement): void {
  const { slots, properties } = structure(node, 'mPr',
    ['baseJc', 'plcHide', 'rSpRule', 'cGpRule', 'rSp', 'cSp', 'cGp', 'mcs', 'ctrlPr']);
  if (!slots.length || slots.some(slot => slot.name !== 'mr')) unsupported(node);
  if (properties.size) writer.warnStyle(node);
  writer.write('\\begin{matrix}');
  slots.forEach((row, index) => {
    const cells = children(row);
    if (!cells.length || cells.some(cell => cell.namespace !== OMML_NS || cell.name !== 'e')) unsupported(row);
    if (index) writer.write('\\\\');
    cells.forEach((cell, col) => {
      if (col) writer.write('&');
      content(writer, cell);
    });
  });
  writer.write('\\end{matrix}');
}

const accents = new Map([
  ['̂', 'hat'], ['^', 'hat'], ['̃', 'tilde'], ['~', 'tilde'], ['̄', 'overline'], ['¯', 'overline'],
  ['⃗', 'vec'], ['→', 'vec'], ['←', 'overleftarrow'], ['⃡', 'overleftrightarrow'],
  ['̇', 'dot'], ['̈', 'ddot'], ['̆', 'breve'], ['̌', 'check'], ['́', 'acute'], ['̀', 'grave'],
]);

function writeOffice(writer: LatexWriter, node: XmlElement): void {
  if (node.namespace !== OMML_NS) unsupported(node);
  switch (node.name) {
    case 'oMath':
      content(writer, node);
      break;
    case 'r':
      writeRun(writer, node);
      break;
    case 'f': {
      const { slots: [numerator, denominator], properties } = structure(node, 'fPr', ['type', 'ctrlPr'], ['num', 'den']);
      const type = properties.get('type') ?? 'bar';
      if (type === 'noBar') {
        writer.write('\\genfrac{}{}{0pt}{}');
        writer.group(arg(writer, numerator));
        writer.group(arg(writer, denominator));
      } else {
        if (type === 'lin' || type === 'skw') writer.warnStyle(node);
        else if (type !== 'bar') unsupported(node);
        writer.macro('frac', arg(writer, numerator), arg(writer, denominator));
      }
      break;
    }
    case 'rad': {
      const { slots, properties } = structure(node, 'radPr', ['degHide', 'ctrlPr']);
      const hidden = truthy(properties.get('degHide'));
      if (!(slots.length === 2 && slots[0].name === 'deg' && slots[1].name === 'e') &&
          !(hidden && slots.length === 1 && slots[0].name === 'e')) unsupported(node);
      writer.command('sqrt');
      if (!hidden && hasContent(slots[0])) {
        writer.write('[');
        writer.group(arg(writer, slots[0]));
        writer.write(']');
      }
      writer.group(arg(writer, slots.at(-1)!));
      break;
    }
    case 'sSub':
    case 'sSup':
    case 'sSubSup':
    case 'sPre':
      writeScripts(writer, node);
      break;
    case 'd':
      writeDelimiters(writer, node);
      break;
    case 'nary':
      writeNary(writer, node);
      break;
    case 'm':
      writeMatrix(writer, node);
      break;
    case 'acc': {
      const { slots: [base], properties } = structure(node, 'accPr', ['chr', 'ctrlPr'], ['e']);
      const command = accents.get(properties.get('chr') ?? '̂');
      if (!command) unsupported(node);
      writer.macro(command, arg(writer, base));
      break;
    }
    case 'bar': {
      const { slots: [base], properties } = structure(node, 'barPr', ['pos', 'ctrlPr'], ['e']);
      const position = properties.get('pos') ?? 'bot';
      if (position !== 'top' && position !== 'bot') unsupported(node);
      writer.macro(position === 'top' ? 'overline' : 'underline', arg(writer, base));
      break;
    }
    case 'limLow':
    case 'limUpp': {
      const { slots: [base, note] } = structure(node, node.name + 'Pr', ['ctrlPr'], ['e', 'lim']);
      writer.macro(node.name === 'limLow' ? 'underset' : 'overset', arg(writer, note), arg(writer, base));
      break;
    }
    default:
      unsupported(node);
  }
}

export function convertOffice(root: XmlElement): LatexWriter {
  if (root.namespace !== OMML_NS) unsupported(root);
  const writer = new LatexWriter();
  if (root.name === 'oMathPara') {
    const { slots } = structure(root, 'oMathParaPr', ['jc', 'ctrlPr']);
    if (slots.some(slot => slot.name !== 'oMath')) unsupported(root);
    if (slots.length !== 1) throw new MarkupError(slots.length ? 'MULTIPLE_FORMULAS' : 'NO_FORMULA', root.position);
    writeOffice(writer, slots[0]);
  } else if (root.name === 'oMath') {
    writeOffice(writer, root);
  } else {
    unsupported(root);
  }
  return writer;
}
