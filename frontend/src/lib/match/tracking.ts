/**
 * Compétitions dont les résultats arrivent automatiquement. L'Europa League et la Coupe de France n'ont pas de source
 * autorisée : leurs données restent celles de la dernière synchro. Code pur, partagé avec le navigateur.
 */
import type { CompetitionId } from "@/src/lib/types/competition";
import type { CalendarFixture } from "@/src/lib/types/fixture";

export const isTracked = (competition: CompetitionId): boolean => competition === "ligue1";

/** Le temps d'un match, prolongation comprise. */
const MATCH_MS = 3 * 3_600_000;

/** Match terminé dont aucun résultat n'arrivera : il n'est plus « à venir ». */
export function isResultMissing(
  fixture: Pick<CalendarFixture, "competition" | "date" | "played" | "postponed">,
  now = Date.now(),
): boolean {
  return !isTracked(fixture.competition) && !fixture.played && !fixture.postponed && new Date(fixture.date).getTime() + MATCH_MS < now;
}
