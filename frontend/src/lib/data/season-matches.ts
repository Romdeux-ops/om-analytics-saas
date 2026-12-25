import { unstable_cache } from "next/cache";
import { currentSeasonYear } from "@om/db/season";
import { resolveTeamName } from "@/src/lib/data/lineup";
import { FOOTBALL_CACHE_TAG } from "@/src/lib/data/football";
import { ESPN_LEAGUES, espnDay, fetchEspn, getSettledSheet, type EspnLeague } from "@/src/lib/data/match-sheets";
import type { MatchView } from "@om/db";
import type { SeasonGoal, SeasonMatch, Side, SideMatchStats } from "@/src/lib/preview/season-stats";

interface EspnDetail {
  scoringPlay?: boolean;
  ownGoal?: boolean;
  penaltyKick?: boolean;
  shootout?: boolean;
  clock?: { displayValue?: string };
  team?: { id?: string };
  athletesInvolved?: { displayName?: string }[] | null;
}

interface EspnCompetitor {
  homeAway: Side;
  score?: string;
  shootoutScore?: number;
  team: { id: string; displayName: string };
  statistics?: { name: string; displayValue: string }[];
}

interface EspnEvent {
  id: string;
  date: string;
  competitions: {
    status: { type: { completed: boolean; name?: string } };
    competitors: EspnCompetitor[];
    details?: EspnDetail[];
  }[];
}

function sideStats(c: EspnCompetitor): SideMatchStats | null {
  const read = (name: string) => {
    const raw = c.statistics?.find((s) => s.name === name)?.displayValue;
    const value = raw === undefined ? NaN : Number(raw);
    return Number.isFinite(value) ? value : null;
  };
  const possession = read("possessionPct");
  const shots = read("totalShots");
  const shotsOnTarget = read("shotsOnTarget");
  const corners = read("wonCorners");
  if (possession === null || shots === null || shotsOnTarget === null || corners === null || shots === 0) return null;
  return { possession, shots, shotsOnTarget, corners };
}

export function parseEvent(event: EspnEvent): SeasonMatch | null {
  const comp = event.competitions[0];
  if (!comp?.status.type.completed) return null;
  const home = comp.competitors.find((c) => c.homeAway === "home");
  const away = comp.competitors.find((c) => c.homeAway === "away");
  if (!home || !away) return null;

  const goals: SeasonGoal[] = (comp.details ?? [])
    .filter((d) => d.scoringPlay && !d.shootout)
    .map((d) => ({
      // Sur un csc, ESPN rattache déjà l'action à l'équipe qui profite du but.
      side: d.team?.id === home.team.id ? ("home" as const) : ("away" as const),
      // « 45'+2' » reste en première période, « 90'+4' » compte comme la 90e.
      minute: parseInt(d.clock?.displayValue ?? "0", 10) || 0,
      clock: d.clock?.displayValue ?? "",
      scorer: d.athletesInvolved?.[0]?.displayName ?? null,
      penalty: d.penaltyKick === true,
      ownGoal: d.ownGoal === true,
    }));

  const homeStats = sideStats(home);
  const awayStats = sideStats(away);
  const shootout =
    home.shootoutScore !== undefined && away.shootoutScore !== undefined
      ? { home: home.shootoutScore, away: away.shootoutScore }
      : null;
  return {
    id: event.id,
    date: new Date(event.date).toISOString(),
    home: resolveTeamName(home.team.displayName),
    away: resolveTeamName(away.team.displayName),
    homeGoals: Number(home.score) || 0,
    awayGoals: Number(away.score) || 0,
    goals,
    shootout,
    extraTime: comp.status.type.name === "STATUS_FINAL_AET",
    stats: homeStats && awayStats ? { home: homeStats, away: awayStats } : null,
  };
}

/** Mois « AAAAMM » de la saison, d'août au mois en cours (ou mai si la saison est finie). */
export function seasonMonths(seasonYear: number, now: Date): string[] {
  const months: string[] = [];
  for (let i = 0; i < 10; i++) {
    const d = new Date(Date.UTC(seasonYear, 7 + i, 1));
    if (d > now) break;
    months.push(`${d.getUTCFullYear()}${String(d.getUTCMonth() + 1).padStart(2, "0")}`);
  }
  return months;
}

const DAY_MS = 86_400_000;

/** Mois encore susceptible de changer : le mois en cours, et le précédent pendant ses trois premiers jours. */
const isWarm = (month: string, now: Date) => month >= espnDay(new Date(now.getTime() - 3 * DAY_MS)).slice(0, 6);

function loadMonth(league: EspnLeague, month: string, now: Date): Promise<SeasonMatch[]> {
  return unstable_cache(
    async () => {
      const data = await fetchEspn<{ events?: EspnEvent[] }>(league, `scoreboard?dates=${month}&limit=300`);
      return (data.events ?? []).flatMap((e) => parseEvent(e) ?? []);
    },
    [`season-month-v2-${league}-${month}`],
    isWarm(month, now) ? { revalidate: 1800, tags: [FOOTBALL_CACHE_TAG] } : { revalidate: 86_400 },
  )();
}

/**
 * Le match chez ESPN, s'il est terminé : buteurs, statistiques, tirs au but. Mêmes données que
 * `getSeasonMatches`, pour les trois compétitions. Null si la source ne le donne pas ou ne répond pas.
 */
export async function getPlayedMatch(match: MatchView): Promise<SeasonMatch | null> {
  const league = ESPN_LEAGUES[match.competition];
  const kickoff = new Date(match.date);
  try {
    const played = await loadMonth(league, espnDay(kickoff).slice(0, 6), new Date());
    return findPlayed(match, played);
  } catch (error) {
    console.warn(`[season-matches] ${league} : match ${match.id} indisponible :`, error);
    return null;
  }
}

/** Par identifiant quand il vient d'ESPN (Europe, Coupe), sinon par affiche, à deux jours près. */
export function findPlayed(
  match: Pick<MatchView, "external_id" | "home_team_name" | "away_team_name" | "date">,
  played: readonly SeasonMatch[],
): SeasonMatch | null {
  if (match.external_id?.startsWith("espn:")) {
    return played.find((m) => `espn:${m.id}` === match.external_id) ?? null;
  }
  const home = resolveTeamName(match.home_team_name);
  const away = resolveTeamName(match.away_team_name);
  const kickoff = new Date(match.date).getTime();
  return (
    played.find(
      (m) => m.home === home && m.away === away && Math.abs(new Date(m.date).getTime() - kickoff) < 2 * DAY_MS,
    ) ?? null
  );
}

/**
 * Matchs terminés d'une saison (par défaut celle en cours), avec buteurs, minutes et statistiques.
 * Un mois manquant fausserait les totaux : en cas d'échec on renvoie une liste vide
 * et l'avant-match se contente des données déjà en base.
 */
export async function getSeasonMatches(league: EspnLeague, seasonYear = currentSeasonYear()): Promise<SeasonMatch[]> {
  const now = new Date();
  const months = seasonMonths(seasonYear, now);
  try {
    const lists = await Promise.all(months.map((m) => loadMonth(league, m, now)));
    const byId = new Map(lists.flat().map((m) => [m.id, m]));
    return [...byId.values()];
  } catch (error) {
    console.warn(`[season-matches] ${league} indisponible :`, error);
    return [];
  }
}

export interface UsualFormation {
  formation: string;
  /** Nombre d'utilisations sur les `sample` derniers matchs connus. */
  uses: number;
  sample: number;
}

/** Schéma le plus utilisé sur les derniers matchs ; le plus récent départage les ex æquo. */
export async function getUsualFormation(
  league: EspnLeague,
  matches: readonly { id: string; isHome: boolean }[],
): Promise<UsualFormation | null> {
  const settled = await Promise.allSettled(
    matches.slice(0, 5).map(async (m) => {
      const sheet = await getSettledSheet(league, m.id);
      return (m.isHome ? sheet.home : sheet.away).formation;
    }),
  );
  const used = settled.flatMap((s) => (s.status === "fulfilled" ? [s.value] : []));
  if (used.length === 0) return null;
  const counts = new Map<string, number>();
  for (const f of used) counts.set(f, (counts.get(f) ?? 0) + 1);
  const [formation, uses] = [...counts].sort((a, b) => b[1] - a[1] || used.indexOf(a[0]) - used.indexOf(b[0]))[0];
  return { formation, uses, sample: used.length };
}
