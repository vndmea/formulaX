import type { ToolbarViewItem } from '../types';
import type { Buttons, Control } from './types';

const instanceCounts = new WeakMap<Document, number>();

export function instanceId(document: Document): string {
  let next = instanceCounts.get(document) ?? 0;
  do {
    next += 1;
  } while (document.getElementById('fx-toolbar-' + next));
  instanceCounts.set(document, next);
  return 'fx-toolbar-' + next;
}

export function orderChildren(parent: HTMLElement, expected: readonly HTMLElement[]): void {
  const kept = new Set(expected);
  for (const child of Array.from(parent.children)) {
    if (!kept.has(child as HTMLElement)) child.remove();
  }
  expected.forEach((child, index) => {
    if (parent.children[index] !== child) parent.insertBefore(child, parent.children[index] ?? null);
  });
}

export function createButtons(
  document: Document,
  controls: Map<string, Control>,
  byButton: WeakMap<Element, Control>,
  runItem: (id: string, control: Control) => void,
): Buttons {
  function buttonFor(key: string, makeAction: (control: Control) => (() => void)): Control {
    const existing = controls.get(key);
    if (existing) return existing;
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'fx-toolbar__button';
    button.tabIndex = -1;
    const control: Control = { button, available: true, activate: () => {} };
    control.activate = makeAction(control);
    controls.set(key, control);
    byButton.set(button, control);

    return control;
  }

  function updateButton(
    control: Control,
    label: string,
    hint: string,
    icon: ToolbarViewItem['icon'],
    caption?: string,
  ): void {
    if (control.label === label && control.tooltip === hint && control.icon === icon && control.caption === caption) return;
    control.caption = caption;
    control.label = label;
    control.tooltip = hint;
    control.icon = icon;
    control.button.setAttribute('aria-label', label);
    if (hint) control.button.title = hint;
    else control.button.removeAttribute('title');
    const children: Node[] = [];
    if (icon) {
      const image = icon(document);
      image.setAttribute('aria-hidden', 'true');
      image.setAttribute('focusable', 'false');
      children.push(image);
    }
    const colorItem = control.button.dataset.fxToolbarItem?.startsWith('u.') &&
      ['black', 'red', 'blue', 'green', 'orange', 'purple'].includes(control.button.dataset.fxToolbarItem.slice(2));
    if (!icon || colorItem || caption !== undefined) {
      const text = document.createElement('span');
      text.className = 'fx-toolbar__button-label';
      text.textContent = caption ?? label;
      children.push(text);
    }
    if (caption !== undefined && control.button.dataset.fxToolbarSpecial !== 'more') {
      const chevron = document.createElement('span');
      chevron.setAttribute('aria-hidden', 'true');
      chevron.className = 'fx-toolbar__chevron';
      children.push(chevron);
    }
    control.button.replaceChildren(...children);
  }

  function renderItem(item: ToolbarViewItem, key: string): HTMLButtonElement {
    const control = buttonFor(key, (record) => () => runItem(item.id, record));
    control.button.dataset.fxToolbarItem = item.id;
    control.available = !item.disabled && !item.busy;
    control.button.setAttribute('aria-disabled', String(!control.available));
    control.button.setAttribute('aria-busy', String(item.busy));
    updateButton(control, item.label, item.tooltip ?? item.label, item.icon);
    return control.button;
  }

  return { buttonFor, updateButton, renderItem };
}
