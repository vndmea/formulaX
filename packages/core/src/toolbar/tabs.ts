type Tab = { readonly id: string; readonly label: string };

export interface ToolbarTabs {
  readonly element: HTMLDivElement;
  readonly body: HTMLDivElement;
  readonly selected: string;
  update(tabs: readonly Tab[], preferred?: string): void;
  select(id: string): void;
  focus(): void;
}

export function createToolbarTabs(
  document: Document,
  id: string,
  name: string,
  vertical: boolean,
  onSelect: (id: string, pointer: boolean) => void,
  scrolling = false,
): ToolbarTabs {
  const element = document.createElement('div');
  element.className = 'fx-toolbar__tabs';
  if (vertical) element.classList.add('fx-toolbar__tabs--vertical');
  const list = document.createElement('div');
  list.className = 'fx-toolbar__tab-list';
  list.setAttribute('role', 'tablist');
  list.setAttribute('aria-label', name);
  list.setAttribute('aria-orientation', vertical ? 'vertical' : 'horizontal');
  const body = document.createElement('div');
  body.className = 'fx-toolbar__tab-body';
  if (scrolling) element.classList.add('fx-toolbar__tabs--scroll');
  else body.setAttribute('role', 'tabpanel');
  element.append(list, body);
  let selected = '';
  let buttons = new Map<string, HTMLButtonElement>();

  function activate(next: string, moveFocus: boolean): void {
    selected = next;
    for (const [tabId, button] of buttons) {
      const active = tabId === next;
      button.tabIndex = active ? 0 : -1;
      button.setAttribute('aria-selected', String(active));
    }
    const current = buttons.get(next);
    if (!current) return;
    if (!scrolling) {
      body.id = current.id + '-body';
      body.setAttribute('aria-labelledby', current.id);
    }
    if (moveFocus) {
      current.focus({ preventScroll: true });
      if (!scrolling) current.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
    }
    if (scrolling) {
      const tab = current.getBoundingClientRect();
      const frame = list.getBoundingClientRect();
      if (tab.bottom > frame.bottom) list.scrollTop += tab.bottom - frame.bottom;
      if (tab.top < frame.top) list.scrollTop -= frame.top - tab.top;
    }
  }

  list.addEventListener('click', (event) => {
    const next = (event.target as Element).closest<HTMLButtonElement>('[role="tab"]')?.dataset.tab;
    if (next === undefined || (!scrolling && next === selected)) return;
    activate(next, true);
    onSelect(next, event.detail > 0);
  });
  list.addEventListener('keydown', (event) => {
    const ids = [...buttons.keys()];
    const key = event.key;
    const forward = vertical ? 'ArrowDown' : 'ArrowRight';
    const backward = vertical ? 'ArrowUp' : 'ArrowLeft';
    if (!ids.length || event.isComposing || event.altKey || event.ctrlKey || event.metaKey ||
      ![forward, backward, 'Home', 'End'].includes(key)) return;
    const focused = (event.target as HTMLButtonElement).dataset.tab ?? selected;
    const index = ids.indexOf(focused);
    const next = key === 'Home' ? ids[0] : key === 'End' ? ids[ids.length - 1]
      : ids[(index + (key === forward ? 1 : -1) + ids.length) % ids.length];
    event.preventDefault();
    event.stopPropagation();
    if (next === focused) return;
    activate(next, true);
    onSelect(next, false);
  });

  return {
    element,
    body,
    get selected() { return selected; },
    update(tabs, preferred = selected) {
      const nextButtons = new Map<string, HTMLButtonElement>();
      for (const tab of tabs) {
        const button = buttons.get(tab.id) ?? document.createElement('button');
        button.type = 'button';
        button.className = 'fx-toolbar__tab';
        button.id = id + '-' + tab.id;
        button.dataset.tab = tab.id;
        button.setAttribute('role', 'tab');
        button.textContent = tab.label;
        nextButtons.set(tab.id, button);
      }
      for (const [key, button] of buttons) if (!nextButtons.has(key)) button.remove();
      [...nextButtons.values()].forEach((button, index) => {
        if (list.children[index] !== button) list.insertBefore(button, list.children[index] ?? null);
      });
      buttons = nextButtons;
      const next = buttons.has(preferred) ? preferred : tabs[0]?.id ?? '';
      for (const [key, button] of buttons) {
        // Scrolling galleries render all panels; single-body tabs use hidden ARIA targets.
        const bodyId = button.id + '-body';
        button.setAttribute('aria-controls', bodyId);
        let placeholder = element.querySelector<HTMLElement>('[data-tab-body="' + key + '"]');
        if (scrolling || key === next) placeholder?.remove();
        else {
          if (!placeholder) {
            placeholder = document.createElement('div');
            placeholder.dataset.tabBody = key;
            placeholder.setAttribute('role', 'tabpanel');
            placeholder.setAttribute('aria-labelledby', button.id);
            placeholder.hidden = true;
            element.append(placeholder);
          }
          placeholder.id = bodyId;
        }
      }
      for (const placeholder of Array.from(element.querySelectorAll<HTMLElement>(':scope > [data-tab-body]'))) {
        if (!buttons.has(placeholder.dataset.tabBody!)) placeholder.remove();
      }
      activate(next, false);
    },
    select(id) { if (id !== selected && buttons.has(id)) activate(id, false); },
    focus() { activate(selected, true); },
  };
}
