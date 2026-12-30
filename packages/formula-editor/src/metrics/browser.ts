import type { FormulaMetrics, FormulaMetricsStyle, FormulaMeasuredText } from '../layout/types';

export interface BrowserFormulaMetrics extends FormulaMetrics {
  destroy(): void;
}

const SVG_NAMESPACE = 'http://www.w3.org/2000/svg';

export function createBrowserMetrics(container: HTMLElement): BrowserFormulaMetrics {
  const document = container.ownerDocument;
  const svg = document.createElementNS(SVG_NAMESPACE, 'svg');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('width', '0');
  svg.setAttribute('height', '0');
  svg.style.position = 'fixed';
  svg.style.left = '-9999px';
  svg.style.top = '0';
  svg.style.overflow = 'hidden';
  const text = document.createElementNS(SVG_NAMESPACE, 'text');
  svg.appendChild(text);
  container.appendChild(svg);

  const setTextStyle = (style: FormulaMetricsStyle): void => {
    text.setAttribute('font-size', String(style.fontSize));
    text.setAttribute('font-family', style.fontFamily ?? 'serif');
    text.setAttribute('font-style', style.fontStyle ?? 'normal');
    if (style.fontWeight !== undefined) {
      text.setAttribute('font-weight', String(style.fontWeight));
    } else {
      text.removeAttribute('font-weight');
    }
  };

  const measureText = (value: string, style: FormulaMetricsStyle): FormulaMeasuredText => {
    try {
      setTextStyle(style);
      // SVG collapses a lone U+0020 space (getBBox 0x0), which would fall through to the
      // 0.6em heuristic. U+00A0 (nbsp) does not collapse and shares the space advance
      // (7.05px @ 32px serif), so measure with the nbsp proxy and keep the real value for
      // fallback. draw.ts still renders the plain space character.
      text.textContent = value.replace(/ /g, ' ');
      const bbox = text.getBBox();
      if (bbox && (bbox.width > 0 || bbox.height > 0)) {
        return { width: bbox.width, height: bbox.height };
      }
    } catch {
      // jsdom and unrendered environments have no getBBox: fall back to a heuristic.
    }
    return {
      width: Math.max(2, value.length * style.fontSize * 0.6),
      height: style.fontSize,
    };
  };

  let canvas: CanvasRenderingContext2D | null | undefined;
  const baselineOffsets = new Map<string, number>();
  const clearBaselineOffsets = () => baselineOffsets.clear();
  document.fonts?.addEventListener('loadingdone', clearBaselineOffsets);
  return {
    measureText,
    measureBaselineOffset(style) {
      const key = JSON.stringify([style.fontSize, style.fontFamily, style.fontStyle, style.fontWeight]);
      const cached = baselineOffsets.get(key);
      if (cached !== undefined) return cached;
      try {
        setTextStyle(style);
        text.textContent = 'x';
        text.setAttribute('dominant-baseline', 'middle');
        const middle = text.getBBox();
        text.setAttribute('dominant-baseline', 'alphabetic');
        const alphabetic = text.getBBox();
        const offset = middle.y - alphabetic.y;
        if (middle.height > 0 && alphabetic.height > 0 && Number.isFinite(offset)) {
          baselineOffsets.set(key, offset);
          return offset;
        }
      } catch {
        // SVG measurement is optional in unrendered environments.
      } finally {
        text.removeAttribute('dominant-baseline');
      }
      return undefined;
    },
    measureInk(value, style) {
      if (!document.defaultView?.CanvasRenderingContext2D) return undefined;
      canvas ??= document.createElement('canvas').getContext('2d');
      if (!canvas) return undefined;
      canvas.font = [style.fontStyle ?? 'normal', style.fontWeight ?? 400, style.fontSize + 'px', style.fontFamily ?? 'serif'].join(' ');
      canvas.textBaseline = 'middle';
      const { actualBoundingBoxAscent, actualBoundingBoxDescent } = canvas.measureText(value);
      const top = -actualBoundingBoxAscent;
      const bottom = actualBoundingBoxDescent;
      return Number.isFinite(top) && Number.isFinite(bottom) && bottom > top ? { top, bottom } : undefined;
    },
    destroy(): void {
      document.fonts?.removeEventListener('loadingdone', clearBaselineOffsets);
      svg.remove();
    },
  };
}
