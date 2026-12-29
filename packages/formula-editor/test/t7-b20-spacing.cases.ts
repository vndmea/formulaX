const latex = String.raw;

// The third field is the strict KaTeX reference when FormulaX's wrapping has no upstream equivalent.
export const spacingVisualSamples = [
  ['control space', 'a\\ b'],
  ['medium space', latex`a\>b`],
  ['named space', latex`a\space b`],
  ['unbreakable space', latex`a\nobreakspace b`],
  ['negative medium', latex`a\negmedspace b`],
  ['negative thick', latex`a\negthickspace b`],
  ['kern', latex`a\kern{1em}b`],
  ['mkern', latex`a\mkern{12mu}b`],
  ['mskip', latex`a\mskip{-6mu}b`],
  ['hskip', latex`a\hskip{10pt}b`],
  ['hspace', latex`a\hspace{2ex}b`],
  ['zero hskip', latex`a\hskip{0em}b`],
  ['negative overlap', latex`a\kern{-0.45em}b`],
  ['leading negative', latex`\kern{-1em}ab`],
  ['trailing negative', latex`ab\kern{-1em}`],
  ['absolute script', latex`a_{b\kern{5pt}c}`],
  ['relative script', latex`a_{b\kern{0.5em}c}`],
  ['mu script', latex`a_{b\mkern{9mu}c}`],
  ['text monospace', latex`\texttt{a\ b}`],
  ['text bold', latex`\textbf{a\space b\negthickspace c}`],
  ['text negative', latex`\textsf{a\kern{-2pt}b}`],
  ['matrix', latex`\begin{matrix}a\kern{2pt}b&c\\d&e\mskip{3mu}f\end{matrix}`],
  ['adjacent relation', latex`a=\kern{2pt}b`],
  ['unbreakable overflow', latex`a\nobreakspace b\nobreakspace c`, latex`a\nobreakspace b\nobreakspace c`, 68],
] as const;
