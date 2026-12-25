import { asc, inArray } from "drizzle-orm";
import type { Db } from "../client";
import { matchSheets } from "../schema";

export type MatchSheetRow = typeof matchSheets.$inferSelect;
export type MatchSheetEntry = Omit<MatchSheetRow, "archivedAt">;

/** Archive des feuilles de match. Une feuille déjà archivée est laissée telle quelle. Renvoie le nombre de lignes écrites. */
export async function archiveSheets(db: Db, entries: readonly MatchSheetEntry[]): Promise<number> {
  if (entries.length === 0) return 0;
  const written = await db.insert(matchSheets).values([...entries]).onConflictDoNothing().returning({ sourceId: matchSheets.sourceId });
  return written.length;
}

/** Feuilles archivées de ces matchs (deux lignes par match), dans l'ordre des coups d'envoi. */
export async function getMatchSheets(db: Db, sourceIds: readonly string[]): Promise<MatchSheetRow[]> {
  if (sourceIds.length === 0) return [];
  return db
    .select()
    .from(matchSheets)
    .where(inArray(matchSheets.sourceId, [...sourceIds]))
    .orderBy(asc(matchSheets.kickoff), asc(matchSheets.sourceId));
}
