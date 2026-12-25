import type {
  FootballCompetitionId,
  SnapshotFixture,
  SnapshotStanding,
  SnapshotStandingZone,
} from "@om/db";
import type { EspnSheetSide } from "@om/db/match-sheet";
import { toParisIso } from "./dates";
import { canonicalTeamName } from "./teams";

/**
 * API JSON publique (non officielle, sans clé) utilisée par espn.com.
 */
const BASE_URL = "https://site.web.api.espn.com/apis";
const OM_ESPN_ID = "176";

export const ESPN_LEAGUES = {
  // Ligue 1 : synchronisée depuis football-data.org, lue chez ESPN seulement pour le contrôle quotidien.
  ligue1: "fra.1",
  europa: "uefa.europa",
  coupe: "fra.coupe_de_france",
} as const;

/** Tours à élimination directe, tels qu'ESPN les nomme dans `seasonType.name`. */
const ROUND_LABELS: Record<string, string> = {
  "Seventh Round": "7e tour",
  "Eighth Round": "8e tour",
  "Round of 64": "32es de finale",
  "Round of 32": "16es de finale",
  "Knockout Round Playoffs": "Barrages",
  "Round of 16": "8es de finale",
  Quarterfinals: "Quarts de finale",
  Semifinals: "Demi-finales",
  Final: "Finale",
};

const POSTPONED_STATUSES = new Set(["STATUS_POSTPONED", "STATUS_CANCELED"]);

interface EspnTeam {
  displayName: string;
  shortDisplayName?: string;
}

interface EspnCompetitor {
  homeAway: "home" | "away";
  team: EspnTeam;
  score?: { value?: number | null } | string | null;
}

interface EspnEvent {
  id: string;
  date: string;
  season?: { year: number };
  seasonType?: { id: string; name?: string };
  competitions: {
    timeValid?: boolean;
    status: { type: { completed: boolean; name?: string } };
    venue?: { fullName?: string; address?: { city?: string } };
    competitors: EspnCompetitor[];
  }[];
}

interface EspnSchedule {
  season?: { year: number };
  events?: EspnEvent[];
}

interface EspnStandingEntry {
  team: EspnTeam;
  note?: { description?: string };
  stats: { name: string; value?: number | null }[];
}

interface EspnStandings {
  children?: { standings: { season?: number; entries: EspnStandingEntry[] } }[];
}

async function request<T>(path: string): Promise<T> {
  const res = await fetch(`${BASE_URL}${path}`, {
    headers: { "User-Agent": "Mozilla/5.0", Accept: "application/json" },
  });
  if (!res.ok) throw new Error(`ESPN ${path} → HTTP ${res.status}`);
  return (await res.json()) as T;
}

function scoreOf(competitor: EspnCompetitor): number | null {
  const { score } = competitor;
  if (score == null) return null;
  const value = typeof score === "string" ? Number(score) : score.value;
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

const teamName = (team: EspnTeam) => canonicalTeamName(team.displayName, team.shortDisplayName);

/** Matchs de l'OM (résultats + à venir) d'une compétition, pour la saison demandée uniquement. */
export async function fetchEspnFixtures(
  competition: FootballCompetitionId,
  seasonYear: number,
): Promise<SnapshotFixture[]> {
  const path = `/site/v2/sports/soccer/${ESPN_LEAGUES[competition]}/teams/${OM_ESPN_ID}/schedule?season=${seasonYear}`;
  const schedules = await Promise.all([
    request<EspnSchedule>(path),
    request<EspnSchedule>(`${path}&fixture=true`),
  ]);

  const events = new Map<string, EspnEvent>();
  for (const schedule of schedules) {
    // ESPN renvoie la saison précédente tant que la nouvelle n'est pas ouverte (ex. Coupe de France).
    if (schedule.season?.year !== seasonYear) continue;
    for (const event of schedule.events ?? []) {
      if (event.season && event.season.year !== seasonYear) continue;
      events.set(event.id, event);
    }
  }

  // ESPN ne fournit pas de numéro de journée : on numérote chronologiquement par phase.
  const matchdayByPhase = new Map<string, number>();

  return [...events.values()]
    .sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime())
    .flatMap((event): SnapshotFixture[] => {
      const comp = event.competitions[0];
      const home = comp?.competitors.find((c) => c.homeAway === "home");
      const away = comp?.competitors.find((c) => c.homeAway === "away");
      if (!comp || !home || !away) return [];

      const phase = event.seasonType?.id ?? "default";
      const matchday = (matchdayByPhase.get(phase) ?? 0) + 1;
      matchdayByPhase.set(phase, matchday);

      const homeScore = scoreOf(home);
      const awayScore = scoreOf(away);
      const played = comp.status.type.completed && homeScore !== null && awayScore !== null;

      const round = ROUND_LABELS[event.seasonType?.name ?? ""];
      const venue = comp.venue?.fullName;

      return [
        {
          competition,
          externalId: `espn:${event.id}`,
          matchday,
          ...(round ? { round } : {}),
          ...(venue ? { venue: { name: venue, city: comp.venue?.address?.city } } : {}),
          homeTeam: teamName(home.team),
          awayTeam: teamName(away.team),
          date: toParisIso(event.date),
          timeTbd: comp.timeValid === false,
          ...(POSTPONED_STATUSES.has(comp.status.type.name ?? "") ? { postponed: true } : {}),
          played,
          ...(played ? { homeScore: homeScore!, awayScore: awayScore! } : {}),
        },
      ];
    });
}

/** Phase de ligue UEFA : top 8 → 8es directs, 9-24 → barrages, 25-36 → éliminés. */
export function europaZone(entry: EspnStandingEntry): SnapshotStandingZone | undefined {
  const note = entry.note?.description?.toLowerCase() ?? "";
  if (note.includes("round of 16")) return "playoffs-direct";
  if (note.includes("playoff")) return "playoffs-qualifiers";
  return undefined;
}

export async function fetchEspnStandings(
  competition: FootballCompetitionId,
  seasonYear: number,
  zoneOf: (entry: EspnStandingEntry) => SnapshotStandingZone | undefined,
): Promise<SnapshotStanding[]> {
  const data = await request<EspnStandings>(
    `/v2/sports/soccer/${ESPN_LEAGUES[competition]}/standings?season=${seasonYear}`,
  );
  const table = data.children?.[0]?.standings;
  if (!table || (table.season !== undefined && table.season !== seasonYear)) return [];

  return table.entries
    .map((entry, index) => {
      const stat = (name: string) => entry.stats.find((s) => s.name === name)?.value ?? 0;
      return {
        rank: stat("rank") || index + 1,
        clubName: teamName(entry.team),
        played: stat("gamesPlayed"),
        won: stat("wins"),
        drawn: stat("ties"),
        lost: stat("losses"),
        goalsFor: stat("pointsFor"),
        goalsAgainst: stat("pointsAgainst"),
        points: stat("points"),
        zone: zoneOf(entry),
      };
    })
    .sort((a, b) => a.rank - b.rank);
}

export interface FinishedMatch {
  /** « espn:… » */
  sourceId: string;
  kickoff: Date;
  home: string;
  away: string;
}

/** Mois « AAAAMM » couverts par une période, dans le fuseau du programme d'ESPN (New York). */
export function espnMonths(from: Date, to: Date): string[] {
  const monthOf = (date: Date) =>
    new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York" }).format(date).slice(0, 7).replace("-", "");
  const months = new Set<string>();
  for (let time = from.getTime(); time < to.getTime(); time += 86_400_000) months.add(monthOf(new Date(time)));
  return [...months.add(monthOf(to))];
}

/** Matchs de Ligue 1 terminés dont le coup d'envoi est dans la période, tous clubs confondus. */
export async function fetchFinishedLigue1Matches(from: Date, to: Date): Promise<FinishedMatch[]> {
  const matches = new Map<string, FinishedMatch>();
  for (const month of espnMonths(from, to)) {
    const path = `/site/v2/sports/soccer/${ESPN_LEAGUES.ligue1}/scoreboard?dates=${month}&limit=300`;
    for (const event of (await request<EspnSchedule>(path)).events ?? []) {
      const comp = event.competitions[0];
      const home = comp?.competitors.find((c) => c.homeAway === "home");
      const away = comp?.competitors.find((c) => c.homeAway === "away");
      const kickoff = new Date(event.date);
      const finished = comp?.status.type.completed && !POSTPONED_STATUSES.has(comp.status.type.name ?? "");
      if (!finished || !home || !away || kickoff < from || kickoff > to) continue;
      const sourceId = `espn:${event.id}`;
      matches.set(sourceId, { sourceId, kickoff, home: teamName(home.team), away: teamName(away.team) });
    }
  }
  return [...matches.values()].sort((a, b) => a.kickoff.getTime() - b.kickoff.getTime());
}

/** Les deux feuilles d'un match de Ligue 1, telles que publiées. */
export async function fetchMatchRosters(sourceId: string): Promise<EspnSheetSide[] | undefined> {
  const eventId = sourceId.replace(/^espn:/, "");
  const path = `/site/v2/sports/soccer/${ESPN_LEAGUES.ligue1}/summary?event=${eventId}`;
  return (await request<{ rosters?: EspnSheetSide[] }>(path)).rosters;
}
