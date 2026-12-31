import type { FormulaLayout } from '../layout/types';
import { displayX, viewBounds, type BoxBounds, type ViewX } from '../view/geometry';
import { finite } from './xml';

export class SvgBounds {
  private readonly bounds: BoxBounds;

  constructor(layout: FormulaLayout) {
    const bounds = viewBounds(layout);
    this.bounds = {
      left: finite(bounds.left),
      right: finite(bounds.right),
      top: finite(bounds.top),
      bottom: finite(bounds.bottom),
    };
  }

  include(left: number, top: number, right: number, bottom: number, map?: ViewX, outset = 0): void {
    const a = displayX(left, map);
    const b = displayX(right, map);
    const bounds = this.bounds;
    bounds.left = Math.min(bounds.left, finite(Math.min(a, b) - outset));
    bounds.right = Math.max(bounds.right, finite(Math.max(a, b) + outset));
    bounds.top = Math.min(bounds.top, finite(Math.min(top, bottom) - outset));
    bounds.bottom = Math.max(bounds.bottom, finite(Math.max(top, bottom) + outset));
  }

  viewport(referenceBaseline: number) {
    const left = finite(Math.floor(this.bounds.left));
    const top = finite(Math.floor(Math.min(this.bounds.top, referenceBaseline)));
    const right = Math.ceil(this.bounds.right);
    const bottom = Math.ceil(Math.max(this.bounds.bottom, referenceBaseline));
    const width = Math.max(1, finite(right - left));
    const height = finite(referenceBaseline - top);
    const depth = Math.max(1 - height, finite(bottom - referenceBaseline));
    const totalHeight = finite(height + depth);
    return { left, top, width, height, depth, totalHeight };
  }
}

const commandArity: Readonly<Record<string, number>> = { M: 2, L: 2, H: 1, V: 1, Q: 4, C: 6, Z: 0 };

// The layout only emits straight lines and Bezier curves. The extrema of
// their control points bound the ink, without evaluating or parsing SVG DOM.
export function pathBounds(path: string): BoxBounds {
  const token = /[\t\n\r ,]*([MLHVQCZmlhvqcz]|[-+]?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?)/gy;
  let offset = 0;
  let command = '';
  let x = 0;
  let y = 0;
  let openX = 0;
  let openY = 0;
  const bounds = { left: Infinity, top: Infinity, right: -Infinity, bottom: -Infinity };

  function next(): string | undefined {
    token.lastIndex = offset;
    const match = token.exec(path);
    if (!match) return undefined;
    offset = token.lastIndex;
    return match[1];
  }

  function addPoint(xx: number, yy: number): void {
    bounds.left = Math.min(bounds.left, finite(xx));
    bounds.right = Math.max(bounds.right, xx);
    bounds.top = Math.min(bounds.top, finite(yy));
    bounds.bottom = Math.max(bounds.bottom, yy);
  }

  let part = next();
  if (part !== 'M' && part !== 'm') throw new RangeError('Invalid SVG path.');
  while (part !== undefined) {
    if (/^[A-Za-z]$/u.test(part)) {
      command = part;
      part = next();
    }
    const kind = command.toUpperCase();
    if (kind === 'Z') {
      x = openX;
      y = openY;
      command = '';
      continue;
    }
    const arity = commandArity[kind];
    if (arity === undefined) throw new RangeError('Invalid SVG path.');

    const args: number[] = [];
    for (let index = 0; index < arity; index += 1) {
      if (part === undefined || /^[A-Za-z]$/u.test(part)) throw new RangeError('Invalid SVG path.');
      args.push(finite(Number(part)));
      part = next();
    }
    const relative = command !== kind;
    const baseX = relative ? x : 0;
    const baseY = relative ? y : 0;
    if (kind === 'H') {
      x = args[0] + baseX;
      addPoint(x, y);
    } else if (kind === 'V') {
      y = args[0] + baseY;
      addPoint(x, y);
    } else {
      for (let index = 0; index < args.length; index += 2) {
        x = args[index] + baseX;
        y = args[index + 1] + baseY;
        addPoint(x, y);
      }
    }
    if (kind === 'M') {
      openX = x;
      openY = y;
      command = relative ? 'l' : 'L';
    }
  }

  if (!/^[\t\n\r ,]*$/u.test(path.slice(offset))) throw new RangeError('Invalid SVG path.');
  return bounds;
}
