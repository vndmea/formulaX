let nextNodeId = 0;

export function createNodeId(prefix: string): string {
  nextNodeId += 1;
  return `${prefix}-${nextNodeId}`;
}

export function resetNodeIdsForTests(): void {
  nextNodeId = 0;
}

/**
 * Run `fn` with a fresh, deterministic node-id sequence (ids restart at 1),
 * then restore the shared counter so live interactive sessions keep their
 * uniqueness invariant. The pure readonly render path uses this so that
 * rendering identical LaTeX twice yields byte-identical markup (AC29),
 * while a concurrently-open interactive editor that later inserts nodes
 * never collides with ids already handed out in its own document.
 */
export function withFreshNodeIds<T>(fn: () => T): T {
  const saved = nextNodeId;
  nextNodeId = 0;
  try {
    return fn();
  } finally {
    nextNodeId = Math.max(saved, nextNodeId);
  }
}
