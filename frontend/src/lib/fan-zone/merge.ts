/** Rapprochement entre ce qui est affiché, ce que le direct apporte et ce qu'une relecture renvoie. Code pur. */

interface Entry {
  id: number;
  created_at: string;
  pending?: boolean;
}

export const idsOf = (entries: readonly Entry[]) => new Set(entries.map((e) => e.id));

/** Ajoute les entrées absentes de la liste, du plus ancien au plus récent. */
export function mergeById<T extends Entry>(existing: readonly T[], incoming: readonly T[]): T[] {
  const ids = idsOf(existing);
  return [...existing, ...incoming.filter((e) => !ids.has(e.id))].sort(
    (a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime(),
  );
}

/**
 * Entrées affichées qu'une relecture ne peut pas connaître : en cours d'envoi, ou arrivées en direct pendant la lecture.
 * Toute autre entrée absente de la relecture a été supprimée.
 */
export function arrivedSince<T extends Entry>(current: readonly T[], fresh: readonly T[], knownBefore: ReadonlySet<number>): T[] {
  const freshIds = idsOf(fresh);
  return current.filter((e) => !freshIds.has(e.id) && (e.pending || !knownBefore.has(e.id)));
}

/** Réponses des fils déjà dépliés, par message d'origine. */
export type Threads<T> = Record<number, T[]>;

/** Relit les fils dépliés ; renvoie la mise à jour à appliquer, qui garde les réponses arrivées pendant la lecture. */
export async function rereadThreads<T extends Entry>(
  threads: Threads<T>,
  read: (parentId: number) => Promise<T[]>,
): Promise<(current: Threads<T>) => Threads<T>> {
  const fresh = await Promise.all(
    Object.entries(threads).map(async ([id, known]) => ({ id: Number(id), known: idsOf(known), replies: await read(Number(id)) })),
  );
  return (current) => ({
    ...current,
    ...Object.fromEntries(
      fresh.map(({ id, known, replies }) => [id, mergeById(replies, arrivedSince(current[id] ?? [], replies, known))]),
    ),
  });
}
