import { isCenteredEnv, isNumberingEnv } from '../kernel/multiline-env';
import type { FormulaDoc, FormulaNode } from '../kernel/types';
import { computeFormulaNumberingFromDoc } from '../numbering/calculate';
import type { FormulaNumberingLabel } from '../numbering/core';
import { layoutLabelGlyph } from './atoms';
import { FORMULA_FONT_FAMILY } from './constants';
import type { LayoutContext, MeasuredBox } from './context';
import { absoluteBox, firstLayoutBaseline } from './geometry';
import { layoutMultilineNode } from './multiline';
import { placeNumbering, type NumberLabel, type NumberedBodyRow } from './numbering';
import type { FormulaLayout, FormulaLayoutOptions, FormulaMetrics, FormulaRowFragment } from './types';

export function layoutNumberedFormula(
  { layoutRow, layoutNode }: Pick<LayoutContext, 'layoutRow' | 'layoutNode'>,
  doc: FormulaDoc, metrics: FormulaMetrics, options: FormulaLayoutOptions, maxWidth: number, fontSize: number,
  environment: Extract<FormulaNode, { type: 'multiline' }> | undefined,
  reportBaseline?: (baseline: number) => void,
): FormulaLayout {
  const displayMode = options.displayMode ?? true;
  const structured = environment && (isNumberingEnv(environment.env) || isCenteredEnv(environment.env) || environment.env === 'split')
    ? environment : undefined;
  const sourceRows: (readonly FormulaNode[])[] = structured ? structured.rows.map((row) => row.flatMap((cell) => cell.children)) : [[]];
  if (!structured) {
    let start = 0;
    for (const [index, node] of doc.root.children.entries()) {
      if (node.type !== 'cr') continue;
      sourceRows[sourceRows.length - 1] = doc.root.children.slice(start, index);
      sourceRows.push([]);
      start = index + 1;
    }
    sourceRows[sourceRows.length - 1] = doc.root.children.slice(start);
  }
  const labelsByRow = new Map<number, FormulaNumberingLabel>();
  const legacy = options.numbered === undefined && options.numberingLabels === undefined;
  // A host can still supply labels from the prior document while clearing it.
  if (options.numbered !== false && doc.root.children.length !== 0) {
    const labels = options.numberingLabels ?? (!legacy || (structured && isNumberingEnv(structured.env))
      ? computeFormulaNumberingFromDoc(doc, options.display ?? 'block') : []);
    for (const label of labels) labelsByRow.set(label.rowIndex, label);
  }

  const knownTags = new Map<string, MeasuredBox>();
  const tags = sourceRows.map((row, index) => {
    const node = row.find((item) => item.type === 'formulaTag');
    if (!node) return undefined;
    const measured = layoutNode(node, fontSize, metrics, fontSize);
    measured.hiddenContent = options.numbered === false || (!legacy && labelsByRow.get(index)?.kind !== 'tag');
    knownTags.set(node.id, measured);
    return measured.hiddenContent ? undefined : measured;
  });
  const labelBoxes = sourceRows.map((_, index) => {
    const label = labelsByRow.get(index);
    if (tags[index]) return tags[index]?.children?.[0];
    if (label?.kind !== 'auto') return undefined;
    const id = doc.root.id + ':number:' + index;
    const glyph = layoutLabelGlyph(label.text, id + ':glyph', fontSize, metrics);
    glyph.alphabeticBaseline = glyph.ascent;
    return { kind: 'equationNumber' as const, nodeId: id, x: 0, y: 0,
      width: glyph.width, height: glyph.height, ascent: glyph.ascent, children: [glyph] };
  });
  const labelWidth = labelBoxes.reduce((width, label) => Math.max(width, label?.width ?? 0), 0);
  const labelBudget = new Map(labelBoxes.flatMap((label, index) =>
    label ? [[index, labelWidth + fontSize / 2] as const] : []));
  const softWidth = options.wrap === false ? Infinity : maxWidth;
  const soft = { wrap: options.wrap, labelBudget, knownTags };
  if (structured) {
    const centered = isCenteredEnv(structured.env);
    const cells = structured.rows.map((row, index) => row.map((cell) => layoutRow(
      cell, 'cell', fontSize, metrics, fontSize, centered && row.length === 1 ? softWidth : Infinity,
      undefined, undefined, !centered, undefined, false, false, displayMode, undefined,
      { ...soft, labelBudget: new Map([[0, labelBudget.get(index) ?? 0]]) },
    ).box));
    const multiline = layoutMultilineNode(structured, cells, fontSize, undefined, true);
    const rows: NumberedBodyRow[] = cells.map((row) => {
      const last = row.at(-1)!;
      const fragments = last.visualLines ?? [];
      const final = fragments.at(-1);
      const right = centered && row.length === 1 && final
        ? last.x + final.bodyRight
        : row.reduce((edge, cell) => Math.max(edge, cell.x + cell.width), 0);
      return {
        boxes: row, fragments: fragments.length || 1, right, baseline: last.y + (final?.baseline ?? last.ascent),
        bottom: Math.max(...row.map((cell) => cell.y + cell.height)), separateLabel: final?.labelOnSeparateLine,
      };
    });
    const attached = labelBoxes.map((box, index): NumberLabel | undefined => {
      if (!box) return undefined;
      const tag = tags[index];
      const cell = tag && cells[index].find((item) => item.children?.includes(tag));
      return { box, anchor: cell && tag ? { x: cell.x + tag.x, y: cell.y + tag.y } : undefined };
    });
    const placed = placeNumbering(multiline, rows, attached, options, maxWidth, fontSize, metrics, FORMULA_FONT_FAMILY);
    multiline.ascent = multiline.height / 2;
    const { box, lines } = layoutRow(doc.root, 'root', fontSize, metrics, fontSize, Infinity, undefined,
      undefined, false, undefined, false, false, displayMode, undefined, { topLevelBox: multiline });
    reportBaseline?.(firstLayoutBaseline(box, structured.id));
    return { root: absoluteBox(box, 0, 0), width: box.width, height: box.height, lines, numberingGeometry: placed.geometry,
      externalDecoration: placed.external && absoluteBox(placed.external, multiline.x, multiline.y) };
  }

  const { box, lines } = layoutRow(doc.root, 'root', fontSize, metrics, fontSize, softWidth, undefined,
    undefined, false, undefined, false, false, displayMode, undefined, soft);
  const fragments = box.visualLines ?? [];
  const grouped = new Map<number, FormulaRowFragment[]>();
  for (const line of fragments) {
    const group = grouped.get(line.sourceRow);
    if (group) group.push(line);
    else grouped.set(line.sourceRow, [line]);
  }
  const rows: NumberedBodyRow[] = sourceRows.map((_, index) => {
    const group = grouped.get(index) ?? [];
    const first = group[0];
    const last = group.at(-1);
    return {
      boxes: first && last ? box.children!.slice(first.start, last.end + (box.children![last.end]?.kind === 'cr' ? 1 : 0)) : [],
      fragments: group.length, right: last?.bodyRight ?? box.width, baseline: last?.baseline ?? box.ascent,
      bottom: last ? last.y + last.height : box.height, separateLabel: last?.labelOnSeparateLine,
    };
  });
  const attached = labelBoxes.map((label, index): NumberLabel | undefined => {
    const tag = tags[index];
    return label && { box: label, anchor: tag && { x: tag.x, y: tag.y } };
  });
  const placed = placeNumbering(box, rows, attached, options, maxWidth, fontSize, metrics, FORMULA_FONT_FAMILY);
  reportBaseline?.(firstLayoutBaseline(box));
  // The same line table drives selection and caret hit-testing after label overflow.
  const movedLines = lines.map((line, index) => ({
    ...line, y: line.y + (placed.rowShifts[fragments[index]?.sourceRow ?? 0] ?? 0),
  }));
  return {
    root: absoluteBox(box, 0, 0), width: box.width, height: box.height, lines: movedLines,
    numberingGeometry: placed.geometry, externalDecoration: placed.external && absoluteBox(placed.external, 0, 0),
  };
}
