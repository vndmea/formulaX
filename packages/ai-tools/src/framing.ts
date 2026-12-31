import { Buffer } from 'node:buffer';
import type { Readable } from 'node:stream';
import { FRAME_BYTES } from './contracts';

export type StdioFrame =
  | { readonly kind: 'json'; readonly bytes: Buffer }
  | { readonly kind: 'overflow' }
  | { readonly kind: 'incomplete' };

export async function* stdioFrames(input: Readable): AsyncGenerator<StdioFrame> {
  const storage = Buffer.allocUnsafe(FRAME_BYTES + 1);
  let length = 0;
  let discarding = false;
  for await (const chunk of input as AsyncIterable<Buffer>) {
    let offset = 0;
    while (offset < chunk.length) {
      const delimiter = chunk.indexOf(0x0a, offset);
      const end = delimiter === -1 ? chunk.length : delimiter;
      if (!discarding) {
        const count = end - offset;
        const size = length + count;
        const last = count === 0 ? storage[length - 1] : chunk[end - 1];
        if (size > FRAME_BYTES + Number(last === 0x0d)) {
          length = 0;
          discarding = true;
          yield { kind: 'overflow' };
        } else {
          chunk.copy(storage, length, offset, end);
          length = size;
          if (delimiter !== -1) {
            const bodyLength = length - Number(last === 0x0d);
            yield { kind: 'json', bytes: storage.subarray(0, bodyLength) };
            length = 0;
          }
        }
      }
      if (delimiter === -1) break;
      discarding = false;
      offset = delimiter + 1;
    }
  }
  if (!discarding && length > 0) yield { kind: length > FRAME_BYTES ? 'overflow' : 'incomplete' };
}

export async function readJsonBody(input: Readable): Promise<Buffer | undefined> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of input as AsyncIterable<Buffer>) {
    size += chunk.length;
    if (size > FRAME_BYTES) return undefined;
    chunks.push(chunk);
  }
  return Buffer.concat(chunks, size);
}
