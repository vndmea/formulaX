import { describe, expect, it } from 'vitest';
import { fitToolbar } from '../src/toolbar/fit';

describe('toolbar overflow', () => {
  const fit = (width: number) => fitToolbar(width, 4, 70, 52, 150, 38, 45, [45, 45, 24, 45]);

  it('shows all at the exact full width and reserves More only when needed', () => {
    expect(fit(455)).toEqual({ count: 4, presets: true, history: true, symbols: 'grid', more: false });
    expect(fit(454)).toEqual({ count: 2, presets: true, history: true, symbols: 'grid', more: true });
    expect(fit(404)).toEqual({ count: 1, presets: true, history: true, symbols: 'grid', more: true });
  });

  it('keeps fixed controls accessible at each downgrade and restores them in reverse', () => {
    expect(fit(329)).toEqual({ count: 0, presets: true, history: true, symbols: 'grid', more: true });
    expect(fit(217)).toEqual({ count: 0, presets: true, history: true, symbols: 'button', more: true });
    expect(fit(175)).toEqual({ count: 0, presets: true, history: true, symbols: 'more', more: true });
    expect(fit(130)).toEqual({ count: 0, presets: true, history: false, symbols: 'more', more: true });
    expect(fit(72)).toEqual({ count: 0, presets: false, history: false, symbols: 'more', more: true });
    expect(fit(329)).toEqual({ count: 0, presets: true, history: true, symbols: 'grid', more: true });
  });
});
