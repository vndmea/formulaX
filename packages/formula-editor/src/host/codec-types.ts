import type { FormulaDisplay } from '../numbering/types';

export interface FormulaData {
  readonly id?: string;
  readonly latex: string;
  readonly display: FormulaDisplay;
  readonly numbered?: boolean;
}

export type HostMeta = Readonly<Record<string, string>>;
