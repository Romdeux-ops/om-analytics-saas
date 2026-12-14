import { unstable_cache } from "next/cache";
import { currentSeasonYear } from "@om/db/season";
import { resolveTeamName } from "@/src/lib/data/lineup";
import { FOOTBALL_CACHE_TAG } from "@/src/lib/data/football";
import type { SeasonGoal, SeasonMatch, Side, SideMatchStats } from "@/src/lib/preview/season-stats";

export type EspnLeague = "fra.1" | "uefa.europa";

const BASE = "https://site.api.espn.com/apis/site/v2/sports/soccer";
const HEADERS = { "User-Agent": "Mozilla/5.0", Accept: "application/json" };
const TIMEOUT_MS = 8000;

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
  team: { id: string; displayName: string };
  statistics?: { name: string; displayValue: string }[];
}

interface EspnEvent {
  id: string;
  date: string;
  competitions: {
    status: { type: { completed: boolean } };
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
      scorer: d.athletesInvolved?.[0]?.displayName ?? null,
      penalty: d.penaltyKick === true,
      ownGoal: d.ownGoal === true,
    }));

  const homeStats = sideStats(home);
  const awayStats = sideStats(away);
  return {
    id: event.id,
    date: new Date(event.date).toISOString(),
    home: resolveTeamName(home.team.displayName),
    away: resolveTeamName(away.team.displayName),
    homeGoals: Number(home.score) || 0,
    awayGoals: Number(away.score) || 0,
    goals,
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

function loadMonth(league: EspnLeague, month: string, isCurrent: boolean): Promise<SeasonMatch[]> {
  return unstable_cache(
    async () => {
      const res = await fetch(`${BASE}/${league}/scoreboard?dates=${month}&limit=300`, {
        headers: HEADERS,
        cache: "no-store",
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      if (!res.ok) throw new Error(`ESPN ${league} ${month} → HTTP ${res.status}`);
      const data = (await res.json()) as { events?: EspnEvent[] };
      return (data.events ?? []).flatMap((e) => parseEvent(e) ?? []);
    },
    [`season-month-v1-${league}-${month}`],
    isCurrent ? { revalidate: 1800, tags: [FOOTBALL_CACHE_TAG] } : { revalidate: 86_400 },
  )();
}

/**
 * Matchs terminés de la saison en cours, avec buteurs, minutes et statistiques.
 * Un mois manquant fausserait les totaux : en cas d'échec on renvoie une liste vide
 * et l'avant-match se contente des données déjà en base.
 */
export async function getSeasonMatches(league: EspnLeague): Promise<SeasonMatch[]> {
  const now = new Date();
  const months = seasonMonths(currentSeasonYear(now), now);
  // En début de mois, le précédent reste rafraîchi souvent : ses derniers matchs viennent de se jouer.
  const warm = now.getUTCDate() <= 3 ? 2 : 1;
  try {

    const lists = await Promise.all(months.map((m, i) => loadMonth(league, m, i >= months.length - warm)));
    const byId = new Map(lists.flat().map((m) => [m.id, m]));
    return [...byId.values()];
  } catch (error) {
    console.warn(`[season-matches] ${league} indisponible :`, error);
    return [];
  }
}

interface EspnSummary {
  rosters?: { homeAway: Side; formation?: string }[];
}

/** Schémas de départ d'un match terminé. Ils ne changent plus : cache long. */
function loadFormations(league: EspnLeague, eventId: string): Promise<{ home: string | null; away: string | null }> {
  return unstable_cache(
    async () => {
      const res = await fetch(`${BASE}/${league}/summary?event=${eventId}`, {
        headers: HEADERS,
        cache: "no-store",
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      if (!res.ok) throw new Error(`ESPN summary ${eventId} → HTTP ${res.status}`);
      const { rosters = [] } = (await res.json()) as EspnSummary;
      const of = (side: Side) => rosters.find((r) => r.homeAway === side)?.formation ?? null;
      return { home: of("home"), away: of("away") };
    },
    [`formations-v1-${league}-${eventId}`],
    { revalidate: 30 * 86_400 },
  )();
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
      const f = await loadFormations(league, m.id);
      return m.isHome ? f.home : f.away;
    }),
  );
  const used = settled.flatMap((s) => (s.status === "fulfilled" && s.value ? [s.value] : []));
  if (used.length === 0) return null;
  const counts = new Map<string, number>();
  for (const f of used) counts.set(f, (counts.get(f) ?? 0) + 1);
  const [formation, uses] = [...counts].sort((a, b) => b[1] - a[1] || used.indexOf(a[0]) - used.indexOf(b[0]))[0];
  return { formation, uses, sample: used.length };
}
