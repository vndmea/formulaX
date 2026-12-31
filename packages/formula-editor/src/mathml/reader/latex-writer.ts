import { BIG_OPERATORS, FUNCTION_ATOMS, SYMBOLS } from '../../kernel/symbols';
import { mathmlDiagnostic, type MathMarkupDiagnostic } from '../contracts';
import { type XmlElement } from './markup';
import { MarkupError } from './tokens';

const BUDGET = 32 * 1024;

const symbols = new Map<string, string>();
const operators = new Map(BIG_OPERATORS.map(({ glyph, command }) => [glyph, command]));
const functions = new Map(FUNCTION_ATOMS.filter(({ name }) => /^[A-Za-z]+$/.test(name)).map(({ name, text }) => [text, name]));
for (const { glyph, command } of SYMBOLS) if (!symbols.has(glyph)) symbols.set(glyph, command);

const delimiters = new Map([
  ['.', '.'], ['', '.'], ['|', '|'], ['‖', '\\Vert'], ['∥', '\\Vert'],
  ['(', '('], [')', ')'], ['[', '['], [']', ']'], ['{', '\\{'], ['}', '\\}'],
  ['⟨', '\\langle'], ['⟩', '\\rangle'], ['⌈', '\\lceil'], ['⌉', '\\rceil'],
  ['⌊', '\\lfloor'], ['⌋', '\\rfloor'], ['/', '/'], ['\\', '\\backslash'],
  ['↑', '\\uparrow'], ['↓', '\\downarrow'], ['↕', '\\updownarrow'],
]);

const textEscapes = new Map([
  ['\\', '\\textbackslash{}'], ['{', '\\textbraceleft'], ['}', '\\textbraceright'],
  ['~', '\\textasciitilde'], ['^', '\\textasciicircum'],
  ['#', '\\#'], ['$', '\\$'], ['%', '\\%'], ['&', '\\&'], ['_', '\\_'],
]);

const literal = new Map([
  ['−', '-'], [',', ','], [';', '\\char59 '], ['(', '('], [')', ')'], ['[', '['], [']', ']'],
  ['{', '\\{'], ['}', '\\}'], ['#', '\\#'], ['$', '\\$'], ['%', '\\%'], ['&', '\\&'], ['_', '\\_'],
  ['^', '\\text{\\textasciicircum}'], ['~', '\\text{\\textasciitilde}'], ['\\', '\\text{\\textbackslash{}}'],
  ['\u2061', ''], ['\u2062', ''], ['\u2063', ','], ['\u2064', '+'],
]);

const styledGlyphRanges = [
  { first: 0x1d400, last: 0x1d433, command: 'mathbf' },
  { first: 0x1d434, last: 0x1d467, command: 'mathit' },
  { first: 0x1d468, last: 0x1d49b, command: 'boldsymbol' },
  { first: 0x1d49c, last: 0x1d4cf, command: 'mathcal' },
  { first: 0x1d4d0, last: 0x1d503, command: 'mathcal' },
  { first: 0x1d504, last: 0x1d537, command: 'mathfrak' },
  { first: 0x1d538, last: 0x1d56b, command: 'mathbb' },
  { first: 0x1d56c, last: 0x1d59f, command: 'mathfrak' },
  { first: 0x1d5a0, last: 0x1d63b, command: 'mathsf' },
  { first: 0x1d670, last: 0x1d6a3, command: 'mathtt' },
  { first: 0x1d6a8, last: 0x1d6e1, command: 'mathbf' },
  { first: 0x1d6e2, last: 0x1d71b, command: 'mathit' },
  { first: 0x1d71c, last: 0x1d755, command: 'boldsymbol' },
  { first: 0x1d7ce, last: 0x1d7d7, command: 'mathbf' },
  { first: 0x1d7d8, last: 0x1d7e1, command: 'mathbb' },
  { first: 0x1d7e2, last: 0x1d7f5, command: 'mathsf' },
  { first: 0x1d7f6, last: 0x1d7ff, command: 'mathtt' },
] as const;

const styledExceptions = new Map<string, string>([
  ...Array.from('ℂℍℕℙℚℝℤ', glyph => [glyph, 'mathbb'] as const),
  ...Array.from('ℬℰℱℋℐℒℳℛℯℊℴ', glyph => [glyph, 'mathcal'] as const),
  ...Array.from('ℭℌℑℜℨ', glyph => [glyph, 'mathfrak'] as const),
  ['ℎ', 'mathit'],
]);

export function unsupported(node: XmlElement): never {
  throw new MarkupError('UNSUPPORTED_STRUCTURE', node.position);
}

export function delimiter(value: string, node: XmlElement): string {
  return delimiters.get(value) ?? unsupported(node);
}

export function bigOperator(value: string): string | undefined {
  return operators.get(value);
}

export class LatexWriter {
  private readonly chunks: string[] = [];
  private bytes = 0;
  private controlWord = false;
  readonly diagnostics: MathMarkupDiagnostic[] = [];

  warnStyle(node: XmlElement): void {
    if (!this.diagnostics.length) this.diagnostics.push(mathmlDiagnostic('LOSSY_STYLE', node.position));
  }

  write(value: string): void {
    if (!value) return;
    const separator = this.controlWord && /^[A-Za-z]/.test(value);
    this.bytes += separator ? 1 : 0;
    for (const character of value) {
      const code = character.codePointAt(0)!;
      this.bytes += code < 0x80 ? 1 : code < 0x800 ? 2 : code < 0x10000 ? 3 : 4;
      if (this.bytes > BUDGET) throw new MarkupError('LIMIT_EXCEEDED');
    }
    if (separator) this.chunks.push(' ');
    this.chunks.push(value);
    this.controlWord = /\\[A-Za-z]+$/.test(value);
  }

  command(name: string): void {
    this.write('\\' + name);
  }

  group(write: () => void): void {
    this.write('{');
    write();
    this.write('}');
  }

  macro(name: string, ...args: (() => void)[]): void {
    this.command(name);
    for (const argument of args) this.group(argument);
  }

  text(value: string): void {
    this.macro('text', () => {
      for (const char of value) {
        this.write(textEscapes.get(char) ?? (/^[\t\n\r ]$/.test(char) ? '\\space ' : char));
      }
    });
  }

  atom(value: string, node: XmlElement, mode: 'id' | 'number' | 'operator' | 'run'): void {
    const token = value.trim();
    if (!token) unsupported(node);
    if (mode === 'number' && !/^(?:\d+(?:[.,]\d*)?|[.,]\d+)$/.test(token.normalize('NFKC'))) unsupported(node);
    const fn = mode === 'id' || mode === 'operator' ? functions.get(token) : undefined;
    if (fn) {
      this.command(fn);
      return;
    }
    const op = mode === 'operator' ? bigOperator(token) : undefined;
    if (op) {
      this.command(op);
      return;
    }
    if (mode === 'operator' && token.length !== 1) {
      const symbol = symbols.get(token);
      if (symbol) {
        this.command(symbol);
        return;
      }
    }
    for (const char of token) {
      const fixed = literal.get(char);
      const glyph = symbols.get(char) ?? operators.get(char);
      const code = char.codePointAt(0)!;
      const style = styledExceptions.get(char) ?? styledGlyphRanges.find(
        range => code >= range.first && code <= range.last,
      )?.command;
      if (fixed !== undefined) this.write(fixed);
      else if (glyph && !/^[A-Za-z0-9=+\-<>|/.!:']$/.test(char)) this.command(glyph);
      else if (/^[A-Za-z0-9=+\-<>|/.!:']$/.test(char)) this.write(char);
      else if (/^[\t\r\n ]$/.test(char)) this.command(',');
      else if (style && char.normalize('NFKC') !== char) {
        const normalized = char.normalize('NFKC');
        if (symbols.has(normalized) || /^[A-Za-z0-9]$/.test(normalized)) {
          this.macro(style, () => this.atom(normalized, node, 'run'));
        } else if (mode === 'id' || mode === 'run') {
          this.warnStyle(node);
          this.text(char);
        } else {
          unsupported(node);
        }
      } else if (mode === 'run' || mode === 'id') {
        this.text(char);
      } else {
        unsupported(node);
      }
    }
  }

  finish(): string {
    return this.chunks.join('');
  }
}
