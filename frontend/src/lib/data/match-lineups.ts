import type { MatchCustomizationData, MatchView } from "@om/db";
import { resolveTeamName } from "@/src/lib/data/lineup";
import { getOmSquadPageData } from "@/src/lib/data/squad";
import { isOfficial } from "@/src/lib/lineup/origin";
import { emptyLineup, hasStarters, rosterFromSquad } from "@/src/lib/lineup/typed";
import type { MatchLineups, ProbableLineup } from "@/src/lib/types/lineup";
import { isOmTeam } from "@/src/lib/ui/teams";

/** Compositions saisies par le staff. Une feuille officielle l'emporterait : seuls resteraient les absents déclarés. */
export function applyCustomLineup(lineups: MatchLineups, custom: Partial<MatchLineups> | null): MatchLineups {
  const pick = (current: ProbableLineup, edited: ProbableLineup | undefined): ProbableLineup => {
    // L'autre équipe est enregistrée en même temps, même restée vide.
    if (!edited || (!hasStarters(edited) && !edited.unavailable?.length)) return current;
    if (isOfficial(current.origin)) return { ...current, unavailable: edited.unavailable };
    const squad = edited.allSquadPlayers?.length ? edited.allSquadPlayers : current.allSquadPlayers;
    return { ...edited, allSquadPlayers: squad, origin: "staff" };
  };
  return { ...lineups, home: pick(lineups.home, custom?.home), away: pick(lineups.away, custom?.away) };
}

const readCustomLineup = (customization: MatchCustomizationData | null): Partial<MatchLineups> | null =>
  (customization?.customLineup as Partial<MatchLineups> | null | undefined) ?? null;

/**
 * Compositions d'un match : celles saisies par le staff, sinon des onze vides. Aucune source autorisée ne publie
 * les feuilles de match ; un fournisseur se brancherait ici (`officialLineup`, `lineupFromLastMatch`).
 */
export async function getMatchLineups(match: MatchView, customization: MatchCustomizationData | null): Promise<MatchLineups> {
  const homeTeam = resolveTeamName(match.home_team_name);
  const awayTeam = resolveTeamName(match.away_team_name);
  const squad = await getOmSquadPageData()
    .then((data) => rosterFromSquad(data.squad))
    .catch(() => []);
  const blank = (team: string) => emptyLineup(isOmTeam(team) ? squad : []);
  return applyCustomLineup({ home: blank(homeTeam), away: blank(awayTeam), homeTeam, awayTeam }, readCustomLineup(customization));
}

/** Composition sur laquelle on note les joueurs : celle saisie par le staff. */
export async function getPlayedLineup(
  side: "home" | "away",
  loadCustomization: () => Promise<MatchCustomizationData | null>,
): Promise<ProbableLineup | null> {
  return readCustomLineup(await loadCustomization())?.[side] ?? null;
}
