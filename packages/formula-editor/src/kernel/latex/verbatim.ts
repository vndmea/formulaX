import type { FormulaDiagnostic } from '../types';

type VerbatimScan =
  | { delimiter: string; starred: boolean; value: string; end: number }
  | { diagnostic: FormulaDiagnostic };

const LINE_END = /[\r\n\u2028\u2029]/;
function isControl(glyph: string): boolean {
  const code = glyph.charCodeAt(0);
  return code < 32 || code === 127;
}

function error(type: FormulaDiagnostic['type'], position: number, message: string): VerbatimScan {
  return { diagnostic: { type, position, message } };
}

/** Read exactly one verbatim token, beginning immediately after the control word. */
export function scanVerbatim(source: string, offset: number): VerbatimScan {
  const starred = source[offset] === '*';
  const delimiterOffset = offset + Number(starred);
  const delimiter = source[delimiterOffset];
  if (delimiter === undefined) {
    return error('unclosed-group', delimiterOffset, 'expected a verbatim delimiter');
  }
  if (isControl(delimiter) || LINE_END.test(delimiter) || /[\uD800-\uDFFF]/.test(delimiter)) {
    return error('invalid-character', delimiterOffset, 'invalid verbatim delimiter');
  }
  const start = delimiterOffset + 1;
  for (let at = start; at < source.length; at += 1) {
    const glyph = source[at];
    if (glyph === delimiter) return { delimiter, starred, value: source.slice(start, at), end: at + 1 };
    if (LINE_END.test(glyph)) return error('unclosed-group', at, 'unterminated verbatim text');
    if (isControl(glyph) && glyph !== '\t') return error('invalid-character', at, 'invalid verbatim character');
    if (/[\uD800-\uDBFF]/.test(glyph) && /[\uDC00-\uDFFF]/.test(source[at + 1] ?? '')) {
      at += 1;
    } else if (/[\uD800-\uDFFF]/.test(glyph)) {
      return error('invalid-character', at, 'invalid verbatim Unicode character');
    }
  }
  return error('unclosed-group', source.length, 'unterminated verbatim text');
}

