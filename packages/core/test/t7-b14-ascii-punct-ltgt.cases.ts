export const t7b14Atoms = [
  ['\\#', '\u0023', 'ord'], // U+0023 NUMBER SIGN
  ['\\$', '\u0024', 'ord'], // U+0024 DOLLAR SIGN
  ['\\%', '\u0025', 'ord'], // U+0025 PERCENT SIGN
  ['\\&', '\u0026', 'ord'], // U+0026 AMPERSAND
  ['\\_', '\u005F', 'ord'], // U+005F LOW LINE
  ['!', '\u0021', 'close'], // U+0021 EXCLAMATION MARK
  ['\\lt', '\u003C', 'rel'], // U+003C LESS-THAN SIGN
  ['\\gt', '\u003E', 'rel'], // U+003E GREATER-THAN SIGN
  ['\\cdotp', '\u22C5', 'punct'], // U+22C5 DOT OPERATOR
  ['\\ldotp', '\u002E', 'punct'], // U+002E FULL STOP
] as const;

export const t7b14VisualSamples = [
  ...t7b14Atoms.map(([label, glyph]) => ({ label, latex: 'a' + label + ' b', glyphs: ['a', glyph, 'b'] })),
  { label: 'Text escapes', latex: '\\textbf{a\\#\\$\\%\\&\\_ b!}', glyphs: ['a', '#', '$', '%', '&', '_', ' ', 'b', '!'] },
  { label: 'Angle fences / middle', latex: '\\left\\lt \\frac{a}{b}\\middle\\gt c\\right\\gt', glyphs: ['\u27E8', 'a', 'b', '\u27E9', 'c', '\u27E9'] },
  { label: 'Sized angle fences', latex: '\\Biggl\\lt a\\Biggr\\gt', glyphs: ['\u27E8', 'a', '\u27E9'] },
  { label: 'Binary dot / punctuation dot', latex: 'a\\cdot b\\cdotp c', glyphs: ['a', '\u22C5', 'b', '\u22C5', 'c'] },
  { label: 'Decimal point / punctuation point', latex: '1.2\\ldotp b', glyphs: ['1', '.', '2', '.', 'b'] },
  { label: 'Consecutive punctuation', latex: 'a\\cdotp\\ldotp b', glyphs: ['a', '\u22C5', '\u002E', 'b'] },
  { label: 'Factorial / negative thin space', latex: 'n!\\!b', glyphs: ['n', '!', 'b'] },
] as const;
