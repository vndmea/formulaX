/** Shared XML 1.0 text and byte counting. Tag and attribute policies belong to each format. */
export function cleanXmlText(value: string): string {
  return value.replace(/[^\t\n\r\u0020-\uD7FF\uE000-\uFFFD\u{10000}-\u{10FFFF}]/gu, '\uFFFD');
}

export function hasInvalidXmlCharacters(value: string): boolean {
  return /[^\t\n\r\u0020-\uD7FF\uE000-\uFFFC\u{10000}-\u{10FFFF}]/u.test(value);
}

const xmlCharacters: Readonly<Record<string, string>> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&apos;',
  '\t': '&#9;',
  '\n': '&#10;',
  '\r': '&#13;',
};

export function escapeXml(value: string, attribute = false): string {
  const valid = cleanXmlText(value);
  return valid.replace(attribute ? /[&<>"'\t\n\r]/gu : /[&<>\r]/gu, character => xmlCharacters[character]);
}

export function utf8Length(text: string): number {
  let size = 0;
  for (const character of text) {
    const code = character.codePointAt(0)!;
    size += code < 0x80 ? 1 : code < 0x800 ? 2 : code < 0x10000 ? 3 : 4;
  }
  return size;
}
