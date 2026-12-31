import {
  createNumberingCoordinator, scanAndBindRefs,
  type FormulaLeader, type FormulaNumberingItem, type FormulaNumberingOptions,
} from '@formulaxjs/formula-editor/numbering';
import { mountReadonlyFormula } from '@formulaxjs/formula-editor/readonly';
import type { BrowserFontOptions } from '@formulaxjs/formula-editor/browser';

type ReadonlyMount = Extract<ReturnType<typeof mountReadonlyFormula>, { ok: true }>;

const examples = [
  {
    key: 'long', id: 'fx-play-long', display: 'block',
    latex: String.raw`S_n=\frac{x^2+1}{2}+a_1b_1-a_2b_2+\sqrt{1+x^2}+a_3b_3\pm a_4b_4+a_5b_5`,
  },
  { key: 'inline', id: 'fx-play-inline', display: 'inline', latex: 'n=5' },
  {
    key: 'rows', id: 'fx-play-rows', display: 'block',
    latex: String.raw`\begin{align}u&=a+b\\v&=c+d\end{align}`,
  },
] as const satisfies readonly (FormulaNumberingItem & { key: string })[];

export function mountNumberingDemo(root: HTMLElement, font: () => BrowserFontOptions | undefined) {
  const query = <T extends HTMLElement>(selector: string) => root.querySelector<T>(selector)!;
  const width = query<HTMLInputElement>('[data-numbering-control="width"]');
  const mode = query<HTMLSelectElement>('[data-numbering-control="mode"]');
  const format = query<HTMLSelectElement>('[data-numbering-control="format"]');
  const guide = query<HTMLSelectElement>('[data-numbering-control="leader"]');
  const enabled = query<HTMLInputElement>('[data-numbering-control="enabled"]');
  const remove = query<HTMLButtonElement>('[data-numbering-control="remove"]');
  const restore = query<HTMLButtonElement>('[data-numbering-control="restore"]');
  const widthContainer = query<HTMLElement>('.numbering-width');
  const controls = new AbortController();
  const events = { signal: controls.signal };
  const items = examples.map((example) => ({
    ...example,
    element: query<HTMLElement>(`[data-numbering-formula="${example.key}"]`),
  }));
  const first = items[0]!;
  const mounts = new Map<string, ReadonlyMount>();
  let removed = false;

  const policy = (): FormulaNumberingOptions => ({
    startNumber: 3,
    mode: mode.value === 'rows' ? 'rows' : 'formula',
    formatNumber: format.value === 'long' ? () => 'Equation ({n})' : '({n})',
  });
  const coordinator = createNumberingCoordinator(policy());
  const refs = scanAndBindRefs(root, coordinator, { formatRef: 'formula {n}' });

  function setWidth(): void {
    widthContainer.style.inlineSize = `${width.value}px`;
  }

  function render(): void {
    const leader: FormulaLeader = guide.value === 'none' || guide.value === 'dashed' ? guide.value : 'dots';
    for (const item of items) {
      const mount = mounts.get(item.id);
      if (item === first && removed) {
        mount?.destroy();
        mounts.delete(item.id);
        continue;
      }
      const view = {
        display: item.display,
        numberingLabels: coordinator.getEntry(item.id)?.labels ?? [],
        numberPlacement: 'external' as const,
        leader,
        wrap: { continuationIndent: 14 },
      };
      if (mount) {
        mount.update(item.latex, view);
      } else {
        const created = mountReadonlyFormula(item.latex, { ...view, container: item.element, font: font(), fontSize: 24 });
        if (created.ok) mounts.set(item.id, created);
      }
    }
  }

  function updateDocument(): void {
    first.element.hidden = removed;
    remove.disabled = removed;
    restore.disabled = !removed;
    enabled.disabled = removed;
    coordinator.setFormulas(items.filter((item) => item !== first || !removed).map((item) =>
      item === first ? { ...item, numbered: enabled.checked } : item));
    render();
  }

  width.addEventListener('input', setWidth, events);
  for (const control of [mode, format]) {
    control.addEventListener('change', () => { coordinator.setOptions(policy()); render(); }, events);
  }
  guide.addEventListener('change', render, events);
  enabled.addEventListener('change', updateDocument, events);
  remove.addEventListener('click', () => { removed = true; updateDocument(); restore.focus(); }, events);
  restore.addEventListener('click', () => { removed = false; updateDocument(); remove.focus(); }, events);
  setWidth();
  updateDocument();

  return {
    refreshFont() {
      for (const mount of mounts.values()) mount.destroy();
      mounts.clear();
      render();
    },
    destroy() {
      controls.abort();
      refs.destroy();
      coordinator.destroy();
      for (const mount of mounts.values()) mount.destroy();
      mounts.clear();
    },
  };
}
