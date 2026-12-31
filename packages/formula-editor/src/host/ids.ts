import { validFormulaId } from './html';

function allocateIds(values: readonly unknown[]): () => string {
  const reserved = new Set(values.filter(validFormulaId));
  let sequence = 0;
  return () => {
    let id: string;
    do {
      id = 'fx-' + (sequence++).toString(36);
    } while (reserved.has(id));
    reserved.add(id);
    return id;
  };
}

export function normalizeFormulaIds(
  formulaIds: readonly unknown[],
  referenceTargets: readonly unknown[],
): string[] {
  const allocate = allocateIds([...formulaIds, ...referenceTargets]);
  const retained = new Set<string>();
  return formulaIds.map((id) => {
    if (!validFormulaId(id) || retained.has(id)) return allocate();
    retained.add(id);
    return id;
  });
}

export function planFormulaPaste(
  formulaIds: readonly unknown[],
  referenceTargets: readonly unknown[],
  reserved: Iterable<string>,
): { formulaIds: string[]; referenceTargets: (string | undefined)[] } {
  const allocate = allocateIds([...reserved, ...formulaIds, ...referenceTargets]);
  const remapped = new Map<string, string | null>();
  const copies = formulaIds.map((id) => {
    const fresh = allocate();
    if (validFormulaId(id)) remapped.set(id, remapped.has(id) ? null : fresh);
    return fresh;
  });
  return {
    formulaIds: copies,
    referenceTargets: referenceTargets.map((target) => validFormulaId(target) ? remapped.get(target) ?? target : undefined),
  };
}
