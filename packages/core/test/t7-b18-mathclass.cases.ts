export const visualSamples: readonly (readonly [string, string, boolean])[] = [
  ['mathord', '1\\mathord{\\colon}2', true],
  ['mathop, default', '\\mathop{\\star}_{a}^{b}', true],
  ['mathbin', 'a\\mathbin{+}b', true],
  ['mathrel', 'a\\mathrel{=}b', true],
  ['mathopen', '\\mathopen{\\lt}b', true],
  ['mathclose', 'b\\mathclose{\\gt}', true],
  ['mathpunct', 'a\\mathpunct{-}b', true],
  ['mathinner', 'a\\mathinner{x}b', true],
  ['stackrel, wide note', 'a\\stackrel{abcd}{=}b', true],
  ['stackrel, wide base', 'a\\stackrel{t}{x+y}b', true],
  ['mathop, limits', '\\mathop{x}\\limits_i^j', true],
  ['mathop, nolimits', '\\mathop{x}\\nolimits_i^j', true],
  ['nested mathinner', 'a\\mathinner{x\\mathinner{y}z}b', true],
  ['mod, display', 'a\\mod{n}b', true],
  ['mod, inline', 'a\\mod{n}b', false],
  ...(['operatorname*', 'operatornamewithlimits'] as const).flatMap((word, index) =>
    [true, false].flatMap((display) =>
      (['', '\\limits', '\\nolimits'] as const).map((limits) => [
        (index === 0 ? 'star' : 'withlimits') + ', ' + (display ? 'display' : 'inline') + ', ' + (limits.slice(1) || 'default'),
        '\\' + word + '{Foo}' + limits + '_i^j',
        display,
      ] as const),
    ),
  ),
];
