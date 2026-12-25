import { unstable_cache } from "next/cache";
import { getLigue1Season, type Ligue1SeasonMatch, type MatchView } from "@om/db";
import { currentSeasonYear } from "@om/db/season";
import { getDb } from "@/src/lib/db";
import { FOOTBALL_CACHE_TAG } from "@/src/lib/data/football";
import { resolveTeamName } from "@/src/lib/data/lineup";
import type { SeasonMatch } from "@/src/lib/preview/season-stats";

const DAY_MS = 86_400_000;

/** Match terminé de football-data.org : le score seul, sans buteurs ni statistiques. Null s'il reste à jouer. */
export function toSeasonMatch(match: Ligue1SeasonMatch): SeasonMatch | null {
  if (!match.played || match.homeScore == null || match.awayScore == null) return null;
  return {
    id: `football-data:${match.id}`,
    date: new Date(match.date).toISOString(),
    home: resolveTeamName(match.home),
    away: resolveTeamName(match.away),
    homeGoals: match.homeScore,
    awayGoals: match.awayScore,
    goals: [],
    shootout: null,
    extraTime: false,
    stats: null,
  };
}

const loadSeason = unstable_cache(
  async (): Promise<SeasonMatch[]> => (await getLigue1Season(getDb())).flatMap((m) => toSeasonMatch(m) ?? []),
  ["ligue1-season"],
  { revalidate: 300, tags: [FOOTBALL_CACHE_TAG] },
);

/** Matchs de Ligue 1 terminés cette saison-là. Vide si la synchro ne les a pas (saison passée, base illisible). */
export async function getLigue1SeasonMatches(seasonYear = currentSeasonYear()): Promise<SeasonMatch[]> {
  try {
    return (await loadSeason()).filter((m) => currentSeasonYear(new Date(m.date)) === seasonYear);
  } catch (error) {
    console.warn("[season-matches] résultats de la saison indisponibles :", error);
    return [];
  }
}

/** Par identifiant, sinon par affiche à deux jours près : un match simulé ou ancien peut ne pas en avoir. */
export function findPlayed(
  match: Pick<MatchView, "external_id" | "home_team_name" | "away_team_name" | "date">,
  played: readonly SeasonMatch[],
): SeasonMatch | null {
  if (match.external_id) return played.find((m) => m.id === match.external_id) ?? null;
  const home = resolveTeamName(match.home_team_name);
  const away = resolveTeamName(match.away_team_name);
  const kickoff = new Date(match.date).getTime();
  return (
    played.find(
      (m) => m.home === home && m.away === away && Math.abs(new Date(m.date).getTime() - kickoff) < 2 * DAY_MS,
    ) ?? null
  );
}
