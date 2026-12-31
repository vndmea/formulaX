import { getAccent, getOverUnder, getTextAccent, textAccentGlyph } from '../../kernel/accents';
import { getBigOperator } from '../../kernel/symbols';
import type {
  FormulaAccentNode, FormulaCustomOperatorNode, FormulaOperatorNode, FormulaOverUnderNode,
  FormulaScriptsNode, FormulaStretchyArrowNode,
} from '../../kernel/types';
import type { MathMLTree } from '../contracts';
import { element, PresentationError, type PresentationContext } from './tree';

const decorationGlyphs = {
  underbar: '_', bracket: '⎴', group: '⏠', segment: '―',
  left: '←', right: '→', leftright: '↔', 'double-right': '⇒', 'left-harpoon': '↼', 'right-harpoon': '⇀',
};

const arrowGlyphs = {
  xtwoheadleftarrow: '↞', xtwoheadrightarrow: '↠', xhookleftarrow: '↩', xhookrightarrow: '↪',
  xLeftarrow: '⇐', xleftarrow: '←', xLeftrightarrow: '⇔', xleftrightarrow: '↔', xRightarrow: '⇒', xrightarrow: '→',
  xleftharpoondown: '↽', xleftharpoonup: '↼', xrightharpoondown: '⇁', xrightharpoonup: '⇀',
  xleftrightharpoons: '⇋', xrightleftharpoons: '⇌', xlongequal: '=', xmapsto: '↦', xtofrom: '⇄',
};

function scripts(base: MathMLTree, sub: MathMLTree | undefined, sup: MathMLTree | undefined, underOver: boolean): MathMLTree {
  if (sub && sup) return element(underOver ? 'munderover' : 'msubsup', [base, sub, sup]);
  if (sub) return element(underOver ? 'munder' : 'msub', [base, sub]);
  if (sup) return element(underOver ? 'mover' : 'msup', [base, sup]);
  return base;
}

export function scriptNode(node: FormulaScriptsNode, context: PresentationContext): MathMLTree {
  return scripts(
    context.row(node.base),
    node.sub && context.row(node.sub, { display: false }),
    node.sup && context.row(node.sup, { display: false }),
    false,
  );
}

function mark(base: MathMLTree, glyph: string, above: boolean, stretchy: boolean): MathMLTree {
  return element(
    above ? 'mover' : 'munder', [base, element('mo', [glyph], { stretchy: String(stretchy) })],
    above ? { accent: 'true' } : { accentunder: 'true' },
  );
}

export function accent(node: FormulaAccentNode, context: PresentationContext): MathMLTree {
  const text = getTextAccent(node.command);
  const base = context.row(node.base);
  if (text) return mark(base, textAccentGlyph(text), true, false);
  const info = getAccent(node.command);
  if (!info) throw new PresentationError('UNSUPPORTED_STRUCTURE');
  if (node.command === 'utilde') return mark(base, '~', false, true);
  const glyph = info.glyph || (node.command === 'dddot' ? '⃛' : node.command === 'ddddot' ? '⃜' : 'ˇ');
  return mark(base, glyph, true, info.wide);
}

export function overUnder(node: FormulaOverUnderNode, context: PresentationContext): MathMLTree {
  const info = getOverUnder(node.command);
  if (!info) throw new PresentationError('UNSUPPORTED_STRUCTURE');
  const base = context.row(node.base);
  const note = node.note && context.row(node.note, { display: false });
  const tag = info.above ? 'mover' : 'munder';
  if (info.kind === 'stack') {
    if (!note) throw new PresentationError('INVALID_LATEX');
    return element(tag, [base, note]);
  }
  const custom = info.decoration === 'bracket' ? (info.above ? '⎴' : '⎵')
    : info.decoration === 'group' ? (info.above ? '⏠' : '⏡')
      : info.decoration ? decorationGlyphs[info.decoration] : undefined;
  const decorated = mark(base, info.glyph ?? custom ?? (info.above ? '¯' : '_'), info.above, true);
  return note ? element(tag, [decorated, note]) : decorated;
}

export function stretchyArrow(node: FormulaStretchyArrowNode, context: PresentationContext): MathMLTree {
  if (!Object.hasOwn(arrowGlyphs, node.command)) throw new PresentationError('UNSUPPORTED_STRUCTURE');
  const base = element('mo', [arrowGlyphs[node.command]], { stretchy: 'true' });
  return scripts(base, node.below && context.row(node.below, { display: false }), context.row(node.above, { display: false }), true);
}

export function operator(node: FormulaOperatorNode | FormulaCustomOperatorNode, context: PresentationContext): MathMLTree {
  const under = node.limits === 'limits' || (node.limits !== 'nolimits' && context.display);
  const sub = node.sub && context.row(node.sub, { display: false });
  const sup = node.sup && context.row(node.sup, { display: false });
  if (node.type === 'customOperator') {
    const body = context.row(node.body, { text: node.command !== 'mathop' });
    return scripts(body, sub, sup, under);
  }
  const info = getBigOperator(node.command);
  if (!info) throw new PresentationError('UNSUPPORTED_STRUCTURE');
  const large = !/^\p{L}/u.test(info.glyph);
  let base = element('mo', [info.glyph], { largeop: String(large), movablelimits: 'false' });
  if (info.mark) {
    const glyph = info.mark === 'overline' ? '¯' : info.mark === 'underline' ? '_'
      : info.mark === 'underleftarrow' ? '←' : '→';
    base = mark(base, glyph, info.mark === 'overline', true);
  }
  return scripts(base, sub, sup, node.limits === 'limits' || (under && info.limitsMode !== 'sub-sup'));
}
