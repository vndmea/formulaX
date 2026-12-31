// The TypeScript hooks are synchronous. If a JavaScript caller returns a
// native Promise anyway, handle a rejection without trusting a foreign thenable.
export function ignoreRejectedPromise(value: unknown): void {
  if (value instanceof Promise) void Promise.prototype.then.call(value, undefined, () => undefined);
}
