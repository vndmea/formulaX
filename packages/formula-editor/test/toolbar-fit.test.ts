import { describe, expect, it } from 'vitest';
import { fitToolbar } from '../src/toolbar/fit';

describe('toolbar overflow', () => {
  const fit = (width: number) => fitToolbar(width, 4, 70, 150, 38, 45, [45, 45, 24, 45]);

  it('shows all at the exact full width and reserves More only when needed', () => {
    expect(fit(399)).toEqual({ count: 4, presets: true, symbols: 'grid', more: false });
    expect(fit(398)).toEqual({ count: 2, presets: true, symbols: 'grid', more: true });
    expect(fit(348)).toEqual({ count: 1, presets: true, symbols: 'grid', more: true });
  });

  it('keeps fixed controls accessible at each downgrade and restores them in reverse', () => {
    expect(fit(180)).toEqual({ count: 0, presets: true, symbols: 'button', more: true });
    expect(fit(130)).toEqual({ count: 0, presets: true, symbols: 'more', more: true });
    expect(fit(72)).toEqual({ count: 0, presets: false, symbols: 'more', more: true });
    expect(fit(180)).toEqual({ count: 0, presets: true, symbols: 'button', more: true });
  });
});
