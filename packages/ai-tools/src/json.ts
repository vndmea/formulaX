import { Buffer } from 'node:buffer';

const decoder = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true });

export function parseJson(bytes: Uint8Array): unknown {
  return JSON.parse(decoder.decode(bytes)) as unknown;
}

// Count escaping and structural punctuation before allocating the full JSON response.
export function fitsJson(value: unknown, maximum: number): boolean {
  let remaining = maximum;
  function fits(item: unknown): boolean {
    if (remaining < 0) return false;
    if (typeof item === 'string' && Buffer.byteLength(item) > remaining) return false;
    if (item === null || typeof item !== 'object') {
      const encoded = JSON.stringify(item);
      if (encoded === undefined) return false;
      remaining -= Buffer.byteLength(encoded);
      return remaining >= 0;
    }

    remaining -= 2;
    let separator = 0;
    if (Array.isArray(item)) {
      for (const member of item) {
        remaining -= separator;
        if (!fits(member)) return false;
        separator = 1;
      }
    } else {
      for (const [key, member] of Object.entries(item)) {
        if (member === undefined) continue;
        remaining -= separator + 1;
        if (!fits(key) || !fits(member)) return false;
        separator = 1;
      }
    }
    return remaining >= 0;
  }
  return fits(value);
}
