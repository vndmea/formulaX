type Tab = { readonly id: string; readonly label: string };

export interface ToolbarTabs {
  readonly element: HTMLDivElement;
  readonly body: HTMLDivElement;
  readonly selected: string;
  update(tabs: readonly Tab[], preferred?: string): void;
  focus(): void;
}

export function createToolbarTabs(
  document: Document,
  id: string,
  name: string,
  vertical: boolean,
  onSelect: (id: string) => void,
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
  body.setAttribute('role', 'tabpanel');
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
    body.id = current.id + '-body';
    body.setAttribute('aria-labelledby', current.id);
    if (moveFocus) {
      current.focus({ preventScroll: true });
      current.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
    }
  }

  list.addEventListener('click', (event) => {
    const next = (event.target as Element).closest<HTMLButtonElement>('[role="tab"]')?.dataset.tab;
    if (next === undefined || next === selected) return;
    activate(next, true);
    onSelect(next);
  });
  list.addEventListener('keydown', (event) => {
    const ids = [...buttons.keys()];
    const key = event.key;
    const forward = vertical ? 'ArrowDown' : 'ArrowRight';
    const backward = vertical ? 'ArrowUp' : 'ArrowLeft';
    if (!ids.length || event.isComposing || event.altKey || event.ctrlKey || event.metaKey ||
      ![forward, backward, 'Home', 'End'].includes(key)) return;
    const index = ids.indexOf(selected);
    const next = key === 'Home' ? ids[0] : key === 'End' ? ids[ids.length - 1]
      : ids[(index + (key === forward ? 1 : -1) + ids.length) % ids.length];
    event.preventDefault();
    event.stopPropagation();
    if (next === selected) return;
    activate(next, true);
    onSelect(next);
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
        // Only the active body is rendered. Inactive tab targets stay hidden.
        const bodyId = button.id + '-body';
        button.setAttribute('aria-controls', bodyId);
        let placeholder = element.querySelector<HTMLElement>('[data-tab-body="' + key + '"]');
        if (key === next) placeholder?.remove();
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
    focus() { activate(selected, true); },
  };
}
