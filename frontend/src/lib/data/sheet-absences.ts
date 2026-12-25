import { getMatchSheets } from "@om/db";
import { absencesFrom, type SheetAbsence } from "@om/db/match-sheet";
import { getDb } from "@/src/lib/db";
import { isOfficial } from "@/src/lib/lineup/origin";
import type { ProbableLineup } from "@/src/lib/types/lineup";

/**
 * Joueurs déjà utilisés en Ligue 1 cette saison qui ne figurent pas sur la feuille officielle.
 * `previousIds` : tous les matchs de l'équipe avant celui-ci, chez ESPN. Null si la feuille n'est pas publiée ou s'il
 * manque un de ces matchs dans l'archive : mieux vaut ne rien montrer qu'une liste incomplète.
 */
export async function getSheetAbsences(
  lineup: ProbableLineup | undefined,
  team: string,
  previousIds: readonly string[],
): Promise<SheetAbsence[] | null> {
  if (!lineup || !isOfficial(lineup.origin) || previousIds.length === 0) return null;
  try {
    const rows = await getMatchSheets(getDb(), previousIds.map((id) => `espn:${id}`));
    const previous = rows.filter((r) => r.team === team);
    if (previous.length !== previousIds.length) return null;
    const listed = new Set([...lineup.starters.map((s) => s.player.id), ...lineup.substitutes.map((p) => p.id)]);
    return absencesFrom(listed, previous.map((r) => r.players)).players;
  } catch (error) {
    console.warn("[sheet-absences] Lecture de match_sheets impossible, bloc masqué :", error);
    return null;
  }
}
