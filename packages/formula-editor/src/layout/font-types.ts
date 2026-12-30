import type { MathFontFamily } from '../kernel/types';
import type { TextFontFamily } from '../kernel/text';

export type FontRole =
  | 'math-symbol' | 'function' | 'operator' | 'delimiter'
  | 'accent' | 'text-accent' | 'label' | 'text' | 'verbatim';

export interface FontRequest {
  readonly role: FontRole;
  readonly text: string;
  readonly legacyText: string;
  readonly command?: string;
  readonly mathFamily?: MathFontFamily;
  readonly textFamily?: TextFontFamily;
  readonly fontStyle: 'normal' | 'italic';
  readonly fontWeight: number;
  readonly displayMode: boolean;
  readonly sizeLevel?: 1 | 2 | 3 | 4;
}

export interface FontInkEm {
  readonly left: number;
  readonly right: number;
  readonly top: number;
  readonly bottom: number;
}

export interface FontRunMetricsEm {
  readonly advance: number;
  readonly ascent: number;
  readonly descent: number;
  readonly ink: FontInkEm | null;
}

export interface FontRun {
  readonly faceId?: string;
  readonly text: string;
  readonly fontFamily: string;
  readonly fontStyle: 'normal' | 'italic';
  readonly fontWeight: number;
  readonly metrics: FontRunMetricsEm;
}

export interface FontProvider {
  resolve(request: Readonly<FontRequest>): FontRun | undefined;
}

export interface FontAsset {
  readonly url: string;
  readonly family: string;
  readonly style: 'normal' | 'italic';
  readonly weight: number;
}

export interface FormulaFontPack {
  readonly provider: FontProvider;
  readonly faces: Readonly<Record<string, FontAsset>>;
}

/** Alphabetic baseline measured from the glyph's logical top, in CSS pixels. */
export interface FontPaint {
  readonly baseline: number;
  readonly run?: FontRun;
  readonly requiredFaceId?: string;
}
