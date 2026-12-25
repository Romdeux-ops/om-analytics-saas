import type { MatchCustomizationData, MatchView } from "@om/db";
import type { SheetSide } from "@om/db/match-sheet";
import { getProbableLineup, getTeamRoster, resolveTeamName } from "@/src/lib/data/lineup";
import { getOfficialSheet, getSettledSheet, type EspnLeague } from "@/src/lib/data/match-sheets";
import { isOfficial } from "@/src/lib/lineup/origin";
import { lineupFromLastMatch, officialLineup } from "@/src/lib/lineup/match-sheet";
import type { MatchLineups, ProbableLineup } from "@/src/lib/types/lineup";

/** Dernier match terminé d'une équipe avant l'affiche, dans la compétition qui sert de référence. */
export interface LastMatch {
  league: EspnLeague;
  id: string;
  isHome: boolean;
}

async function lineupOf(team: string, official: SheetSide | undefined, last: LastMatch | null): Promise<ProbableLineup | null> {
  // Un club amateur n'a pas d'effectif publié : sa feuille de match suffit.
  const squad = await getTeamRoster(team).catch(() => []);
  if (official) return officialLineup(official, squad);
  const lastSheet = last && (await getSettledSheet(last.league, last.id).catch(() => null));
  if (lastSheet) return lineupFromLastMatch(last.isHome ? lastSheet.home : lastSheet.away, squad);
  return getProbableLineup(team).catch(() => null);
}

/** Compositions corrigées par le staff. Une fois publiée, la feuille officielle l'emporte : seuls restent les absents déclarés. */
export function applyCustomLineup(lineups: MatchLineups, custom: Partial<MatchLineups> | null): MatchLineups {
  const pick = (current: ProbableLineup, edited: ProbableLineup | undefined): ProbableLineup =>
    !edited ? current : isOfficial(current.origin) ? { ...current, unavailable: edited.unavailable } : { ...edited, origin: "staff" };
  return { ...lineups, home: pick(lineups.home, custom?.home), away: pick(lineups.away, custom?.away) };
}

const readCustomLineup = (customization: MatchCustomizationData | null): Partial<MatchLineups> | null =>
  (customization?.customLineup as Partial<MatchLineups> | null | undefined) ?? null;

/** Compositions d'un match : officielles, sinon corrigées par le staff, sinon probables. */
export async function getMatchLineups(
  match: MatchView,
  last: { home: LastMatch | null; away: LastMatch | null },
  customization: MatchCustomizationData | null,
): Promise<MatchLineups | null> {
  const homeTeam = resolveTeamName(match.home_team_name);
  const awayTeam = resolveTeamName(match.away_team_name);
  const sheet = await getOfficialSheet(match);
  const [home, away] = await Promise.all([
    lineupOf(homeTeam, sheet?.home, last.home),
    lineupOf(awayTeam, sheet?.away, last.away),
  ]);
  if (!home || !away) return null;
  return applyCustomLineup({ home, away, homeTeam, awayTeam }, readCustomLineup(customization));
}

/**
 * Composition sur laquelle on note les joueurs : la feuille officielle, à défaut celle saisie par le
 * staff. Jamais un onze probable, qui ferait noter des joueurs restés sur le banc.
 */
export async function getPlayedLineup(
  match: MatchView,
  side: "home" | "away",
  loadCustomization: () => Promise<MatchCustomizationData | null>,
): Promise<ProbableLineup | null> {
  const sheet = await getOfficialSheet(match);
  if (sheet) {
    const squad = await getTeamRoster(resolveTeamName(side === "home" ? match.home_team_name : match.away_team_name)).catch(() => []);
    return officialLineup(sheet[side], squad);
  }
  return readCustomLineup(await loadCustomization())?.[side] ?? null;
}
