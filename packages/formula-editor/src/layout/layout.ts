import { isCenteredEnv } from '../kernel/multiline-env';
import type { FormulaDoc } from '../kernel/types';
import { DEFAULT_FONT_SIZE } from './constants';
import type { LayoutContext } from './context';
import { rootSizeForDeclarations } from './declarations';
import { absoluteBox, firstLayoutBaseline } from './geometry';
import { layoutNode } from './node';
import { layoutNumberedFormula } from './numbered';
import { layoutRow } from './row';
import type { FormulaLayout, FormulaLayoutOptions, FormulaMetrics } from './types';
import { validLayoutWidth } from './wrap';

export { DEFAULT_FONT_SIZE, FORMULA_FONT_FAMILY, SVG_TEXT_SHIFT_EM } from './constants';

export function layoutFormula(
  doc: FormulaDoc,
  metrics: FormulaMetrics,
  options: FormulaLayoutOptions = {},
  readonly = false,
  reportBaseline?: (baseline: number) => void,
): FormulaLayout {
  const fontSize = rootSizeForDeclarations(doc.root, options.fontSize ?? DEFAULT_FONT_SIZE, DEFAULT_FONT_SIZE);
  const maxWidth = validLayoutWidth(options.maxWidth);

  const context: LayoutContext = {
    layoutRow: (...args) => layoutRow(context.layoutNode, ...args),
    layoutNode: (...args) => layoutNode(context, ...args),
    readonlyLayout: readonly,
    suppressLocalLabels: options.numbered !== undefined || options.numberingLabels !== undefined,
  };
  const substantive = doc.root.children.filter((node) =>
    !['declaration', 'breakControl', 'spacing'].includes(node.type));
  const sole = substantive.length === 1 ? substantive[0] : undefined;
  const environment = sole?.type === 'multiline' ? sole : undefined;
  const hasTag = doc.root.children.some((node) => node.type === 'formulaTag');
  const managed = options.numbered !== undefined || options.numberingLabels !== undefined
    || (Number.isFinite(maxWidth) && (hasTag || (environment && isCenteredEnv(environment.env))));
  if (managed) return layoutNumberedFormula(context, doc, metrics, options, maxWidth, fontSize, environment, reportBaseline);
  const { box, lines } = context.layoutRow(
    doc.root, 'root', fontSize, metrics, fontSize, options.wrap === false ? Infinity : maxWidth, undefined, undefined, false,
    undefined, false, false, options.displayMode ?? true, undefined, { wrap: options.wrap },
  );
  const anchor = box.children?.find((item) => item.kind === 'formulaTag');
  const label = anchor?.children?.[0];
  if (anchor && label) {
    const line = lines[0];
    const extraHeight = Math.max(0, label.height - line.height);
    if (extraHeight > 0) {
      // An emptied tag slot still needs its placeholder to fit inside the SVG.
      for (const child of box.children ?? []) {
        child.y += extraHeight / 2;
      }
      line.height += extraHeight;
      box.height += extraHeight;
      box.ascent += extraHeight / 2;
    }
    label.x = box.width + fontSize - anchor.x;
    label.y = line.y + (line.height - label.height) / 2 - anchor.y;
    box.width += fontSize + label.width;
  }
  reportBaseline?.(firstLayoutBaseline(box, environment?.id));
  const root = absoluteBox(box, 0, 0);
  return { root, width: root.width, height: root.height, lines };
}
