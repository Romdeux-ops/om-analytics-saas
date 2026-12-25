import type { HeadToHeadMatch } from "@/src/lib/preview/insights";
import type { SeasonMatch } from "@/src/lib/preview/season-stats";

/**
 * Confrontations en Ligue 1 avant une date, de la plus récente à la plus ancienne :
 * historique versionné du modèle (depuis 2014) pour les saisons passées, résultats synchronisés pour la saison en cours.
 */
export async function getLigue1HeadToHead(
  a: string,
  b: string,
  before: Date,
  currentSeason: readonly SeasonMatch[],
): Promise<HeadToHeadMatch[]> {
  const { loadHistory } = await import("@om/match-model/history");
  const isPair = (m: { home: string; away: string }) => (m.home === a && m.away === b) || (m.home === b && m.away === a);
  const seasonStart = currentSeason.reduce((min, m) => (m.date < min ? m.date : min), "9999");
  const past = loadHistory()
    .filter((m) => isPair(m) && m.date < seasonStart.slice(0, 10))
    .map((m) => ({ date: m.date, home: m.home, away: m.away, homeGoals: m.hg, awayGoals: m.ag }));
  const current = currentSeason
    .filter(isPair)
    .map(({ date, home, away, homeGoals, awayGoals }) => ({ date, home, away, homeGoals, awayGoals }));
  return [...past, ...current]
    .filter((m) => new Date(m.date) < before)
    .sort((x, y) => y.date.localeCompare(x.date));
}
