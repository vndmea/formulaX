import type { FormulaData, HostMeta } from './codec-types';
export type { FormulaData, HostMeta } from './codec-types';
import { decodeHtml as decodeStandard, encodeHtml as encodeStandard, isValidId } from './html';
import type { HostRecord, AttributeReader, FormulaHtml } from './html';
import { ignoreRejectedPromise } from './sync';

export interface HostEnvelope {
  readonly version: 1;
  readonly format: string;
  readonly formula: FormulaData;
  readonly meta?: HostMeta;
}

export interface HostCodecOptions {
  readonly metadata?: Readonly<Record<string, readonly string[]>>;
  readonly formats?: readonly string[];
  readonly writeAttributes?: (record: Readonly<HostRecord>) => HostMeta | undefined;
  readonly readAttributes?: (wire: HostMeta, formula: Readonly<FormulaData>) => HostMeta | undefined;
  readonly serialize?: (record: Readonly<HostRecord>) =>
    { readonly format: string; readonly meta?: HostMeta } | undefined;
  readonly deserialize?: (payload: Readonly<HostEnvelope>) => HostMeta | undefined;
}

export interface HostCodec {
  encodeHtml(record: HostRecord): FormulaHtml;
  decodeHtml(tag: string, attrs: AttributeReader): HostRecord | null;
  serialize(record: HostRecord): HostEnvelope;
  deserialize(payload: unknown): HostRecord | null;
}

const defaultFormat = 'formulax';
const prefix = 'data-fx-ext-';
const metaKey = /^[a-z][a-z0-9-]{0,31}$/u;
const token = /^[A-Za-z][A-Za-z0-9_-]{0,63}$/u;
const blockedKeys = new Set(['__proto__', 'prototype', 'constructor']);

function isToken(value: unknown): value is string {
  return typeof value === 'string' && token.test(value) && !blockedKeys.has(value);
}

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  if (typeof value !== 'object' || value === null) return false;
  const prototype: unknown = Object.getPrototypeOf(value);
  // Realm differences are normal for iframe and clipboard consumers.
  return prototype === null || Object.getPrototypeOf(prototype) === null;
}

function ownValue(object: unknown, key: PropertyKey): unknown {
  if (typeof object !== 'object' || object === null) return undefined;
  const descriptor = Object.getOwnPropertyDescriptor(object, key);
  return descriptor && 'value' in descriptor ? descriptor.value : undefined;
}

function option<T>(options: HostCodecOptions, key: keyof HostCodecOptions): T | undefined {
  return ownValue(options, key) as T | undefined;
}

function freezeMeta(entries: [string, string][]): HostMeta | undefined {
  return entries.length ? Object.freeze(Object.fromEntries(entries)) : undefined;
}

function recordWithMeta(core: FormulaData, meta: HostMeta | undefined): HostRecord {
  return meta ? { ...core, meta } : core;
}

function dataOf(record: HostRecord): FormulaData {
  const { latex, display, id, numbered } = record;
  return Object.freeze({
    latex, display,
    ...(isValidId(id) ? { id } : {}),
    ...(typeof numbered === 'boolean' ? { numbered } : {}),
  });
}

function readData(value: unknown): FormulaData | null {
  if (!isPlainRecord(value)) return null;
  const latex = ownValue(value, 'latex');
  const display = ownValue(value, 'display');
  const id = ownValue(value, 'id');
  const numbered = ownValue(value, 'numbered');
  if (typeof latex !== 'string' || (display !== 'inline' && display !== 'block')) return null;
  if ((id !== undefined && !isValidId(id)) || (numbered !== undefined && typeof numbered !== 'boolean')) return null;
  return dataOf({ latex, display, id, numbered });
}

function enumNames(value: unknown, limit: number): string[] {
  if (!Array.isArray(value)) return [];
  const names: string[] = [];
  for (let index = 0; index < Math.min(value.length, limit); index += 1) {
    const name = ownValue(value, index);
    if (isToken(name)) names.push(name);
  }
  return names;
}

export function createHostCodec(options: HostCodecOptions = {}): HostCodec {
  const declared = option<HostCodecOptions['metadata']>(options, 'metadata');
  const schema = new Map<string, ReadonlySet<string>>();
  if (isPlainRecord(declared)) {
    for (const key of Object.keys(declared)) {
      if (schema.size === 16) break;
      if (!metaKey.test(key) || blockedKeys.has(key)) continue;
      const values = enumNames(ownValue(declared, key), 32);
      if (values.length) schema.set(key, new Set(values));
    }
  }
  const formats = new Set([defaultFormat, ...enumNames(option(options, 'formats'), 15).filter((name) => name !== defaultFormat)]);
  const writeAttributes = option<HostCodecOptions['writeAttributes']>(options, 'writeAttributes');
  const readAttributes = option<HostCodecOptions['readAttributes']>(options, 'readAttributes');
  const serialize = option<HostCodecOptions['serialize']>(options, 'serialize');
  const deserialize = option<HostCodecOptions['deserialize']>(options, 'deserialize');
  let inHook = false;

  function call<T>(callback: () => T): T | undefined {
    if (inHook) return undefined;
    inHook = true;
    try {
      return callback();
    } catch {
      return undefined;
    } finally {
      inHook = false;
    }
  }

  function readMeta(value: unknown, strict = false): HostMeta | undefined {
    if (!isPlainRecord(value)) {
      ignoreRejectedPromise(value);
      return undefined;
    }
    const result: [string, string][] = [];
    for (const key of Object.keys(value)) {
      const entry = ownValue(value, key);
      if (typeof entry === 'string' && schema.get(key)?.has(entry)) result.push([key, entry]);
      else if (strict) return undefined;
    }
    return freezeMeta(result);
  }

  function snapshot(record: HostRecord): Readonly<HostRecord> {
    return Object.freeze(recordWithMeta(dataOf(record), readMeta(record.meta)));
  }

  return Object.freeze({
    encodeHtml(record: HostRecord): FormulaHtml {
      const core = encodeStandard(record);
      const input = snapshot(record);
      const meta = typeof writeAttributes === 'function'
        ? call(() => readMeta(writeAttributes(input), true))
        : input.meta;
      if (!meta) return core;
      const attributes = { ...core.attributes };
      for (const [key, value] of Object.entries(meta)) attributes[prefix + key] = value;
      return { ...core, attributes };
    },
    decodeHtml(tag: string, attrs: AttributeReader): HostRecord | null {
      const formula = decodeStandard(tag, attrs);
      if (!formula) return null;
      const entries: [string, string][] = [];
      for (const [key, values] of schema) {
        const value = attrs.get(prefix + key);
        if (typeof value === 'string' && values.has(value)) entries.push([key, value]);
      }
      const wire = freezeMeta(entries);
      const meta = typeof readAttributes === 'function'
        ? call(() => readMeta(readAttributes(wire ?? Object.freeze({}), dataOf(formula)), true))
        : wire;
      return recordWithMeta(formula, meta);
    },
    serialize(record: HostRecord): HostEnvelope {
      const formula = dataOf(record);
      const input = snapshot(record);
      if (typeof serialize !== 'function' || inHook) {
        return { version: 1, format: defaultFormat, formula, ...(input.meta ? { meta: input.meta } : {}) };
      }
      return call(() => {
        const result = serialize(input);
        if (result === undefined) {
          return { version: 1 as const, format: defaultFormat, formula, ...(input.meta ? { meta: input.meta } : {}) };
        }
        if (!isPlainRecord(result)) {
          ignoreRejectedPromise(result);
          return undefined;
        }
        const format = ownValue(result, 'format');
        if (typeof format !== 'string' || !formats.has(format)) return undefined;
        const extra = ownValue(result, 'meta');
        const meta = readMeta(extra, true);
        if (extra !== undefined && !meta && (!isPlainRecord(extra) || Object.keys(extra).length !== 0)) return undefined;
        return { version: 1 as const, format, formula, ...(meta ? { meta } : {}) };
      }) ?? { version: 1, format: defaultFormat, formula };
    },
    deserialize(payload: unknown): HostRecord | null {
      try {
        if (!isPlainRecord(payload) || ownValue(payload, 'version') !== 1) return null;
        const format = ownValue(payload, 'format');
        if (typeof format !== 'string' || !formats.has(format)) return null;
        const formula = readData(ownValue(payload, 'formula'));
        if (!formula) return null;
        const wire = readMeta(ownValue(payload, 'meta'));
        const meta = typeof deserialize === 'function'
          ? call(() => readMeta(deserialize(Object.freeze({
            version: 1, format, formula, ...(wire ? { meta: wire } : {}),
          })), true))
          : wire;
        return recordWithMeta(formula, meta);
      } catch {
        return null;
      }
    },
  });
}
