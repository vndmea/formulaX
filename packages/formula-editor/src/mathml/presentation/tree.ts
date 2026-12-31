import type { MathMarkupCode, MathMLTree } from '../contracts';
import type { FormulaRow, MathFontFamily } from '../../kernel/types';

export type Attributes = Readonly<Record<string, string>>;

export function element(tag: string, children: readonly (MathMLTree | string)[] = [], attrs?: Attributes): MathMLTree {
  return { tag, children, ...(attrs ? { attrs } : {}) };
}

export class PresentationError extends Error {
  constructor(readonly code: MathMarkupCode) {
    super(code);
  }
}

export interface PresentationOptions {
  display: boolean;
  font?: MathFontFamily;
  text?: boolean;
}

export interface PresentationContext extends PresentationOptions {
  row(row: FormulaRow, options?: Partial<PresentationOptions>): MathMLTree;
  loseStyle(): void;
}
