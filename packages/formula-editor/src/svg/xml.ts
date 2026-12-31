import { escapeXml, utf8Length } from '../xml/encoding';

type SvgTag = 'svg' | 'title' | 'g' | 'text' | 'tspan' | 'path' | 'line' | 'rect' | 'circle' | 'style';

type SvgAttribute =
  | 'xmlns' | 'viewBox' | 'role' | 'aria-label' | 'width' | 'height' | 'transform'
  | 'x' | 'y' | 'x1' | 'y1' | 'x2' | 'y2' | 'cx' | 'cy' | 'r' | 'rx' | 'd' | 'dy'
  | 'stroke' | 'stroke-width' | 'stroke-linecap' | 'stroke-linejoin' | 'stroke-dasharray'
  | 'fill' | 'text-anchor' | 'dominant-baseline' | 'font-size' | 'font-family'
  | 'font-style' | 'font-weight' | 'xml:space' | 'textLength' | 'lengthAdjust' | 'style';

export type SvgAttributes = Partial<Record<SvgAttribute, string | number | undefined>>;

export const DEFAULT_SVG_OUTPUT_BYTES = 1024 * 1024;

export class SvgOutputLimitError extends RangeError {
  readonly code = 'LIMIT_EXCEEDED';

  constructor() {
    super('SVG output exceeds its byte limit.');
    this.name = 'SvgOutputLimitError';
  }
}

export function finite(value: number): number {
  if (!Number.isFinite(value)) throw new RangeError('SVG geometry must be finite.');
  return value === 0 ? 0 : value;
}

export class SvgWriter {
  private readonly chunks: string[] = [];
  private usedBytes = 0;

  constructor(readonly maxBytes: number) {}

  checkBytes(bytes: number): void {
    if (bytes > this.maxBytes - this.usedBytes) throw new SvgOutputLimitError();
  }

  private append(markup: string): void {
    this.checkBytes(markup.length);
    const bytes = utf8Length(markup);
    this.checkBytes(bytes);
    this.chunks.push(markup);
    this.usedBytes += bytes;
  }

  private start(tag: SvgTag, attributes: SvgAttributes, end: '>' | '/>'): void {
    this.append('<' + tag);
    for (const [name, value] of Object.entries(attributes)) {
      if (value === undefined) continue;
      const source = typeof value === 'number' ? String(finite(value)) : value;
      this.checkBytes(source.length);
      this.append(' ' + name + '="' + escapeXml(source, true) + '"');
    }
    this.append(end);
  }

  open(tag: SvgTag, attributes: SvgAttributes = {}): void {
    this.start(tag, attributes, '>');
  }

  empty(tag: SvgTag, attributes: SvgAttributes): void {
    this.start(tag, attributes, '/>');
  }

  close(tag: SvgTag): void {
    this.append('</' + tag + '>');
  }

  text(value: string): void {
    this.checkBytes(value.length);
    this.append(escapeXml(value));
  }

  appendWriter(writer: SvgWriter): void {
    this.checkBytes(writer.usedBytes);
    for (const chunk of writer.chunks) this.chunks.push(chunk);
    this.usedBytes += writer.usedBytes;
  }

  finish(): string {
    return this.chunks.join('');
  }
}
