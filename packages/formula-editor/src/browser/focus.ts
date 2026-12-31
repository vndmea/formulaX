import { moveCaretLeft, moveCaretRight } from '../kernel/commands';
import type { KernelSession } from '../kernel/session';
import { findRowEntry, getSelectionRange } from '../kernel/selection';
import type { FormulaCaretSelection } from '../kernel/types';
import type { createSvgView } from '../view/svg';

interface SurfaceBridge {
  readonly input: HTMLInputElement;
  readonly surface: HTMLElement;
  readonly session: KernelSession;
  readonly view: ReturnType<typeof createSvgView>;
  readonly eventOptions: AddEventListenerOptions & { signal: AbortSignal };
  isComposing(): boolean;
  syncView(): void;
}

export function createSurfaceBridge({
  input, surface, session, view, eventOptions, isComposing, syncView,
}: SurfaceBridge) {
  let dragStart: FormulaCaretSelection | null = null;
  let dragPointer: number | null = null;

  function bindPointerEvents(): void {
    surface.addEventListener('pointerdown', (event) => {
      if (event.button !== 0 || isComposing()) {
        return;
      }
      const hit = view.hitTest(event.clientX, event.clientY);
      if (!hit && event.target !== surface) {
        return;
      }
      event.preventDefault();
      if (hit) {
        const selection = session.getSelection();
        dragStart = event.shiftKey ? selection.anchor ?? selection : hit;
        dragPointer = event.pointerId;
        session.setRange(dragStart, hit);
        // Clicking the same logical point can change its wrapped line and always restarts the caret.
        if (!selection.anchor && selection.rowId === hit.rowId && selection.offset === hit.offset) {
          syncView();
        }
      }
      focus();
    }, eventOptions);

    surface.addEventListener('pointermove', (event) => {
      if (dragStart && dragPointer === event.pointerId && event.buttons === 1 && !isComposing()) {
        if (!surface.hasPointerCapture?.(event.pointerId)) {
          surface.setPointerCapture?.(event.pointerId);
        }
        const bounds = surface.getBoundingClientRect();
        const inside = event.clientX >= bounds.left && event.clientX <= bounds.right
          && event.clientY >= bounds.top && event.clientY <= bounds.bottom;
        const hit = view.hitTest(event.clientX, event.clientY, inside);
        if (hit) {
          session.setRange(dragStart, hit);
        }
      }
    }, eventOptions);

    function endDrag(event: PointerEvent): void {
      if (dragPointer === event.pointerId) {
        dragPointer = null;
        dragStart = null;
      }
    }
    surface.addEventListener('pointerup', endDrag, eventOptions);
    surface.addEventListener('pointercancel', endDrag, eventOptions);
    surface.addEventListener('lostpointercapture', endDrag, eventOptions);
    surface.addEventListener('dblclick', (event) => {
      if (isComposing()) {
        return;
      }
      const hit = view.hitStructure(event.clientX, event.clientY);
      if (hit) {
        event.preventDefault();
        session.setRange(hit.start, hit.end);
        focus();
      }
    }, eventOptions);
  }

  function focus(): void {
    if (!eventOptions.signal.aborted) {
      input.focus();
      // Chromium 会在弹窗由 contenteditable 内的触发器（CKEditor widget）重开时
      // 残留陈旧的 editing host：input 已是 activeElement、keydown 照常投递，但
      // beforeinput 不再触发（裸 focus() 对已聚焦元素是 no-op）。对已聚焦的 input
      // 再做一次 blur+focus，重置编辑上下文即可恢复 beforeinput 投递。
      const doc = input.ownerDocument;
      if (doc && doc.activeElement === input) {
        input.blur();
        input.focus();
      }
    }
  }

  function moveHorizontalOnScreen(right: boolean, extend: boolean): void {
    const doc = session.getDoc();
    const selection = session.getSelection();
    const range = extend ? null : getSelectionRange(doc, selection);
    if (range) {
      const forward = right !== view.isReflected(range.row.id);
      const edge = forward ? range.followingCells?.at(-1) ?? range : range;
      session.setCaret(edge.row.id, forward ? edge.end : edge.start);
      return;
    }
    const diagramTarget = view.moveDiagramHorizontal(selection, right ? 1 : -1);
    if (diagramTarget) {
      session.setCaret(diagramTarget.rowId, diagramTarget.offset, extend);
      return;
    }

    const reflected = view.isReflected(selection.rowId);
    const move = right !== reflected ? moveCaretRight : moveCaretLeft;
    const target = move(doc, selection);
    const targetReflected = view.isReflected(target.rowId);
    let offset = target.offset;
    if (reflected !== targetReflected) {
      const forward = right !== targetReflected;
      const parent = findRowEntry(doc.root, selection.rowId)?.parent;
      if (parent?.row.id === target.rowId) {
        // Leaving a mirrored row must reach the adjacent side of its wrapper.
        offset = parent.index + Number(forward);
      } else {
        // Enter at the visual edge near the starting position.
        const length = findRowEntry(doc.root, target.rowId)?.row.children.length ?? 0;
        offset = forward ? 0 : length;
      }
    }
    session.setCaret(target.rowId, offset, extend);
  }

  function moveVerticalOnScreen(up: boolean, extend: boolean): void {
    const moved = up ? session.moveCaretUp(extend) : session.moveCaretDown(extend);
    if (!moved) {
      const hit = view.moveVisualLine(session.getSelection(), up ? -1 : 1);
      if (hit) {
        session.setCaret(hit.rowId, hit.offset, extend);
        syncView();
      }
    }
  }

  return { bindPointerEvents, focus, moveHorizontalOnScreen, moveVerticalOnScreen };
}
