import type { FormulaEditorLayoutOptions, FormulaEditorOptions } from './types';

interface ResolvedLayout {
  displayMode: boolean;
  toolbarVisible: boolean;
  toolbarPosition: 'top' | 'bottom';
  className?: string;
}

export function validateLayout(layout?: FormulaEditorLayoutOptions): ResolvedLayout {
  if (layout === undefined) {
    return { toolbarVisible: true, toolbarPosition: 'top', displayMode: true };
  }
  if (!layout || typeof layout !== 'object') {
    throw new TypeError('formula editor layout options must be an object.');
  }
  const toolbar = layout.toolbar === undefined ? {} : layout.toolbar;
  if (!toolbar || typeof toolbar !== 'object') {
    throw new TypeError('formula editor toolbar layout options must be an object.');
  }
  const position = toolbar.position === undefined ? 'top' : toolbar.position;
  if (position !== 'top' && position !== 'bottom') {
    throw new TypeError(
      `formula editor toolbar position must be "top" or "bottom", received ${JSON.stringify(String(position))}.`,
    );
  }
  const visible = toolbar.visible === undefined ? true : toolbar.visible;
  if (typeof visible !== 'boolean') {
    throw new TypeError('formula editor toolbar visible flag must be a boolean.');
  }
  if (layout.className !== undefined && typeof layout.className !== 'string') {
    throw new TypeError('formula editor layout className must be a string.');
  }
  if (layout.displayMode !== undefined && typeof layout.displayMode !== 'boolean') {
    throw new TypeError('formula editor layout displayMode must be a boolean.');
  }
  return {
    toolbarVisible: visible, toolbarPosition: position, className: layout.className,
    displayMode: layout.displayMode ?? true,
  };
}

export function validatePlugins(
  plugins: FormulaEditorOptions['plugins'],
  document: Document,
): NonNullable<FormulaEditorOptions['plugins']> {
  if (plugins === undefined) {
    return [];
  }
  if (!Array.isArray(plugins)) {
    throw new TypeError('formula editor plugins must be an array.');
  }
  const seenPluginIds = new Set<string>();
  for (const plugin of plugins) {
    if (!plugin || typeof plugin !== 'object') {
      throw new TypeError('each formula editor plugin must be an object.');
    }
    if (typeof plugin.id !== 'string' || plugin.id.length === 0) {
      throw new TypeError('each formula editor plugin requires a non-empty string id.');
    }
    if (seenPluginIds.has(plugin.id)) {
      throw new TypeError(`duplicate formula editor plugin id: ${plugin.id}.`);
    }
    seenPluginIds.add(plugin.id);
    if ('mount' in plugin) {
      if ('actions' in plugin || typeof plugin.mount !== 'function') {
        throw new TypeError('plugin ' + plugin.id + ' requires either mount or actions.');
      }
      const slot = plugin.slot;
      if (slot !== undefined && slot !== 'top' && slot !== 'bottom') {
        const ElementClass = document.defaultView?.HTMLElement ?? globalThis.HTMLElement;
        if (!ElementClass || !(slot instanceof ElementClass) || !slot.isConnected || slot.ownerDocument !== document) {
          throw new TypeError('plugin ' + plugin.id + ' slot requires a connected HTMLElement in the editor document.');
        }
      }
      continue;
    }
    if (!Array.isArray(plugin.actions)) {
      throw new TypeError(`plugin ${plugin.id} requires an actions array.`);
    }
    const seenActionIds = new Set<string>();
    for (const action of plugin.actions) {
      if (!action || typeof action !== 'object') {
        throw new TypeError(`each action of plugin ${plugin.id} must be an object.`);
      }
      if (typeof action.id !== 'string' || action.id.length === 0) {
        throw new TypeError(`each action of plugin ${plugin.id} requires a non-empty string id.`);
      }
      if (seenActionIds.has(action.id)) {
        throw new TypeError(`duplicate action id "${action.id}" in plugin "${plugin.id}".`);
      }
      seenActionIds.add(action.id);
      if (typeof action.label !== 'string' || action.label.trim().length === 0) {
        throw new TypeError(`action ${plugin.id}.${action.id} requires a non-empty string label.`);
      }
      if (typeof action.run !== 'function') {
        throw new TypeError(`action ${plugin.id}.${action.id} requires a run function.`);
      }
    }
  }
  return plugins;
}
