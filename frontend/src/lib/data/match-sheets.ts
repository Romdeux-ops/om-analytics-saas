import { unstable_cache } from "next/cache";
import type { MatchView } from "@om/db";
import { resolveTeamName } from "@/src/lib/data/lineup";
import { parseMatchSheet, type EspnSheetSide, type MatchSheet } from "@/src/lib/lineup/match-sheet";
import type { CompetitionId } from "@/src/lib/types/competition";

export const ESPN_LEAGUES = {
  ligue1: "fra.1",
  europa: "uefa.europa",
  coupe: "fra.coupe_de_france",
} as const satisfies Record<CompetitionId, string>;
export type EspnLeague = (typeof ESPN_LEAGUES)[CompetitionId];

const BASE = "https://site.api.espn.com/apis/site/v2/sports/soccer";
const TIMEOUT_MS = 8000;
const HOUR = 3_600_000;
/** Les onze sont annoncés dans les dernières heures : inutile d'interroger la source plus tôt. */
const LOOKUP_BEFORE_MS = 3 * HOUR;
/** Au-delà, le match est fini, prolongation comprise : la feuille ne change plus. */
const SETTLED_AFTER_MS = 4 * HOUR;

export async function fetchEspn<T>(league: EspnLeague, path: string): Promise<T> {
  const res = await fetch(`${BASE}/${league}/${path}`, {
    headers: { "User-Agent": "Mozilla/5.0", Accept: "application/json" },
    cache: "no-store",
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!res.ok) throw new Error(`ESPN ${league}/${path} → HTTP ${res.status}`);
  return (await res.json()) as T;
}

async function fetchSheet(league: EspnLeague, eventId: string): Promise<MatchSheet | null> {
  const { rosters } = await fetchEspn<{ rosters?: EspnSheetSide[] }>(league, `summary?event=${eventId}`);
  return parseMatchSheet(rosters);
}

/** Feuille d'un match terminé : cache long. Une feuille absente lève une erreur, pour ne pas être mise en cache. */
export function getSettledSheet(league: EspnLeague, eventId: string): Promise<MatchSheet> {
  return unstable_cache(
    async () => {
      const sheet = await fetchSheet(league, eventId);
      if (!sheet) throw new Error(`ESPN ${league} ${eventId} : pas de feuille de match`);
      return sheet;
    },
    [`match-sheet-v1-${league}-${eventId}`],
    { revalidate: 30 * 86_400 },
  )();
}

/** Feuille d'un match proche ou en cours : elle peut paraître, puis changer à chaque remplacement. */
function getLiveSheet(league: EspnLeague, eventId: string): Promise<MatchSheet | null> {
  return unstable_cache(() => fetchSheet(league, eventId), [`match-sheet-live-v1-${league}-${eventId}`], { revalidate: 120 })();
}

interface EspnDay {
  events?: { id: string; competitions: { competitors: { homeAway: string; team: { displayName: string } }[] }[] }[];
}

/** Les journées d'ESPN suivent l'heure de New York. */
export const espnDay = (date: Date) =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York" }).format(date).replaceAll("-", "");

/**
 * Identifiant du match chez ESPN. La Ligue 1 vient de football-data.org : on retrouve l'affiche
 * dans le programme du jour. Une affiche introuvable lève une erreur, pour ne pas être mise en cache.
 */
async function findEventId(match: MatchView, league: EspnLeague): Promise<string> {
  if (match.external_id?.startsWith("espn:")) return match.external_id.slice("espn:".length);
  const home = resolveTeamName(match.home_team_name);
  const away = resolveTeamName(match.away_team_name);
  const day = espnDay(new Date(match.date));
  return unstable_cache(
    async () => {
      const { events = [] } = await fetchEspn<EspnDay>(league, `scoreboard?dates=${day}`);
      const event = events.find(({ competitions }) => {
        const teamOn = (side: string) => competitions[0]?.competitors.find((c) => c.homeAway === side)?.team.displayName ?? "";
        return resolveTeamName(teamOn("home")) === home && resolveTeamName(teamOn("away")) === away;
      });
      if (!event) throw new Error(`ESPN ${league} ${day} : ${home} – ${away} introuvable`);
      return event.id;
    },
    [`espn-event-v1-${league}-${day}-${home}-${away}`],
    { revalidate: 30 * 86_400 },
  )();
}

/** Feuille de match officielle, ou null si elle n'est pas (encore) publiée. */
export async function getOfficialSheet(match: MatchView, now = Date.now()): Promise<MatchSheet | null> {
  const kickoff = new Date(match.date).getTime();
  if (match.postponed || match.time_tbd || now < kickoff - LOOKUP_BEFORE_MS) return null;
  const league = ESPN_LEAGUES[match.competition];
  try {
    const eventId = await findEventId(match, league);
    return await (now > kickoff + SETTLED_AFTER_MS ? getSettledSheet : getLiveSheet)(league, eventId);
  } catch (error) {
    console.warn("[match-sheets] Feuille de match indisponible :", error);
    return null;
  }
}
