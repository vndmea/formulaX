let nextNodeId = 0;

export function createNodeId(prefix: string): string {
  nextNodeId += 1;
  return `${prefix}-${nextNodeId}`;
}

export function resetNodeIdsForTests(): void {
  nextNodeId = 0;
}
