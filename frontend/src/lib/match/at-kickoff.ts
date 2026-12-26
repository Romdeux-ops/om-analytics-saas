/**
 * Classement et forme tels qu'ils étaient au coup d'envoi, recalculés sur les matchs déjà joués.
 * Fonctions pures : les profils viennent de `season-stats.ts`, arrêtés à la date du match.
 */
import { applyPointAdjustments, type PointAdjustment } from "@om/db/point-adjustments";
import type { CompetitionId } from "@/src/lib/types/competition";
import type { StandingRow } from "@/src/lib/types/standing";
import { tableOf, type SeasonMatch, type TeamProfile } from "@/src/lib/preview/season-stats";
import { summarizeForm, type TeamFormData } from "@/src/lib/data/team-form";
import { isOmTeam, shortTeamName } from "@/src/lib/ui/teams";

/** Phase de ligue de l'Europa League : huit matchs par club, puis les tours à élimination directe. */
const LEAGUE_PHASE_MATCHES = 8;
const FORM_MATCHES = 5;

/** Matchs qui comptent au classement : les tours à élimination directe n'y rapportent pas de points. */
export function leaguePhaseOf(matches: readonly SeasonMatch[]): SeasonMatch[] {
  const played = new Map<string, number>();
  return [...matches]
    .sort((a, b) => a.date.localeCompare(b.date))
    .filter(({ home, away }) => {
      const counts = [home, away].map((team) => (played.get(team) ?? 0) + 1);
      if (Math.max(...counts) > LEAGUE_PHASE_MATCHES) return false;
      played.set(home, counts[0]).set(away, counts[1]);
      return true;
    });
}

/**
 * @param today classement du jour : la zone (Europe, relégation) ne dépend que du rang.
 * @param adjustments retraits de points en vigueur au coup d'envoi (Ligue 1).
 */
export function standingsAtKickoff(
  league: readonly TeamProfile[],
  today: readonly StandingRow[],
  adjustments: readonly PointAdjustment[] = [],
): StandingRow[] {
  const zones = new Map(today.map((row) => [row.rank, row.zone]));
  const profiles = new Map(league.map((p) => [p.team, p]));
  const rows = tableOf(league).map(({ team, rank }) => ({
    ...profiles.get(team)!.overall,
    rank,
    clubName: team,
    isOm: isOmTeam(team),
  }));
  return applyPointAdjustments(rows, adjustments).map((row) => ({ ...row, zone: zones.get(row.rank) }));
}

/** Même contenu que la forme du jour : cinq matchs en Ligue 1, tous les matchs en Europa League. */
export function formAtKickoff({ team, matches }: TeamProfile, competition: CompetitionId): TeamFormData {
  const isEuropa = competition === "europa";
  return summarizeForm(
    team,
    team,
    matches.slice(0, isEuropa ? undefined : FORM_MATCHES).map((m) => ({
      id: m.id,
      date: m.date,
      opponent: m.opponent,
      opponentShort: shortTeamName(m.opponent),
      isHome: m.isHome,
      scoreFor: m.goalsFor,
      scoreAgainst: m.goalsAgainst,
      scoreFormatted: m.isHome ? `${m.goalsFor} - ${m.goalsAgainst}` : `${m.goalsAgainst} - ${m.goalsFor}`,
      result: m.result,
      competition: isEuropa ? "Europa League" : "Ligue 1",
    })),
  );
}
