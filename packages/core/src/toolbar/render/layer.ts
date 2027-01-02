interface Frame {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

function frameFor(anchor: HTMLElement): Frame {
  const { ownerDocument } = anchor;
  const win = ownerDocument.defaultView;
  const viewport = win?.visualViewport;
  const left = viewport?.offsetLeft ?? 0;
  const top = viewport?.offsetTop ?? 0;
  const frame = {
    left,
    top,
    right: left + (viewport?.width ?? win?.innerWidth ?? ownerDocument.documentElement.clientWidth),
    bottom: top + (viewport?.height ?? win?.innerHeight ?? ownerDocument.documentElement.clientHeight),
  };
  const bounds = anchor.closest('dialog[open]')?.getBoundingClientRect();
  if (bounds && bounds.width && bounds.height) {
    frame.left = Math.max(frame.left, bounds.left);
    frame.top = Math.max(frame.top, bounds.top);
    frame.right = Math.min(frame.right, bounds.right);
    frame.bottom = Math.min(frame.bottom, bounds.bottom);
  }
  return frame;
}

export function placeLayer(
  layer: HTMLElement,
  anchor: HTMLElement,
  widths: { ideal: number; maximum: boolean },
  alignWith = anchor,
): void {
  const frame = frameFor(anchor);
  const bounds = anchor.getBoundingClientRect();
  const margin = 6;
  const width = Math.max(0, Math.min(widths.ideal, frame.right - frame.left - margin * 2));
  layer.style.maxWidth = width + 'px';
  if (widths.maximum) layer.style.width = width + 'px';
  const symbolPanel = layer.classList.contains('fx-toolbar__panel--symbols');
  if (symbolPanel) layer.style.removeProperty('--fx-toolbar-symbols-height');
  const layerBounds = layer.getBoundingClientRect();
  const naturalHeight = widths.maximum
    ? layer.scrollHeight + layer.offsetHeight - layer.clientHeight
    : Math.ceil(layerBounds.height);
  const fittedWidth = Math.ceil(layerBounds.width);
  const below = Math.max(0, frame.bottom - bounds.bottom - margin * 2);
  const above = Math.max(0, bounds.top - frame.top - margin * 2);
  const opensAbove = naturalHeight > below && above > below;
  const available = opensAbove ? above : below;
  if (widths.maximum) layer.style.maxHeight = available + 'px';
  if (symbolPanel) {
    layer.style.setProperty('--fx-toolbar-symbols-height', Math.max(0, available - 2) + 'px');
  }
  const height = widths.maximum ? Math.min(naturalHeight, available) : naturalHeight;
  const latestLeft = Math.max(frame.left + margin, frame.right - fittedWidth - margin);
  const alignedLeft = alignWith === anchor ? bounds.left : alignWith.getBoundingClientRect().left;
  layer.style.left = Math.min(Math.max(alignedLeft, frame.left + margin), latestLeft) + 'px';
  layer.style.top = Math.max(frame.top + margin, opensAbove ? bounds.top - height - margin : bounds.bottom + margin) + 'px';
}

export function reveal(layer: HTMLElement): void {
  layer.hidden = false;
  if (!layer.showPopover) return;
  layer.setAttribute('popover', 'manual');
  try {
    layer.showPopover();
  } catch {
    layer.removeAttribute('popover');
  }
}

export function conceal(layer: HTMLElement): void {
  if (layer.hasAttribute('popover')) {
    if (layer.isConnected && layer.matches(':popover-open')) layer.hidePopover();
    layer.removeAttribute('popover');
  }
  layer.hidden = true;
}
