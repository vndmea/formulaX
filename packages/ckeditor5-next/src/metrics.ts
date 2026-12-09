import type { FormulaHostMetrics } from './types';

/**
 * Browser text measurer built on a detached 2d canvas.
 *
 * Falls back to fixed-width estimates when a 2d context is unavailable
 * (jsdom without the node-canvas package). Hosts that need exact metrics
 * should inject their own via the modal editor options.
 */
export function createCanvasMetrics(document: Document): FormulaHostMetrics {
  const canvas = document.createElement('canvas');
  const context = canvas.getContext?.('2d') ?? null;

  return {
    measureText(text, style) {
      if (context) {
        context.font = `${style.fontStyle ?? 'normal'} ${style.fontSize}px ${
          style.fontFamily ?? 'serif'
        }`;
        const width = context.measureText(text).width;
        return { width, height: style.fontSize };
      }
      return { width: text.length * style.fontSize * 0.5, height: style.fontSize };
    },
  };
}
