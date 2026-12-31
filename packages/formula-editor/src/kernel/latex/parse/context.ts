import type {
  FormulaDelimiter,
  FormulaFractionNode,
  FormulaFractionVariant,
  FormulaNode,
  FormulaRow,
} from '../../types';
import type { FractionLength } from '../../fraction';
import type { FormulaOverUnderEntry } from '../../accents';

export interface NumberingContext {
  scope: 'root' | 'environment';
  tagPosition?: number;
  hasBreak?: boolean;
}

export type TextReadMode = 'latex' | 'literal' | 'paste';

export type TextReadResult = { row: FormulaRow; end: number };

export type TextBoxScope = 'ambient' | 'explicit';

export type InlineMathReader = (offset: number, closer?: '\\)' | '$') => TextReadResult;

export interface ParseState {
  readonly src: string;
  readonly posMap: readonly number[];
  readonly stretchMap: ReadonlyMap<number, number>;
  readonly infixRows: WeakSet<FormulaRow>;
  cursor: number;
  inArrowLabel: boolean;
  inlineMathDepth: number;
  cdRowDepth: number;
  cdLabelDelimiter: string | undefined;
  // An open stretchy delimiter remains in scope across nested arguments and environment cells.
  leftRightDepth: number;
}

export type NumberingControlCommand = 'newline' | 'tag' | 'nonumber' | 'notag';

export type FractionCommand =
  | 'binom'
  | 'dbinom'
  | 'tbinom'
  | 'cfrac'
  | 'genfrac'
  | 'over'
  | 'atop'
  | 'choose'
  | 'brace'
  | 'brack'
  | 'above'
  | 'frac'
  | 'dfrac'
  | 'tfrac'
  | 'sqrt';

export type DelimiterCommand = 'left' | 'right' | 'middle';

export type DecorationCommand = 'rule' | 'verb' | 'textcolor' | 'color' | 'colorbox' | 'fcolorbox';

export interface RowOptions {
  consume?: boolean;
  eofReturns?: boolean;
  stopAtInfix?: boolean;
  numbering?: NumberingContext;
}

// Only closure boundaries appear here. Each reader factory receives the operations it uses.
export interface ParseReaders {
  parseRow(stops?: readonly string[], options?: RowOptions, topLevel?: boolean): FormulaRow;
  readInlineMath(offset: number, closer?: '\\)' | '$'): TextReadResult;
  makeFraction(variant: FormulaFractionVariant, numerator: FormulaRow, denominator: FormulaRow): FormulaFractionNode;
  skipWhitespace(): void;
  matchStop(token: string): boolean;
  matches(end: string): boolean;
  readAboveLength(stops: readonly string[]): FractionLength;
  parsePrimeSuperscript(stops: readonly string[]): FormulaRow;
  parseAtom(stops: readonly string[], topLevel?: boolean, afterInfix?: boolean, numbering?: NumberingContext): FormulaNode;
  parseBracedRow(fractionArgument?: boolean): FormulaRow;
  parseRootBreak(numbering?: NumberingContext, command?: 'newline'): FormulaNode;
  readCommandName(): string;
  parseRequiredArgument(stops: readonly string[]): FormulaRow;
  parseOptionalIndex(arrowLabel?: boolean): FormulaRow;
  parseArgument(stops: readonly string[]): FormulaRow;
  readDelimiterToken(context: string, requireSizeable?: boolean): FormulaDelimiter;
  readGroupName(): string;
  parseSubstack(): FormulaNode;
  parseTextContent(allowTextCommands?: boolean): FormulaRow;
  parseOverUnder(entry: FormulaOverUnderEntry, stops: readonly string[]): FormulaNode;
  parseBegin(start: number, topLevel: boolean): FormulaNode;
  parseNumberingControl(command: NumberingControlCommand, start: number, topLevel: boolean, numbering?: NumberingContext): FormulaNode;
  parseFractionAtom(command: FractionCommand, start: number, stops: readonly string[]): FormulaNode;
  parseDelimiterAtom(command: DelimiterCommand, start: number): FormulaNode;
  parseDecorationCommand(command: DecorationCommand, stops: readonly string[], implicitStops: readonly string[]): FormulaNode;
  tokenSeam(offset: number): boolean;
  parseEnvironment(beginStart: number, env: string): FormulaNode;
  readArraystretch(beginStart: number): number | undefined;
}
