import { hasGeometricDecoration } from '../kernel/accents';
import { getDeclaration } from '../kernel/declarations';
import { getChildRows } from '../kernel/nodes';
import type { FormulaRow } from '../kernel/types';

export type MathStyle = 'display' | 'text' | 'script' | 'scriptscript';

export interface DeclarationStyle {
  readonly style: MathStyle;
  readonly size: number;
}

const MIN_FONT_SIZE = 1 / 1024;
const MAX_FONT_SIZE = 2 ** 20;
const NORMAL_SIZE = 5;
const SIZE_FACTORS = [
  [0.5, 0.5, 0.5],
  [0.6, 0.5, 0.5],
  [0.7, 0.5, 0.5],
  [0.8, 0.6, 0.5],
  [0.9, 0.6, 0.5],
  [1, 0.7, 0.5],
  [1.2, 0.8, 0.6],
  [1.44, 1, 0.7],
  [1.728, 1.2, 1],
  [2.074, 1.44, 1.2],
  [2.488, 2.074, 1.728],
] as const;

const STYLE_COLUMN: Readonly<Record<MathStyle, 0 | 1 | 2>> = {
  display: 0,
  text: 0,
  script: 1,
  scriptscript: 2,
};

function sizeFactor({ style, size }: DeclarationStyle): number {
  return SIZE_FACTORS[size][STYLE_COLUMN[style]];
}

export function clampFontSize(fontSize: number): number {
  return Math.min(MAX_FONT_SIZE, Math.max(MIN_FONT_SIZE, fontSize));
}

export function rootSizeForDeclarations(row: FormulaRow, requested: number, fallback: number): number {
  if (requested >= MIN_FONT_SIZE && requested <= MAX_FONT_SIZE) return requested;
  const pending = [row];
  while (pending.length > 0) {
    const current = pending.pop()!;
    for (const node of current.children) {
      if (node.type === 'declaration' || hasGeometricDecoration(node)) {
        return Number.isFinite(requested) && requested > 0 ? clampFontSize(requested) : fallback;
      }
      for (const { row: child } of getChildRows(node)) pending.push(child);
    }
  }
  return requested;
}

export function fontSizeForStyle(style: DeclarationStyle | undefined, rootSize: number, fallback: number): number {
  return style === undefined ? fallback : clampFontSize(rootSize * sizeFactor(style));
}

export function applyDeclaration(
  command: string,
  active: DeclarationStyle | undefined,
  fallback: MathStyle,
): DeclarationStyle {
  const current = active ?? { style: fallback, size: NORMAL_SIZE };
  const declaration = getDeclaration(command);
  if (declaration?.kind === 'style') return { ...current, style: declaration.style };
  if (declaration?.kind !== 'size') return current;
  if (declaration.size === current.size && sizeFactor(current) === SIZE_FACTORS[current.size][0]) {
    return current;
  }
  return { size: declaration.size, style: scriptMathStyle(current.style) ? 'text' : current.style };
}

export function scriptMathStyle(style: MathStyle): boolean {
  return style === 'script' || style === 'scriptscript';
}

export function forScript(style: DeclarationStyle | undefined): DeclarationStyle | undefined {
  return style && { ...style, style: scriptMathStyle(style.style) ? 'scriptscript' : 'script' };
}

export function forFraction(style: DeclarationStyle | undefined): DeclarationStyle | undefined {
  return style && {
    ...style,
    style: style.style === 'display' ? 'text' : style.style === 'text' ? 'script' : 'scriptscript',
  };
}

export function withStyle(style: DeclarationStyle | undefined, mathStyle: MathStyle): DeclarationStyle | undefined {
  return style && { ...style, style: mathStyle };
}
