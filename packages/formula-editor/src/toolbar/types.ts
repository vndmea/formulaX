import type { FormulaEditorMountedCommands, FormulaEditorPluginSlot, FormulaEditorPluginState } from '../browser';
import type { FormulaDiagnostic } from '../kernel/types';

export type ToolbarSectionId = 'frequent' | 'templates' | 'symbols' | 'tools';
export type ToolbarItemKind = Exclude<ToolbarSectionId, 'frequent'>;
export type ToolbarLocale = 'zh_CN' | 'en';
export type ToolbarPreset = 'standard' | 'full';
export type ToolbarIcon = (document: Document) => SVGSVGElement;
export type ToolbarActionResult =
  | { status: 'applied' }
  | { status: 'noop' }
  | { status: 'rejected'; diagnostics?: readonly FormulaDiagnostic[] };
export type ToolbarInvokeResult =
  | ToolbarActionResult
  | { status: 'unavailable' | 'failed' };

export interface ToolbarItem {
  id: string;
  kind: ToolbarItemKind;
  label: string;
  tooltip?: string;
  icon?: ToolbarIcon;
  enabled?: (state: FormulaEditorPluginState) => boolean;
  run(ctx: ToolbarActionContext): ToolbarActionResult | Promise<ToolbarActionResult>;
}

export interface ToolbarActionContext {
  readonly commands: FormulaEditorMountedCommands;
  readonly signal: AbortSignal;
  getState(): FormulaEditorPluginState;
}

export type ToolbarItemRef = { type: 'item'; id: string };
export type ToolbarGroup = { type: 'group'; id: string; label?: string; children: readonly ToolbarItemRef[] };
export type ToolbarPalette = {
  type: 'palette'; id: string; label: string; tooltip?: string; icon?: ToolbarIcon;
  children: readonly (ToolbarItemRef | ToolbarGroup)[];
};
export type ToolbarSection =
  | { id: ToolbarItemKind; label?: string; children?: readonly (ToolbarItemRef | ToolbarGroup | ToolbarPalette)[] }
  | { id: 'frequent'; label?: string; ids?: readonly string[]; kinds?: readonly ToolbarItemKind[] };

export interface ToolbarUsageEntry { id: string; count: number; lastUsed: number }
export interface ToolbarUsageSnapshot { version: 1; entries: readonly ToolbarUsageEntry[] }
export interface ToolbarUsageStorage {
  load(): unknown | Promise<unknown>;
  save(snapshot: ToolbarUsageSnapshot): void | Promise<void>;
}
export interface ToolbarFrequentOptions {
  maxItems?: number;
  seed?: readonly string[];
  storage?: ToolbarUsageStorage;
}
export interface ToolbarFormulaPreset {
  readonly id: string;
  readonly name: string;
  readonly latex: string;
}
export interface ToolbarPresetSnapshot {
  readonly version: 1;
  readonly entries: readonly ToolbarFormulaPreset[];
}
export interface ToolbarPresetStorage {
  load(signal: AbortSignal): unknown | Promise<unknown>;
  save(snapshot: ToolbarPresetSnapshot): void | Promise<void>;
}
export interface ToolbarApiPresetStorageOptions {
  readonly url: string | URL;
  readonly request?: typeof fetch;
}
export interface ToolbarFormulaPresetOptions {
  readonly storage?: ToolbarPresetStorage;
}
export type ToolbarPresetPersistenceState =
  | { readonly phase: 'loading' | 'ready' | 'saving' }
  | { readonly phase: 'error'; readonly operation: 'load' | 'save' };
export interface ToolbarPresetViewSnapshot {
  readonly entries: readonly ToolbarFormulaPreset[];
  readonly persistence: ToolbarPresetPersistenceState;
  readonly canInsert: boolean;
  readonly canCapture: boolean;
}
export interface ToolbarPresetDraft {
  readonly name: string;
  readonly latex: string;
}
export type ToolbarPresetMutation =
  | { readonly type: 'add'; readonly draft: ToolbarPresetDraft }
  | { readonly type: 'edit'; readonly id: string; readonly draft: ToolbarPresetDraft }
  | { readonly type: 'delete'; readonly id: string }
  | { readonly type: 'restore-defaults' };
export type ToolbarPresetMutationResult =
  | { readonly status: 'saved' | 'unavailable' | 'failed' | 'conflict' }
  | { readonly status: 'invalid'; readonly field: 'name' | 'latex';
      readonly diagnostics?: readonly FormulaDiagnostic[] };
export interface ToolbarPresetController {
  getSnapshot(): ToolbarPresetViewSnapshot;
  subscribe(listener: (snapshot: ToolbarPresetViewSnapshot) => void): () => void;
  load(): Promise<void>;
  captureCurrent(): string | null;
  insert(id: string): Promise<ToolbarInvokeResult>;
  mutate(mutation: ToolbarPresetMutation): Promise<ToolbarPresetMutationResult>;
}
export type ToolbarSymbolTabId =
  | 'basic' | 'greek' | 'operations' | 'relations' | 'sets' | 'arrows' | 'misc' | 'custom';
export interface ToolbarSymbolTab {
  readonly id: ToolbarSymbolTabId;
  readonly label: string;
  readonly ids: readonly string[];
}
export interface ToolbarSymbolPickerView {
  /** Quick symbols in blocks of twelve. A null entry leaves its slot empty. */
  readonly quickIds: readonly (string | null)[];
  readonly tabs: readonly ToolbarSymbolTab[];
}

export interface ToolbarOptions {
  preset?: ToolbarPreset;
  layout?: readonly ToolbarSection[];
  exclude?: readonly string[];
  overrides?: Readonly<Record<string, { label?: string; tooltip?: string; icon?: ToolbarIcon }>>;
  register?: readonly ToolbarItem[];
  frequent?: ToolbarFrequentOptions;
  locale?: ToolbarLocale;
  slot?: FormulaEditorPluginSlot;
  render?: ToolbarRenderer;
  presets?: false | ToolbarFormulaPresetOptions;
}
export interface ToolbarUsage {
  reset(): void;
  dispose(): void;
}

export type ToolbarViewItem = Pick<ToolbarItem, 'id' | 'kind' | 'label' | 'tooltip' | 'icon'> & {
  readonly disabled: boolean;
  readonly busy: boolean;
};
export type ToolbarViewGroup = Omit<ToolbarGroup, 'children'> & {
  readonly children: readonly ToolbarViewItem[];
};
export type ToolbarViewPalette = Omit<ToolbarPalette, 'children'> & {
  readonly children: readonly (ToolbarViewItem | ToolbarViewGroup)[];
};
export interface ToolbarViewSnapshot {
  readonly symbolPicker?: ToolbarSymbolPickerView;
  readonly sections: readonly {
    readonly id: ToolbarSectionId;
    readonly label: string;
    readonly children: readonly (ToolbarViewItem | ToolbarViewGroup | ToolbarViewPalette)[];
  }[];
}
export interface ToolbarRendererContext {
  readonly presets?: ToolbarPresetController;
  readonly container: HTMLElement;
  readonly signal: AbortSignal;
  getSnapshot(): ToolbarViewSnapshot;
  subscribe(listener: (snapshot: ToolbarViewSnapshot) => void): () => void;
  invoke(id: string): Promise<ToolbarInvokeResult>;
  resetFrequent(): void;
  focusEditor(): void;
}
export type ToolbarRenderer = (context: ToolbarRendererContext) => () => void;
