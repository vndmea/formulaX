import { expect, it, vi } from 'vitest';
import { createNumberingCoordinator, mountFormulaRef, scanAndBindRefs } from '../src/numbering';

it('keeps a reference stable across removal and restoration and gives an explicit binding ownership', async () => {
  const root = document.body.appendChild(document.createElement('section'));
  const formula = root.appendChild(document.createElement('div'));
  const ref = root.appendChild(document.createElement('span'));
  const scroll = vi.fn();
  formula.scrollIntoView = scroll;
  ref.setAttribute('type', 'fx');
  ref.setAttribute('data-fx-target', 'old');
  const item = { id: 'one', latex: 'x', display: 'block' as const, element: formula };
  const coordinator = createNumberingCoordinator({ startNumber: 3 });
  const scanner = scanAndBindRefs(root, coordinator, { legacyType: 'fx' });
  try {
    expect(ref.textContent).toBe('[??]');
    coordinator.setFormulas([item]);
    ref.setAttribute('data-fx-target', 'one');
    await vi.waitFor(() => expect(ref.textContent).toBe('(3)'));
    const explicit = mountFormulaRef(ref, 'one', coordinator, { formatRef: '<{n}>' });
    scanner.destroy();
    expect(ref.textContent).toBe('<3>');
    expect(ref.childElementCount).toBe(0);
    ref.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    expect(scroll).toHaveBeenCalledTimes(1);
    coordinator.setFormulas([]);
    expect(ref.textContent).toBe('[??]');
    expect(ref.hasAttribute('tabindex')).toBe(false);
    coordinator.setFormulas([item]);
    expect(ref.getAttribute('role')).toBe('link');
    expect(ref.textContent).toBe('<3>');
    coordinator.destroy();
    expect(ref.hasAttribute('role')).toBe(false);
    expect(ref.textContent).toBe('<3>');
    explicit.destroy();
  } finally {
    scanner.destroy();
    coordinator.destroy();
    root.remove();
  }
});