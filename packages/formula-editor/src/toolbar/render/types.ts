import type { ToolbarViewGroup, ToolbarViewItem, ToolbarViewPalette, ToolbarViewSnapshot } from '../types';
import type { MESSAGES } from './messages';

export type Messages = (typeof MESSAGES)[keyof typeof MESSAGES];

export type ViewNode = ToolbarViewItem | ToolbarViewGroup | ToolbarViewPalette;
export type ToolbarSection = ToolbarViewSnapshot['sections'][number];

export interface Control {
  button: HTMLButtonElement;
  panel?: Panel;
  available: boolean;
  label?: string;
  tooltip?: string;
  caption?: string;
  icon?: ToolbarViewItem['icon'];
  activate(): void;
}

export interface Panel {
  element: HTMLDivElement;
  heading: HTMLDivElement;
  items: HTMLDivElement;
  trigger: Control;
  special?: 'presets' | 'symbols' | 'more';
}

export interface RibbonUnit {
  key: string;
  label: string;
  element: HTMLElement;
  kind: 'templates' | 'tools' | 'presets' | 'symbols';
  node?: ViewNode;
}

export interface Buttons {
  buttonFor(key: string, makeAction: (control: Control) => (() => void)): Control;
  updateButton(control: Control, label: string, hint: string, icon: ToolbarViewItem['icon'], caption?: string): void;
  renderItem(item: ToolbarViewItem, key: string): HTMLButtonElement;
}
