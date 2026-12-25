import { archiveSheets, currentSeasonYear, getMatchSheets, seasonCode, type Db, type MatchSheetEntry, type MatchSheetRow } from "@om/db";
import { absencesFrom, parseMatchSheet, sheetAppearances, type EspnSheetSide } from "@om/db/match-sheet";

export interface FinishedMatch {
  /** Identifiant chez la source, préfixé par son nom. */
  sourceId: string;
  kickoff: Date;
  home: string;
  away: string;
}

const DAY_MS = 86_400_000;
/** La source corrige parfois un buteur ou un changement après le match : on lui laisse une journée. */
const SETTLED_AFTER_MS = DAY_MS;

export const isSettled = (match: FinishedMatch, now: Date) => now.getTime() - match.kickoff.getTime() >= SETTLED_AFTER_MS;

/** Les deux lignes à archiver. Lève une erreur si la feuille manque ou se contredit. */
export function sheetEntries(match: FinishedMatch, rosters: readonly EspnSheetSide[] | undefined): MatchSheetEntry[] {
  const sheet = parseMatchSheet(rosters);
  if (!rosters || !sheet) throw new Error("feuille de match absente ou incomplète");
  return (["home", "away"] as const).map((side) => ({
    sourceId: match.sourceId,
    side,
    season: seasonCode(currentSeasonYear(match.kickoff)),
    kickoff: match.kickoff,
    team: match[side],
    opponent: match[side === "home" ? "away" : "home"],
    formation: sheet[side].formation,
    players: sheetAppearances(rosters.find((r) => r.homeAway === side)!),
  }));
}

export interface ArchiveResult {
  /** Matchs terminés depuis assez longtemps pour être archivés. */
  expected: number;
  archived: number;
  /** Matchs non archivés : le passage suivant les réessaie. */
  failures: string[];
}

/**
 * Archive les feuilles manquantes parmi ces matchs. Rejouable : un match archivé n'est ni relu ni réécrit.
 * Un match illisible est signalé et n'empêche pas les suivants.
 */
export async function archiveMatchSheets(
  db: Db,
  matches: readonly FinishedMatch[],
  fetchRosters: (sourceId: string) => Promise<EspnSheetSide[] | undefined>,
  now: Date = new Date(),
): Promise<ArchiveResult> {
  const settled = matches.filter((m) => isSettled(m, now));
  const known = new Set((await getMatchSheets(db, settled.map((m) => m.sourceId))).map((r) => r.sourceId));
  const failures: string[] = [];
  let archived = 0;
  // Un match à la fois : rien ne presse, et la source n'est pas sollicitée en rafale.
  for (const match of settled.filter((m) => !known.has(m.sourceId))) {
    try {
      const entries = sheetEntries(match, await fetchRosters(match.sourceId));
      if ((await archiveSheets(db, entries)) > 0) archived++;
    } catch (error) {
      failures.push(`${match.home} – ${match.away} (${match.sourceId}) : ${(error as Error).message}`);
    }
  }
  return { expected: settled.length, archived, failures };
}

export interface AbsenceShares {
  sourceId: string;
  team: string;
  opponent: string;
  kickoff: Date;
  minutesShare: number;
  /** null : l'équipe n'avait encore marqué aucun but. */
  goalsShare: number | null;
}

/**
 * Part des minutes et des buts d'avant-match absente de chaque feuille. `matches` : tous les matchs terminés de la
 * saison. Une équipe dont un match précédent n'est pas archivé est écartée, comme son premier match : pas de part fausse.
 */
export function absenceShares(matches: readonly FinishedMatch[], sheets: readonly MatchSheetRow[]): AbsenceShares[] {
  const byMatch = new Map(sheets.map((s) => [`${s.sourceId}|${s.team}`, s]));
  return sheets.flatMap((sheet) => {
    const previous = matches
      .filter((m) => (m.home === sheet.team || m.away === sheet.team) && m.kickoff < sheet.kickoff)
      .map((m) => byMatch.get(`${m.sourceId}|${sheet.team}`)?.players);
    if (previous.length === 0 || !previous.every((p) => p !== undefined)) return [];
    const { minutesShare, goalsShare } = absencesFrom(new Set(sheet.players.map((p) => p.id)), previous);
    if (minutesShare === null) return [];
    const { sourceId, team, opponent, kickoff } = sheet;
    return [{ sourceId, team, opponent, kickoff, minutesShare, goalsShare }];
  });
}
