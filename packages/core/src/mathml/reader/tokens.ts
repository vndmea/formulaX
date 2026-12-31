import { type MathMarkupCode } from '../contracts';

const MAX_INPUT_BYTES = 256 * 1024;
const MAX_ATTRIBUTES = 32;
const MAX_NODES = 8192;
export const MAX_DEPTH = 64;
export const XML_NS = 'http://www.w3.org/XML/1998/namespace';

type RawAttribute = { name: string; value: string; position: number; valuePosition: number };

export type Token =
  | { kind: 'text' | 'comment'; value: string; position: number }
  | { kind: 'declaration' | 'doctype'; position: number }
  | { kind: 'close'; name: string; position: number }
  | { kind: 'open'; name: string; attributes: RawAttribute[]; empty: boolean; position: number };

export class MarkupError extends Error {
  constructor(readonly code: MathMarkupCode, readonly position?: number) {
    super(code);
  }
}

export function isXmlChar(code: number): boolean {
  return code === 0x9 || code === 0xa || code === 0xd || (code >= 0x20 && code <= 0xd7ff) ||
    (code >= 0xe000 && code < 0xfffd) || (code >= 0x10000 && code <= 0x10ffff);
}

export function checkInput(source: string, maxBytes = MAX_INPUT_BYTES): void {
  let bytes = 0;
  for (let index = 0; index < source.length;) {
    const code = source.codePointAt(index)!;
    if (!isXmlChar(code)) throw new MarkupError('INVALID_XML', index);
    bytes += code < 0x80 ? 1 : code < 0x800 ? 2 : code < 0x10000 ? 3 : 4;
    if (bytes > maxBytes) throw new MarkupError('LIMIT_EXCEEDED', index);
    index += code > 0xffff ? 2 : 1;
  }
}

const xmlEntities = new Map([
  ['amp', '&'], ['lt', '<'], ['gt', '>'], ['quot', '"'], ['apos', "'"],
]);

function entityDigit(char: number, base: number): number {
  if (char >= 48 && char <= 57) return char - 48;
  if (base === 16 && char >= 65 && char <= 70) return char - 55;
  if (base === 16 && char >= 97 && char <= 102) return char - 87;
  return -1;
}

export function decodeXml(raw: string, position: number, attribute = false): string {
  if (attribute && raw.includes('<') || !attribute && raw.includes(']]>')) {
    throw new MarkupError('INVALID_XML', position);
  }
  let cursor = 0;
  const chunks: string[] = [];
  while (cursor < raw.length) {
    const start = raw.indexOf('&', cursor);
    if (start < 0) break;
    chunks.push(raw.slice(cursor, start));
    let end = start + 1;
    if (raw.charCodeAt(end) === 35) {
      end++;
      const base = raw.charCodeAt(end) === 120 ? 16 : 10;
      if (base === 16) end++;
      const firstDigit = end;
      let code = 0;
      for (let digit = entityDigit(raw.charCodeAt(end), base); digit >= 0; digit = entityDigit(raw.charCodeAt(end), base)) {
        code = code * base + digit;
        if (code > 0x10ffff) throw new MarkupError('INVALID_XML', position + start);
        end++;
      }
      if (end === firstDigit || raw.charCodeAt(end) !== 59 || !isXmlChar(code)) {
        throw new MarkupError('INVALID_XML', position + start);
      }
      chunks.push(String.fromCodePoint(code));
    } else {
      // XML permits exactly these five short named references in the selected subset.
      while (end < start + 6 && end < raw.length && raw.charCodeAt(end) !== 59) end++;
      const decoded = xmlEntities.get(raw.slice(start + 1, end));
      if (raw.charCodeAt(end) !== 59 || decoded === undefined) {
        throw new MarkupError('INVALID_XML', position + start);
      }
      chunks.push(decoded);
    }
    cursor = end + 1;
  }
  if (!chunks.length) return raw;
  chunks.push(raw.slice(cursor));
  return chunks.join('');
}

const xmlName = /[:A-Z_a-z\u00c0-\u00d6\u00d8-\u00f6\u00f8-\u02ff\u0370-\u037d\u037f-\u1fff\u200c-\u200d\u2070-\u218f\u2c00-\u2fef\u3001-\ud7ff\uf900-\ufdcf\ufdf0-\ufffd\u{10000}-\u{effff}][:\-\.0-9A-Z_a-z\u00b7\u00c0-\u00d6\u00d8-\u00f6\u00f8-\u037d\u037f-\u1fff\u200c-\u200d\u203f-\u2040\u2070-\u218f\u2c00-\u2fef\u3001-\ud7ff\uf900-\ufdcf\ufdf0-\ufffd\u{10000}-\u{effff}]*/uy;
const xmlDeclaration = /^<\?xml[\t\r\n ]+version[\t\r\n ]*=[\t\r\n ]*(?:"1\.0"|'1\.0')(?:[\t\r\n ]+encoding[\t\r\n ]*=[\t\r\n ]*(?:"[Uu][Tt][Ff]-8"|'[Uu][Tt][Ff]-8'))?(?:[\t\r\n ]+standalone[\t\r\n ]*=[\t\r\n ]*(?:"(?:yes|no)"|'(?:yes|no)'))?[\t\r\n ]*\?>$/;
const htmlDoctype = /^<!doctype[\t\r\n ]+html[\t\r\n ]*>$/i;

export class MarkupTokens {
  private offset: number;
  private nodes = 0;
  hasMathName = false;
  private htmlLower?: string;

  constructor(private readonly source: string) {
    this.offset = source.charCodeAt(0) === 0xfeff ? 1 : 0;
  }

  private count(position: number): void {
    if (++this.nodes > MAX_NODES) throw new MarkupError('LIMIT_EXCEEDED', position);
  }

  private spaces(): boolean {
    const from = this.offset;
    while (this.offset < this.source.length && '\t\r\n '.includes(this.source[this.offset])) this.offset++;
    return this.offset > from;
  }

  private name(position: number): string {
    xmlName.lastIndex = this.offset;
    const name = xmlName.exec(this.source)?.[0];
    if (!name) throw new MarkupError('INVALID_XML', position);
    this.offset += name.length;
    return name;
  }

  private readUntil(marker: string, position: number): string {
    const end = this.source.indexOf(marker, this.offset);
    if (end < 0) throw new MarkupError('INVALID_XML', position);
    const value = this.source.slice(this.offset, end);
    this.offset = end + marker.length;
    return value;
  }

  // HTML raw-text / inactive element bodies never participate in formula selection.
  skipHtmlRawText(name: string): void {
    this.htmlLower ??= this.source.replace(/[A-Z]/g, char => char.toLowerCase());
    if (name === 'plaintext') {
      this.offset = this.source.length;
      return;
    }
    const lower = this.htmlLower;
    const close = '</' + name;
    let cursor = this.offset;
    for (;;) {
      const index = lower.indexOf(close, cursor);
      if (index < 0) {
        this.offset = this.source.length;
        return;
      }
      const end = index + close.length;
      const char = lower[end];
      if (char === '>' || char === ' ' || char === '\t' || char === '\n' || char === '\r') {
        if (index > this.offset) this.count(this.offset);
        this.offset = index;
        return;
      }
      cursor = end;
    }
  }

  read(strict: boolean): Token | undefined {
    const position = this.offset;
    const source = this.source;
    if (position === source.length) return;
    if (source[position] !== '<') {
      const next = source.indexOf('<', position);
      this.offset = next < 0 ? source.length : next;
      this.count(position);
      return { kind: 'text', value: source.slice(position, this.offset), position };
    }
    if (source.startsWith('<!--', position)) {
      this.offset += 4;
      const value = this.readUntil('-->', position);
      if (strict && (value.includes('--') || value.endsWith('-'))) throw new MarkupError('INVALID_XML', position);
      this.count(position);
      return { kind: 'comment', value, position };
    }
    if (source.startsWith('<?', position)) {
      this.offset += 2;
      this.readUntil('?>', position);
      if (position <= 1 && (position === 0 || source.charCodeAt(0) === 0xfeff) &&
        xmlDeclaration.test(source.slice(position, this.offset))) {
        this.count(position);
        return { kind: 'declaration', position };
      }
      throw new MarkupError('UNSAFE_MARKUP', position);
    }
    if (source.startsWith('<!', position)) {
      // Never parse or resolve declarations. Only the exact inert HTML doctype is recognized.
      this.offset += 2;
      if (!strict && source.slice(position, position + 9).toLowerCase() === '<!doctype') {
        this.readUntil('>', position);
        if (htmlDoctype.test(source.slice(position, this.offset))) {
          this.count(position);
          return { kind: 'doctype', position };
        }
      }
      throw new MarkupError('UNSAFE_MARKUP', position);
    }
    this.offset++;
    if (source[this.offset] === '/') {
      this.offset++;
      const name = this.name(position);
      this.spaces();
      if (source[this.offset++] !== '>') throw new MarkupError('INVALID_XML', position);
      return { kind: 'close', name, position };
    }
    if (!strict && !xmlNameAt(source, this.offset)) {
      // A comparison symbol in ordinary text is not an XML root.
      this.count(position);
      return { kind: 'text', value: '<', position };
    }
    const name = this.name(position);
    const local = name.split(':').at(-1)!;
    this.hasMathName ||= local.toLowerCase() === 'math' || local === 'oMath' || local === 'oMathPara';
    const attributes: RawAttribute[] = [];
    for (;;) {
      const separated = this.spaces();
      if (source[this.offset] === '>') {
        this.offset++;
        break;
      }
      if (source.startsWith('/>', this.offset)) {
        this.offset += 2;
        this.count(position);
        return { kind: 'open', name, attributes, empty: true, position };
      }
      if (!separated) throw new MarkupError('INVALID_XML', this.offset);
      if (attributes.length === MAX_ATTRIBUTES) throw new MarkupError('LIMIT_EXCEEDED', this.offset);
      const attributePosition = this.offset;
      const attribute = this.name(attributePosition);
      this.spaces();
      let value = '';
      let valuePosition = this.offset;
      if (source[this.offset] === '=') {
        this.offset++;
        this.spaces();
        const quote = source[this.offset];
        if (quote === '"' || quote === "'") {
          this.offset++;
          valuePosition = this.offset;
          value = this.readUntil(quote, attributePosition);
        } else if (strict || name.toLowerCase().split(':').at(-1) === 'math' ||
            ['oMath', 'oMathPara'].includes(name.split(':').at(-1)!)) {
          throw new MarkupError('INVALID_XML', attributePosition);
        } else {
          const start = this.offset;
          valuePosition = start;
          while (this.offset < source.length && !/[\t\r\n >]/.test(source[this.offset])) this.offset++;
          value = source.slice(start, this.offset);
          if (!value || /["'<=\x60]/.test(value)) throw new MarkupError('INVALID_XML', attributePosition);
        }
      } else if (strict || name.toLowerCase().split(':').at(-1) === 'math' ||
          ['oMath', 'oMathPara'].includes(name.split(':').at(-1)!)) {
        throw new MarkupError('INVALID_XML', attributePosition);
      }
      attributes.push({ name: attribute, value, position: attributePosition, valuePosition });
    }
    this.count(position);
    return { kind: 'open', name, attributes, empty: false, position };
  }
}

function xmlNameAt(source: string, offset: number): boolean {
  xmlName.lastIndex = offset;
  return xmlName.test(source);
}
