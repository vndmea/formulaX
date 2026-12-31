import { MATHML_NS } from '../contracts';
import { attr, elements, textOnly, type XmlElement } from './markup';
import { bigOperator, delimiter, LatexWriter, unsupported } from './latex-writer';

const styles = new Map([
  ['normal', 'mathrm'], ['bold', 'mathbf'], ['italic', 'mathit'], ['bold-italic', 'boldsymbol'],
  ['double-struck', 'mathbb'], ['fraktur', 'mathfrak'], ['script', 'mathcal'],
  ['sans-serif', 'mathsf'], ['monospace', 'mathtt'],
]);

const accentsOver = new Map([
  ['^', 'hat'], ['ˆ', 'hat'], ['~', 'tilde'], ['˜', 'tilde'], ['¯', 'overline'], ['‾', 'overline'],
  ['→', 'overrightarrow'], ['←', 'overleftarrow'], ['↔', 'overleftrightarrow'], ['⏞', 'overbrace'],
  ['˙', 'dot'], ['¨', 'ddot'], ['˘', 'breve'], ['ˇ', 'check'], ['´', 'acute'], [String.fromCharCode(96), 'grave'],
]);
const accentsUnder = new Map([
  ['_', 'underline'], ['¯', 'underline'], ['‾', 'underline'], ['⏟', 'underbrace'],
  ['→', 'underrightarrow'], ['←', 'underleftarrow'], ['↔', 'underleftrightarrow'],
]);

function children(node: XmlElement): XmlElement[] {
  if (node.children.some(child => typeof child === 'string' && child.trim() !== '')) unsupported(node);
  const list = elements(node);
  for (const child of list) if (child.namespace !== MATHML_NS) unsupported(child);
  return list;
}

function slots(node: XmlElement, count: number): XmlElement[] {
  const list = children(node);
  if (list.length !== count) unsupported(node);
  return list;
}

export function findSemantics(root: XmlElement): XmlElement | undefined {
  const list = children(root);
  if (list.length === 1 && list[0].name === 'semantics') return list[0];
  return undefined;
}

export function annotationCandidates(semantics: XmlElement): XmlElement[] {
  return children(semantics).slice(1).filter(
    node => node.name === 'annotation' && attr(node, 'encoding') === 'application/x-tex',
  );
}

function semanticsBody(node: XmlElement): XmlElement {
  const list = children(node);
  if (!list.length || list[0].name === 'annotation' || list[0].name === 'annotation-xml' ||
      list.slice(1).some(child => child.name !== 'annotation' && child.name !== 'annotation-xml')) unsupported(node);
  return list[0];
}

const slotCounts = new Map([['mfrac', 2], ['mroot', 2], ['msup', 2], ['msub', 2], ['msubsup', 3],
  ['mover', 2], ['munder', 2], ['munderover', 3], ['mspace', 0]]);
const textTokens = new Set(['mi', 'mo', 'mn', 'mtext', 'ms']);

export function validatePresentation(node: XmlElement): boolean {
  if (node.namespace !== MATHML_NS) unsupported(node);
  if (node.name === 'semantics') return validatePresentation(semanticsBody(node));
  if (textTokens.has(node.name)) return textOnly(node).trim() !== '';

  const exact = slotCounts.get(node.name);
  const list = exact === undefined ? children(node) : slots(node, exact);
  if (node.name === 'msqrt' && !list.length) unsupported(node);
  if (node.name === 'mtable' && (!list.length || list.some(row => row.name !== 'mtr'))) unsupported(node);
  if (node.name === 'mtr' && (!list.length || list.some(cell => cell.name !== 'mtd'))) unsupported(node);
  if (node.name === 'annotation' || node.name === 'annotation-xml') unsupported(node);
  let hasContent = false;
  for (const child of list) hasContent = validatePresentation(child) || hasContent;
  return hasContent;
}

function hasMathFont(node: XmlElement): boolean {
  const name = attr(node, 'mathvariant');
  return name !== undefined && name !== 'normal';
}

function styled(writer: LatexWriter, node: XmlElement, write: () => void, ownToken = false): void {
  const variant = attr(node, 'mathvariant');
  const foreground = attr(node, 'mathcolor') ?? attr(node, 'color');
  const background = attr(node, 'mathbackground') ?? attr(node, 'background');
  const command = variant === undefined || variant === 'normal' && ownToken ? undefined : styles.get(variant);
  const hex = foreground && /^#[0-9a-f]{3}(?:[0-9a-f]{3})?$/i.test(foreground) ? foreground : undefined;
  if (variant && !command && (variant !== 'normal' || !ownToken) || foreground && !hex || background) writer.warnStyle(node);
  if (attr(node, 'mathsize') || attr(node, 'displaystyle') || attr(node, 'scriptlevel')) writer.warnStyle(node);
  const font = () => command ? writer.macro(command, write) : write();
  if (hex) writer.macro('textcolor', () => writer.write(hex), font);
  else font();
}

function fenceToken(node: XmlElement): string | undefined {
  if (node.namespace !== MATHML_NS || node.name !== 'mo' || attr(node, 'fence') === 'false') return;
  const value = textOnly(node).trim();
  return attr(node, 'fence') === 'true' || /^[()[\]{}|‖∥⟨⟩⌈⌉⌊⌋]$/u.test(value) ? value : undefined;
}

function writeFence(writer: LatexWriter, open: string, close: string, node: XmlElement, body: () => void): void {
  writer.command('left');
  writer.write(delimiter(open, node));
  body();
  writer.command('right');
  writer.write(delimiter(close, node));
}

function writeRow(writer: LatexWriter, node: XmlElement, list: XmlElement[]): void {
  const open = list.length >= 2 ? fenceToken(list[0]) : undefined;
  const close = list.length >= 2 ? fenceToken(list.at(-1)!) : undefined;
  const hasOpen = open !== undefined;
  const hasClose = close !== undefined;
  if (hasOpen && hasClose || hasOpen && attr(list[0], 'form') === 'prefix' ||
      hasClose && attr(list.at(-1)!, 'form') === 'postfix') {
    writeFence(writer, open ?? '', close ?? '', node, () => {
      list.slice(hasOpen ? 1 : 0, hasClose ? -1 : undefined).forEach(child => writeMath(writer, child));
    });
  } else {
    list.forEach(child => writeMath(writer, child));
  }
}

function body(node: XmlElement, writer: LatexWriter): void {
  writeRow(writer, node, children(node));
}

function scriptArg(writer: LatexWriter, marker: string, node: XmlElement): void {
  writer.write(marker);
  writer.group(() => writeMath(writer, node));
}

function writeScriptBase(writer: LatexWriter, base: XmlElement): void {
  // A prescript is represented by scripts on an explicitly empty presentation row.
  if (base.name === 'mrow' && children(base).length === 0) {
    writer.write('{}');
    return;
  }
  // Group multi-token and nested script bases to keep the outer script attached to the whole expression.
  if (base.name === 'mi' && /^[A-Za-z]$/.test(textOnly(base)) && !hasMathFont(base) && !attr(base, 'mathcolor') ||
      base.name === 'mn' && /^\d$/.test(textOnly(base)) && !hasMathFont(base) && !attr(base, 'mathcolor') ||
      base.name === 'mo' && !!bigOperator(textOnly(base).trim())) {
    writeMath(writer, base);
  } else {
    writer.group(() => writeMath(writer, base));
  }
}

function writeScript(writer: LatexWriter, node: XmlElement): void {
  const both = node.name === 'msubsup';
  const list = slots(node, both ? 3 : 2);
  writeScriptBase(writer, list[0]);
  scriptArg(writer, node.name === 'msup' ? '^' : '_', list[1]);
  if (both) scriptArg(writer, '^', list[2]);
}

function writeAccent(writer: LatexWriter, base: XmlElement, note: XmlElement, under: boolean, explicit: boolean): void {
  const mark = note.name === 'mo' ? textOnly(note).trim() : '';
  const command = (under ? accentsUnder : accentsOver).get(mark);
  if (explicit && !command) unsupported(note);
  if (command) {
    writer.macro(command, () => writeMath(writer, base));
  } else {
    writer.macro(under ? 'underset' : 'overset', () => writeMath(writer, note), () => writeMath(writer, base));
  }
}

function writeOverUnder(writer: LatexWriter, node: XmlElement): void {
  const both = node.name === 'munderover';
  const under = node.name !== 'mover';
  const list = slots(node, both ? 3 : 2);
  const operator = list[0].name === 'mo' ? bigOperator(textOnly(list[0]).trim()) : undefined;
  if (operator && attr(node, 'accent') !== 'true' && attr(node, 'accentunder') !== 'true') {
    writer.command(operator);
    writer.command('limits');
    scriptArg(writer, under ? '_' : '^', list[1]);
    if (both) scriptArg(writer, '^', list[2]);
  } else if (both) {
    writer.macro('overset', () => writeMath(writer, list[2]), () => {
      writeAccent(writer, list[0], list[1], true, attr(node, 'accentunder') === 'true');
    });
  } else {
    writeAccent(writer, list[0], list[1], under, attr(node, under ? 'accentunder' : 'accent') === 'true');
  }
}

function writeTable(writer: LatexWriter, node: XmlElement): void {
  const rows = children(node);
  if (!rows.length || rows.some(row => row.name !== 'mtr')) unsupported(node);
  if (attr(node, 'columnalign') && !/^cent(?:er|re)(?: cent(?:er|re))*$/.test(attr(node, 'columnalign')!)) {
    writer.warnStyle(node);
  }
  writer.write('\\begin{matrix}');
  rows.forEach((row, index) => {
    const cells = children(row);
    if (!cells.length || cells.some(cell => cell.name !== 'mtd')) unsupported(row);
    if (index) writer.write('\\\\');
    cells.forEach((cell, col) => {
      if (attr(cell, 'rowspan') && attr(cell, 'rowspan') !== '1' ||
        attr(cell, 'columnspan') && attr(cell, 'columnspan') !== '1') unsupported(cell);
      if (col) writer.write('&');
      body(cell, writer);
    });
  });
  writer.write('\\end{matrix}');
}

function writeFenced(writer: LatexWriter, node: XmlElement): void {
  const list = children(node);
  const separators = Array.from((attr(node, 'separators') ?? ',').replace(/[\t\r\n ]/g, ''));
  if (separators.some(value => !/^[,;|]$/.test(value))) unsupported(node);
  writeFence(writer, attr(node, 'open') ?? '(', attr(node, 'close') ?? ')', node, () => {
    list.forEach((child, index) => {
      if (index && separators.length) writer.atom(separators[Math.min(index - 1, separators.length - 1)], node, 'operator');
      writeMath(writer, child);
    });
  });
}

function writeEnclose(writer: LatexWriter, node: XmlElement): void {
  const notation = (attr(node, 'notation') ?? 'longdiv').trim();
  const command = new Map([['box', 'boxed'], ['top', 'overline'], ['bottom', 'underline'],
    ['updiagonalstrike', 'cancel'], ['downdiagonalstrike', 'bcancel'], ['updiagonalstrike downdiagonalstrike', 'xcancel'],
  ]).get(notation);
  if (!command) unsupported(node);
  writer.macro(command, () => body(node, writer));
}

function writeFraction(writer: LatexWriter, node: XmlElement): void {
  const values = slots(node, 2);
  const line = attr(node, 'linethickness');
  if (attr(node, 'bevelled') === 'true') writer.warnStyle(node);
  if (line && /^0(?:\.0+)?(?:pt|px|em|ex|%)?$/.test(line)) {
    writer.write('\\genfrac{}{}{0pt}{}');
    for (const value of values) writer.group(() => writeMath(writer, value));
    return;
  }
  if (line && line !== 'medium') writer.warnStyle(node);
  writer.macro('frac', ...values.map(value => () => writeMath(writer, value)));
}

function writeMath(writer: LatexWriter, node: XmlElement): void {
  if (node.namespace !== MATHML_NS) unsupported(node);
  switch (node.name) {
    case 'math':
    case 'mrow':
    case 'mstyle':
      styled(writer, node, () => body(node, writer));
      break;
    case 'semantics':
      writeMath(writer, semanticsBody(node));
      break;
    case 'mi':
    case 'mn':
    case 'mo': {
      const mode = node.name === 'mi' ? 'id' : node.name === 'mn' ? 'number' : 'operator';
      styled(writer, node, () => writer.atom(textOnly(node), node, mode), mode === 'id');
      break;
    }
    case 'mtext':
      styled(writer, node, () => writer.text(textOnly(node)));
      break;
    case 'mspace':
      if (children(node).length) unsupported(node);
      if (attr(node, 'width') !== '0') {
        writer.command(',');
        writer.warnStyle(node);
      }
      break;
    case 'mpadded':
      writer.warnStyle(node);
      body(node, writer);
      break;
    case 'mphantom':
      writer.macro('phantom', () => body(node, writer));
      break;
    case 'mfrac':
      writeFraction(writer, node);
      break;
    case 'msqrt':
      if (!children(node).length) unsupported(node);
      writer.macro('sqrt', () => body(node, writer));
      break;
    case 'mroot': {
      const [base, index] = slots(node, 2);
      writer.command('sqrt');
      writer.write('[');
      writer.group(() => writeMath(writer, index));
      writer.write(']');
      writer.group(() => writeMath(writer, base));
      break;
    }
    case 'msup':
    case 'msub':
    case 'msubsup':
      writeScript(writer, node);
      break;
    case 'mover':
    case 'munder':
    case 'munderover':
      writeOverUnder(writer, node);
      break;
    case 'mtable':
      writeTable(writer, node);
      break;
    case 'mfenced':
      writeFenced(writer, node);
      break;
    case 'menclose':
      writeEnclose(writer, node);
      break;
    default:
      unsupported(node);
  }
}

export function convertMath(root: XmlElement): LatexWriter {
  if (root.namespace !== MATHML_NS || root.name !== 'math') unsupported(root);
  const writer = new LatexWriter();
  writeMath(writer, root);
  return writer;
}
