export interface ToolbarFit {
  readonly count: number;
  readonly presets: boolean;
  readonly history: boolean;
  readonly symbols: 'grid' | 'button' | 'more';
  readonly more: boolean;
}

export function fitToolbar(
  width: number,
  gap: number,
  presetsWidth: number,
  historyWidth: number,
  symbolsWidth: number,
  symbolButtonWidth: number,
  moreWidth: number,
  groups: readonly number[],
): ToolbarFit {
  function total(widths: readonly number[]): number {
    const visible = widths.filter((value) => value > 0);
    return visible.reduce((sum, value) => sum + value, 0) + Math.max(0, visible.length - 1) * gap;
  }

  if (total([presetsWidth, historyWidth, symbolsWidth, ...groups]) <= width) {
    return { count: groups.length, presets: true, history: true, symbols: 'grid', more: false };
  }

  let presets = true;
  let history = true;
  let symbols: ToolbarFit['symbols'] = 'grid';
  let symbolWidth = symbolsWidth;
  if (total([presetsWidth, historyWidth, symbolWidth, moreWidth]) > width && symbolWidth > 0) {
    symbols = 'button';
    symbolWidth = symbolButtonWidth;
    if (total([presetsWidth, historyWidth, symbolWidth, moreWidth]) > width) {
      symbols = 'more';
      symbolWidth = 0;
    }
  }
  if (total([presetsWidth, historyWidth, symbolWidth, moreWidth]) > width) history = false;
  if (total([presetsWidth, symbolWidth, moreWidth]) > width) presets = false;
  const fixed = [presets ? presetsWidth : 0, history ? historyWidth : 0, symbolWidth, moreWidth];
  let count = 0;
  while (count < groups.length && total([...fixed, ...groups.slice(0, count + 1)]) <= width) count++;
  return { count, presets, history, symbols, more: true };
}
