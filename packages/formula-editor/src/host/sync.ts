// The TypeScript hooks are synchronous. If a JavaScript caller returns a
// native Promise anyway, drain its rejection even when it came from an iframe.
export function ignoreRejectedPromise(value: unknown): void {
  if (typeof value !== 'object' || value === null) return;
  try {
    // The native method checks the receiver without invoking a thenable's `then`.
    void Promise.prototype.then.call(value, undefined, () => undefined);
  } catch {
    // Ordinary objects and thenables are not native Promises.
  }
}
