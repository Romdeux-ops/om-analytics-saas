import type { MatchCustomizationData, MatchView } from "@om/db";
import { resolveTeamName } from "@/src/lib/data/lineup";
import { getOmSquadPageData } from "@/src/lib/data/squad";
import { hasContent } from "@/src/lib/lineup/edit";
import { emptyLineup, rosterFromSquad } from "@/src/lib/lineup/typed";
import type { MatchLineups, ProbableLineup } from "@/src/lib/types/lineup";
import { isOmTeam } from "@/src/lib/ui/teams";

/** Remplace les onze vides par ceux que le staff a saisis. */
export function applyCustomLineup(lineups: MatchLineups, custom: Partial<MatchLineups> | null): MatchLineups {
  const pick = (current: ProbableLineup, edited: ProbableLineup | undefined): ProbableLineup => {
    if (!edited || !hasContent(edited)) return current;
    const squad = edited.allSquadPlayers?.length ? edited.allSquadPlayers : current.allSquadPlayers;
    return { ...edited, allSquadPlayers: squad, origin: "staff" };
  };
  return { ...lineups, home: pick(lineups.home, custom?.home), away: pick(lineups.away, custom?.away) };
}

const readCustomLineup = (customization: MatchCustomizationData | null): Partial<MatchLineups> | null =>
  (customization?.customLineup as Partial<MatchLineups> | null | undefined) ?? null;

/**
 * Compositions d'un match : celles saisies par le staff, sinon des onze vides. Aucune source autorisée ne publie
 * les feuilles de match ; un fournisseur se brancherait ici.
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
