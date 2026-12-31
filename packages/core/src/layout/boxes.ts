import type { FormulaBoxNode } from '../kernel/types';
import type { MeasuredLayoutBox } from './types';

export function layoutUnaryBox(
  node: FormulaBoxNode,
  body: MeasuredLayoutBox,
  raise = 0,
): MeasuredLayoutBox {
  const ascent = body.ascent;
  const descent = body.height - ascent;
  const box: MeasuredLayoutBox = {
    kind: 'box', nodeId: node.id, boxCommand: node.command, x: 0, y: 0,
    width: body.width, height: body.height, ascent, children: [body],
  };
  switch (node.command) {
    case 'mathstrut':
      return { ...box, width: 0, children: undefined };
    case 'hphantom':
      body.y = -ascent;
      return { ...box, height: 0, ascent: 0, hiddenContent: true };
    case 'vphantom':
      return { ...box, width: 0, hiddenContent: true };
    case 'phantom':
      return { ...box, hiddenContent: true };
    case 'smash': {
      const sides = node.option ?? 'tb';
      const retainedAscent = sides.includes('t') ? 0 : ascent;
      const retainedDescent = sides.includes('b') ? 0 : descent;
      body.y = retainedAscent - ascent;
      return { ...box, height: retainedAscent + retainedDescent, ascent: retainedAscent, paintOverflow: true };
    }
    case 'mathllap':
    case 'llap':
      body.x = -body.width;
      break;
    case 'mathclap':
      body.x = -body.width / 2;
      break;
    case 'mathrlap':
    case 'rlap':
      break;
    case 'hbox':
      return box;
    case 'raisebox': {
      const raisedAscent = Math.max(0, ascent + raise);
      const raisedDescent = Math.max(0, descent - raise);
      body.y = raisedAscent - ascent - raise;
      return { ...box, ascent: raisedAscent, height: raisedAscent + raisedDescent, paintOverflow: true };
    }
    case 'vcenter':
      return { ...box, ascent: body.height / 2 };
    case 'reflectbox':
    case 'mathreflectbox':
      return { ...box, mirrorX: true };
  }
  return { ...box, width: 0, paintOverflow: true };
}
