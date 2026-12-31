import { utf8Length } from '../../xml/encoding';

const maxInputBytes = 32 * 1024;
const maxExpandedBytes = 64 * 1024;
const maxDepth = 64;
export const maxFormulaNodes = 8192;

export class LatexLimitError extends Error {
  constructor(readonly position: number) {
    super('formula conversion limit exceeded');
  }
}

export class LatexBudget {
  assertDepth(depth: number, position: number): void {
    if (depth > maxDepth) throw new LatexLimitError(position);
  }

  private expandedBytes = 0;
  private depth = 0;

  checkSource(text: string): void {
    if (text.length > maxInputBytes || utf8Length(text) > maxInputBytes) throw new LatexLimitError(0);
  }

  append(text: string, position: number, previous?: string): void {
    const first = text.charCodeAt(0);
    const last = previous?.charCodeAt(previous.length - 1) ?? 0;
    const joinsSurrogate = last >= 0xd800 && last <= 0xdbff && first >= 0xdc00 && first <= 0xdfff;
    this.expandedBytes += utf8Length(text) - (joinsSurrogate ? 2 : 0);
    if (this.expandedBytes > maxExpandedBytes) throw new LatexLimitError(position);
  }

  withinDepth<T>(position: number, run: () => T): T {
    this.assertDepth(this.depth + 1, position);
    this.depth += 1;
    try {
      return run();
    } finally {
      this.depth -= 1;
    }
  }
}
