import { mapUnicodeLetter } from '../../kernel/font';
import { getHorizontalSpacing } from '../../kernel/horizontal-spacing';
import { getSpacing } from '../../kernel/spacing';
import type { FormulaSpacingNode, MathFontFamily } from '../../kernel/types';
import { element, type Attributes, type PresentationContext } from './tree';
import type { MathMLTree } from '../contracts';

const namedColors = new Map([
  ['black', '000000'], ['silver', 'C0C0C0'], ['gray', '808080'], ['grey', '808080'],
  ['white', 'FFFFFF'], ['maroon', '800000'], ['red', 'FF0000'], ['purple', '800080'],
  ['fuchsia', 'FF00FF'], ['green', '008000'], ['lime', '00FF00'], ['olive', '808000'],
  ['yellow', 'FFFF00'], ['navy', '000080'], ['blue', '0000FF'], ['teal', '008080'],
  ['aqua', '00FFFF'], ['cyan', '00FFFF'], ['magenta', 'FF00FF'], ['orange', 'FFA500'],
  ['brown', 'A52A2A'], ['pink', 'FFC0CB'], ['rebeccapurple', '663399'],
]);

export function mathColor(color: string, context: PresentationContext): string | undefined {
  const value = color.toUpperCase();
  if (/^#[0-9A-F]{6}([0-9A-F]{2})?$/.test(value)) {
    if (value.length === 9 && !value.endsWith('FF')) context.loseStyle();
    return value.slice(0, 7);
  }
  if (/^#[0-9A-F]{3}[0-9A-F]?$/.test(value)) {
    if (value.length === 5 && !value.endsWith('F')) context.loseStyle();
    return '#' + [...value.slice(1, 4)].map(digit => digit + digit).join('');
  }
  const rgb = namedColors.get(color.toLowerCase());
  if (!rgb) context.loseStyle();
  return rgb ? '#' + rgb : undefined;
}

const asciiOffsets: Readonly<Partial<Record<MathFontFamily, readonly [number, number, number?]>>> = {
  mathbf: [0x1D400, 0x1D41A, 0x1D7CE],
  mathit: [0x1D434, 0x1D44E],
  mathsf: [0x1D5A0, 0x1D5BA, 0x1D7E2],
  mathtt: [0x1D670, 0x1D68A, 0x1D7F6],
  boldsymbol: [0x1D468, 0x1D482, 0x1D7CE],
};

function asciiGlyph(char: string, family: MathFontFamily): string | undefined {
  if (char.length !== 1) return undefined;
  if (family === 'mathit' && char === 'h') return '\u210E'; // Unicode italic mathematical h.
  const offsets = asciiOffsets[family];
  const code = char.charCodeAt(0);
  if (offsets && code >= 0x41 && code <= 0x5A) return String.fromCodePoint(offsets[0] + code - 0x41);
  if (offsets && code >= 0x61 && code <= 0x7A) return String.fromCodePoint(offsets[1] + code - 0x61);
  if (offsets?.[2] && code >= 0x30 && code <= 0x39) return String.fromCodePoint(offsets[2] + code - 0x30);
  if (family === 'mathbb' && code >= 0x30 && code <= 0x39) return String.fromCodePoint(0x1D7D8 + code - 0x30);
  return undefined;
}

const greekBaseOffsets: Readonly<Partial<Record<MathFontFamily, number>>> = {
  mathbf: 0x1D6A8,
  mathit: 0x1D6E2,
  boldsymbol: 0x1D71C,
};

const greekExtras = new Map([
  ['∇', 25], ['∂', 51], ['ϵ', 52], ['ϑ', 53], ['ϰ', 54], ['ϕ', 55], ['ϱ', 56], ['ϖ', 57],
]);

function greekGlyph(char: string, family: MathFontFamily): string | undefined {
  const base = greekBaseOffsets[family];
  if (base === undefined) return undefined;
  const code = char.charCodeAt(0);
  if (code >= 0x391 && code <= 0x3A9 && code !== 0x3A2) return String.fromCodePoint(base + code - 0x391);
  if (code >= 0x3B1 && code <= 0x3C9) return String.fromCodePoint(base + 26 + code - 0x3B1);
  const extra = greekExtras.get(char);
  return extra === undefined ? undefined : String.fromCodePoint(base + extra);
}

export function mathFont(value: string, context: PresentationContext): { glyph: string; attrs?: Attributes } {
  const family = context.font;
  if (!family || family === 'mathnormal') return { glyph: value };
  if (family === 'mathrm') return { glyph: value, attrs: { mathvariant: 'normal' } };
  const glyph = [...value].map(char => {
    const variant = mapUnicodeLetter(family, char) ?? asciiGlyph(char, family) ?? greekGlyph(char, family);
    if (!variant && /^[\p{L}\p{N}]$/u.test(char)) context.loseStyle();
    return variant ?? char;
  }).join('');
  if (family === 'mathscr') context.loseStyle();
  return { glyph };
}

export function spacing(node: FormulaSpacingNode, context: PresentationContext): MathMLTree {
  const em = node.length?.coefficient ?? getSpacing(node.command)?.em ?? getHorizontalSpacing(node.command)?.em;
  // MathML Core cannot express negative mspace width portably across native office importers.
  if (em === undefined || !Number.isFinite(em) || em < 0) {
    context.loseStyle();
    return element('mrow');
  }
  return element('mspace', [], { width: String(Number(em.toFixed(6))) + 'em' });
}
