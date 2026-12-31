import type { SvgWriter } from './xml';

export interface SvgFontFace {
  readonly family: string;
  readonly style: 'normal' | 'italic';
  readonly weight: number;
  readonly base64: string;
}

export function writeSvgFonts(writer: SvgWriter, fonts: ReadonlyMap<string, SvgFontFace>): void {
  if (fonts.size === 0) return;
  writer.open('style');
  for (const font of fonts.values()) {
    writer.checkBytes(font.base64.length);
    const family = font.family.replace(/^"(.*)"$/u, '$1');
    if (!/^[A-Za-z0-9_-][A-Za-z0-9_ -]{0,119}$/u.test(family)
      || (font.style !== 'normal' && font.style !== 'italic')
      || !Number.isSafeInteger(font.weight) || font.weight < 1 || font.weight > 1000
      || !/^[A-Za-z0-9+/]+={0,2}$/u.test(font.base64) || font.base64.length % 4 !== 0) {
      throw new TypeError('Invalid embedded SVG font.');
    }
    writer.text('@font-face{font-family:"' + family + '";font-style:' + font.style
      + ';font-weight:' + font.weight + ';src:url(data:font/woff2;base64,');
    writer.text(font.base64);
    writer.text(') format("woff2")}');
  }
  writer.close('style');
}
