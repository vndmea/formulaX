import type { FormulaDisplay } from '../numbering/types';
import { isValidId } from './html';
import { ignoreRejectedPromise } from './sync';

const alphabet = '0123456789abcdefghijklmnopqrstuvwxyz';
const prefix = 'fx_';
const maxWidth = 128 - prefix.length;
const activeGenerators = new WeakSet<GenerateId>();

export interface IdContext {
  readonly display: FormulaDisplay;
  readonly existingIds: ReadonlySet<string>;
}

export type GenerateId = (context: IdContext) => string;

export interface IdInput {
  readonly display: FormulaDisplay;
  readonly id?: unknown;
}

export interface IdOptions {
  readonly reservedIds?: Iterable<string>;
  readonly generateId?: GenerateId;
}

export interface PastePlan {
  readonly formulaIds: readonly string[];
  readonly referenceTargets: readonly (string | undefined)[];
}

function randomCandidate(width: number): string {
  return Array.from({ length: width }, () => alphabet[Math.floor(Math.random() * alphabet.length)]).join('');
}

function nextCandidate(value: string): string {
  const digits = Array.from(value);
  for (let index = digits.length - 1; index >= 0; index -= 1) {
    const next = alphabet.indexOf(digits[index]!) + 1;
    digits[index] = alphabet[next % alphabet.length]!;
    if (next < alphabet.length) break;
  }
  return digits.join('');
}

function defaultId(existing: ReadonlySet<string>): string {
  for (let width = 4; width <= maxWidth; width += 1) {
    let sampled = '';
    for (let attempt = 0; attempt < 16; attempt += 1) {
      sampled = randomCandidate(width);
      if (!existing.has(prefix + sampled)) return prefix + sampled;
    }
    // Complete one traversal before increasing the width. The random start
    // avoids bias toward IDs at the beginning of a nearly exhausted space.
    let candidate = nextCandidate(sampled);
    while (candidate !== sampled) {
      if (!existing.has(prefix + candidate)) return prefix + candidate;
      candidate = nextCandidate(candidate);
    }
  }
  throw new RangeError('[formulax] No formula ID is available.');
}

export function createId(context: IdContext, generateId?: GenerateId): string {
  const { display, existingIds } = context;
  if (typeof generateId === 'function' && !activeGenerators.has(generateId)) {
    activeGenerators.add(generateId);
    try {
      const id = generateId(Object.freeze({ display, existingIds: new Set(existingIds) }));
      ignoreRejectedPromise(id);
      if (isValidId(id) && !existingIds.has(id)) return id;
    } catch {
      // A custom ID is optional. Always keep the built-in allocator available.
    } finally {
      activeGenerators.delete(generateId);
    }
  }
  return defaultId(existingIds);
}

function allocator(formulas: readonly IdInput[], targets: readonly unknown[], options: IdOptions) {
  const reserved = new Set([...(options.reservedIds ?? []), ...formulas.map(({ id }) => id), ...targets].filter(isValidId));
  return (display: FormulaDisplay): string => {
    const id = createId({ display, existingIds: reserved }, options.generateId);
    reserved.add(id);
    return id;
  };
}

export function normalizeIds(
  formulas: readonly IdInput[], targets: readonly unknown[], options: IdOptions = {},
): readonly string[] {
  const allocate = allocator(formulas, targets, options);
  const retained = new Set<string>();
  return formulas.map(({ id, display }) => {
    if (!isValidId(id) || retained.has(id)) return allocate(display);
    retained.add(id);
    return id;
  });
}

export function planPaste(
  formulas: readonly IdInput[], targets: readonly unknown[], options: IdOptions = {},
): PastePlan {
  const allocate = allocator(formulas, targets, options);
  const remapped = new Map<string, string | null>();
  const copies = formulas.map(({ id, display }) => {
    const fresh = allocate(display);
    if (isValidId(id)) remapped.set(id, remapped.has(id) ? null : fresh);
    return fresh;
  });
  return {
    formulaIds: copies,
    referenceTargets: targets.map((target) => isValidId(target) ? remapped.get(target) ?? target : undefined),
  };
}
