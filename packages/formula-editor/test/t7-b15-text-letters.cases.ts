export const textLetters = [
  ['AE', '\u00C6'], // U+00C6
  ['ae', '\u00E6'], // U+00E6
  ['i', '\u0131'], // U+0131
  ['j', '\u0237'], // U+0237
  ['O', '\u00D8'], // U+00D8
  ['o', '\u00F8'], // U+00F8
  ['OE', '\u0152'], // U+0152
  ['oe', '\u0153'], // U+0153
  ['ss', '\u00DF'], // U+00DF
  ['AA', '\u00C5'], // U+00C5
  ['aa', '\u00E5'], // U+00E5
  ['copyright', '\u00A9'], // U+00A9
] as const;

export const textFontCommands = ['text', 'textbf', 'textit', 'textnormal', 'textrm', 'textsf', 'texttt'] as const;

export const textSpaceCases = [
  ['\\text{\\ae b}', '\\text{\\ae b}', '\u00E6b'],
  ['\\text{\\ae   b}', '\\text{\\ae b}', '\u00E6b'],
  ['\\text{a\\ae b}', '\\text{a\\ae b}', 'a\u00E6b'],
  ['\\text{\\AE 1}', '\\text{\\AE1}', '\u00C61'],
  ['\\text{\\ae !}', '\\text{\\ae!}', '\u00E6!'],
  ['\\text{\\ae\\ae}', '\\text{\\ae\\ae}', '\u00E6\u00E6'],
  ['\\text{\\ae\\space}', '\\text{\\ae\\space}', '\u00E6 '],
  ['\\text{\\ae\\space b}', '\\text{\\ae\\space b}', '\u00E6 b'],
  ['\\text{\\space\\space b}', '\\text{\\space\\space b}', '  b'],
  ['\\text{\u00E6 b}', '\\text{\\ae\\space b}', '\u00E6 b'],
  ['\\text{ a   b }', '\\text{a b}', 'a b'],
  ['\\text{\\ae\t\r\n b}', '\\text{\\ae b}', '\u00E6b'],
  ['\\text{\\space\t\r\n b\\space\t\r\n}', '\\text{\\space b\\space}', ' b '],
  ['\\text{\\space \u00E6 b}', '\\text{\\space\\ae\\space b}', ' \u00E6 b'],
  ['\\text{\\space}', '\\text{\\space}', ' '],
] as const;

export const textLetterVisualSamples = [
  ...textLetters.map(([command, glyph]) => ({
    label: '\\' + command,
    latex: '\\text{a\\' + command + ' b}',
    glyphs: ['a', glyph, 'b'],
  })),
  { label: 'Dotless and dotted', latex: '\\text{\\i i \\j j}', glyphs: ['\u0131', 'i', ' ', '\u0237', 'j'] },
  { label: 'Bold', latex: '\\textbf{\\AE\\copyright}', glyphs: ['\u00C6', '\u00A9'] },
  { label: 'Italic', latex: '\\textit{\\aa\\copyright}', glyphs: ['\u00E5', '\u00A9'] },
  { label: 'Sans-serif', latex: '\\textsf{\\OE\\copyright}', glyphs: ['\u0152', '\u00A9'] },
  { label: 'Monospace', latex: '\\texttt{\\ss\\copyright}', glyphs: ['\u00DF', '\u00A9'] },
  { label: 'Math copyright', latex: 'a=\\copyright_i^2', glyphs: ['a', '=', '\u00A9', 'i', '2'] },
  { label: 'Explicit space', latex: '\\text{\\ae\\space b}', glyphs: ['\u00E6', ' ', 'b'] },
] as const;
