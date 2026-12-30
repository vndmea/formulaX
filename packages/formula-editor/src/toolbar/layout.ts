import { builtins, fullLayout, itemKinds, presetLayout, sectionLabels, symbolTabs } from './catalog';
import type {
  ToolbarFrequentOptions, ToolbarGroup, ToolbarItem, ToolbarItemKind, ToolbarItemRef, ToolbarLocale,
  ToolbarOptions, ToolbarPalette, ToolbarSection, ToolbarSymbolPickerView,
} from './types';

type LayoutNode = ToolbarItemRef | ToolbarGroup | ToolbarPalette;
type StaticSection = { id: ToolbarItemKind; label: string; children: readonly LayoutNode[] };
type FrequentSection = { id: 'frequent'; label: string };
type ResolvedSection = StaticSection | FrequentSection;

export interface ResolvedToolbar {
  locale: ToolbarLocale;
  symbolPicker?: ToolbarSymbolPickerView;
  items: ReadonlyMap<string, ToolbarItem>;
  sections: readonly ResolvedSection[];
  staticIds: ReadonlySet<string>;
  frequent?: {
    candidates: ReadonlySet<string>;
    seed: readonly string[];
    limit: number;
    storage?: ToolbarFrequentOptions['storage'];
  };
}

const defaultSeed = ['t.fraction', 't.root', 't.sup', 't.sub', 's.pi', 's.times', 's.le', 'u.undo'];
const namespaced = /^[a-z][a-z0-9-]*(?:\.[a-z][a-z0-9-]*)+$/;

function invalid(at: string, cause: string): never {
  throw new TypeError('toolbar.' + at + ': ' + cause);
}

function requireObject(value: unknown, at: string): void {
  if (!value || typeof value !== 'object' || Array.isArray(value)) invalid(at, 'expected an object');
}

function requireLabel(value: unknown, at: string): void {
  if (typeof value !== 'string' || !value.trim()) invalid(at, 'expected a non-empty label');
}

function validateIcon(icon: unknown, at: string): void {
  if (icon !== undefined && typeof icon !== 'function') invalid(at, 'expected an SVG icon function');
}

function validateTooltip(tooltip: unknown, at: string): void {
  if (tooltip !== undefined && typeof tooltip !== 'string') invalid(at, 'expected a tooltip string');
}

function validateList<T>(value: readonly T[] | undefined, at: string): readonly T[] {
  if (value === undefined) return [];
  if (!Array.isArray(value)) invalid(at, 'expected an array');
  return value;
}

export function resolveToolbar(options: ToolbarOptions): ResolvedToolbar {
  requireObject(options, 'options');
  const preset = options.preset === undefined ? 'standard' : options.preset;
  if (preset !== 'standard' && preset !== 'full') invalid('preset', 'unknown preset ' + String(preset));
  const locale = options.locale === undefined ? 'en' : options.locale;
  if (locale !== 'en' && locale !== 'zh_CN') invalid('locale', 'unknown locale ' + String(locale));
  if (options.render !== undefined && typeof options.render !== 'function') invalid('render', 'expected a renderer function');

  const items = new Map(builtins(locale).map((item) => [item.id, item]));
  const custom = validateList(options.register, 'register').map((item, index) => {
    const at = 'register[' + index + ']';
    requireObject(item, at);
    if (typeof item.id !== 'string' || !namespaced.test(item.id)) invalid(at + '.id', 'invalid extension ID ' + String(item.id));
    if (items.has(item.id)) invalid(at + '.id', 'duplicate action ' + item.id);
    if (!itemKinds.includes(item.kind)) invalid(at + '.kind', 'unknown item kind for ' + item.id);
    requireLabel(item.label, at + '.label (' + item.id + ')');
    validateTooltip(item.tooltip, at + '.tooltip (' + item.id + ')');
    validateIcon(item.icon, at + '.icon (' + item.id + ')');
    if (typeof item.run !== 'function') invalid(at + '.run', 'expected an action for ' + item.id);
    if (item.enabled !== undefined && typeof item.enabled !== 'function') invalid(at + '.enabled', 'expected a predicate for ' + item.id);
    const copy = { ...item };
    items.set(item.id, copy);
    return copy;
  });

  function requireKnown(id: string, at: string): void {
    if (typeof id !== 'string' || !items.has(id)) invalid(at, 'unknown action ' + String(id));
  }

  if (options.overrides !== undefined) {
    requireObject(options.overrides, 'overrides');
    for (const [id, override] of Object.entries(options.overrides)) {
      const at = 'overrides[' + id + ']';
      requireKnown(id, at);
      requireObject(override, at);
      for (const field of Object.keys(override)) {
        if (field !== 'label' && field !== 'tooltip' && field !== 'icon') invalid(at, 'cannot override ' + field);
      }
      const item = items.get(id)!;
      const next = { ...item };
      if (override.label !== undefined) {
        requireLabel(override.label, at + '.label');
        next.label = override.label;
      }
      validateTooltip(override.tooltip, at + '.tooltip');
      validateIcon(override.icon, at + '.icon');
      if (override.tooltip !== undefined) next.tooltip = override.tooltip;
      if (override.icon !== undefined) next.icon = override.icon;
      items.set(id, next);
    }
  }

  const excluded = new Set(validateList(options.exclude, 'exclude').map((id, index) => {
    requireKnown(id, 'exclude[' + index + ']');
    return id;
  }));
  const seenSections = new Set<string>();
  const seenActions = new Set<string>();
  const seenContainers = new Set<string>();
  const staticIds = new Set<string>();
  const defaults = presetLayout(preset, locale, custom);
  const layout = options.layout === undefined ? fullLayout(locale, custom) : validateList(options.layout, 'layout');
  const sections: ResolvedSection[] = [];
  let frequentSection: Extract<ToolbarSection, { id: 'frequent' }> | undefined;

  function walk(node: LayoutNode, at: string, depth: 'section' | 'palette' | 'group'): LayoutNode | undefined {
    requireObject(node, at);
    if (node.type === 'item') {
      requireKnown(node.id, at + '.id');
      if (seenActions.has(node.id)) invalid(at, 'duplicate static action ' + node.id);
      seenActions.add(node.id);
      if (excluded.has(node.id)) return;
      staticIds.add(node.id);
      return { type: 'item', id: node.id };
    }
    if (depth === 'group' || (node.type !== 'group' && (node.type !== 'palette' || depth !== 'section'))) {
      invalid(at, 'unexpected layout node ' + String(node.type));
    }
    if (typeof node.id !== 'string' || !node.id.trim()) invalid(at + '.id', 'expected a non-empty layout ID');
    if (seenContainers.has(node.id)) invalid(at, 'duplicate group or palette ' + node.id);
    seenContainers.add(node.id);
    if (node.type === 'palette' || node.label !== undefined) requireLabel(node.label, at + '.label (' + node.id + ')');
    if (!Array.isArray(node.children)) invalid(at + '.children', 'expected an array for ' + node.id);

    if (node.type === 'group') {
      const children = node.children.flatMap((child, index) => {
        const item = walk(child, at + '.children[' + index + ']', 'group');
        return item && item.type === 'item' ? [item] : [];
      });
      return children.length ? { type: 'group', id: node.id, label: node.label, children } : undefined;
    }
    validateIcon(node.icon, at + '.icon (' + node.id + ')');
    validateTooltip(node.tooltip, at + '.tooltip (' + node.id + ')');
    const children = node.children.flatMap<ToolbarItemRef | ToolbarGroup>((child, index) => {
      const item = walk(child, at + '.children[' + index + ']', 'palette');
      return item && item.type !== 'palette' ? [item] : [];
    });
    return children.length
      ? { type: 'palette', id: node.id, label: node.label, tooltip: node.tooltip, icon: node.icon, children }
      : undefined;
  }

  for (const [index, section] of layout.entries()) {
    const at = 'layout[' + index + ']';
    requireObject(section, at);
    if (section.id !== 'frequent' && !itemKinds.includes(section.id)) invalid(at + '.id', 'unknown section ' + String(section.id));
    if (seenSections.has(section.id)) invalid(at, 'duplicate section ' + section.id);
    seenSections.add(section.id);
    if (section.label !== undefined) requireLabel(section.label, at + '.label');
    const label = section.label ?? sectionLabels[section.id][locale === 'en' ? 0 : 1];
    if (section.id === 'frequent') {
      if ('children' in section) invalid(at + '.children', 'frequent uses ids and kinds');
      frequentSection = section;
      sections.push({ id: 'frequent', label });
      continue;
    }
    if ('ids' in section || 'kinds' in section) invalid(at, 'only frequent accepts ids and kinds');

    const presetSection = defaults.find((entry) => entry.id === section.id);
    const source = section.children === undefined && presetSection && 'children' in presetSection
      ? presetSection.children ?? []
      : validateList(section.children, at + '.children');
    const children = source.flatMap((child, index) => {
      const item = walk(child, at + '.children[' + index + ']', 'section');
      return item ? [item] : [];
    });
    if (children.length) sections.push({ id: section.id, label, children });
  }

  const frequent = options.frequent;
  if (frequent !== undefined) requireObject(frequent, 'frequent');
  const limit = frequent?.maxItems === undefined ? 8 : frequent.maxItems;
  if (!Number.isInteger(limit) || limit < 1 || limit > 50) invalid('frequent.maxItems', 'expected an integer between 1 and 50');
  const storage = frequent?.storage;
  if (storage !== undefined) {
    requireObject(storage, 'frequent.storage');
    if (typeof storage.load !== 'function' || typeof storage.save !== 'function') {
      invalid('frequent.storage', 'expected load and save functions');
    }
  }
  const seed = frequent?.seed === undefined ? defaultSeed : validateList(frequent.seed, 'frequent.seed');
  const seenSeed = new Set<string>();
  for (const [index, id] of seed.entries()) {
    requireKnown(id, 'frequent.seed[' + index + ']');
    if (seenSeed.has(id)) invalid('frequent.seed[' + index + ']', 'duplicate seed ' + id);
    seenSeed.add(id);
  }
  const quickIds = [
    's.times', 's.div', 's.pm', 's.cdot', 's.le', 's.ge',
    's.neq', 's.approx', 's.infty', 's.pi', 's.alpha', 's.rightarrow',
    's.beta', 's.gamma', 's.delta', 's.theta', 's.lambda', 's.omega',
    's.partial', 's.nabla', 's.mp', 's.equiv', 's.propto', 's.leftarrow',
    's.in', 's.notin', 's.subseteq', 's.supseteq', 's.cup', 's.cap',
    's.emptyset', 's.forall', 's.exists', 's.neg', 's.land', 's.lor',
  ];
  const symbolPicker = options.layout === undefined ? Object.freeze({
    quickIds: Object.freeze(quickIds.map((id) => staticIds.has(id) ? id : null)),
    tabs: Object.freeze(symbolTabs(locale, custom)
      .map((tab) => Object.freeze({ ...tab, ids: Object.freeze(tab.ids.filter((id) => staticIds.has(id))) }))
      .filter((tab) => tab.ids.length)),
  }) : undefined;
  if (!frequentSection) return { locale, items, sections, staticIds, symbolPicker };

  const ids = frequentSection.ids === undefined ? [...staticIds] : validateList(frequentSection.ids, 'layout.frequent.ids');
  const kinds = frequentSection.kinds === undefined ? itemKinds : validateList(frequentSection.kinds, 'layout.frequent.kinds');
  for (const [index, kind] of kinds.entries()) {
    if (!itemKinds.includes(kind)) invalid('layout.frequent.kinds[' + index + ']', 'unknown item kind ' + String(kind));
  }
  const candidates = new Set<string>();
  for (const [index, id] of ids.entries()) {
    requireKnown(id, 'layout.frequent.ids[' + index + ']');
    if (!excluded.has(id) && kinds.includes(items.get(id)!.kind)) candidates.add(id);
  }
  return {
    locale, items, sections, staticIds,
    frequent: { candidates, seed: seed.filter((id) => candidates.has(id)), limit, storage },
  };
}
