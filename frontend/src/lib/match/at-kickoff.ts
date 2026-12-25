/**
 * Classement et forme tels qu'ils étaient au coup d'envoi, recalculés sur les matchs déjà joués.
 * Fonctions pures : les profils viennent de `season-stats.ts`, arrêtés à la date du match.
 */
import type { StandingRow } from "@/src/lib/types/standing";
import { tableOf, type TeamProfile } from "@/src/lib/preview/season-stats";
import { summarizeForm, type TeamFormData } from "@/src/lib/match/form";
import { isOmTeam, shortTeamName } from "@/src/lib/ui/teams";

const FORM_MATCHES = 5;

/** @param today classement du jour : la zone (Europe, relégation) ne dépend que du rang. */
export function standingsAtKickoff(league: readonly TeamProfile[], today: readonly StandingRow[]): StandingRow[] {
  const zones = new Map(today.map((row) => [row.rank, row.zone]));
  const profiles = new Map(league.map((p) => [p.team, p]));
  return tableOf(league).map(({ team, rank }) => ({
    ...profiles.get(team)!.overall,
    rank,
    clubName: team,
    isOm: isOmTeam(team),
    zone: zones.get(rank),
  }));
}

/** Les cinq derniers matchs de Ligue 1. */
export function formAtKickoff({ matches }: TeamProfile): TeamFormData {
  return summarizeForm(
    matches.slice(0, FORM_MATCHES).map((m) => ({
      id: m.id,
      date: m.date,
      opponent: m.opponent,
      opponentShort: shortTeamName(m.opponent),
      isHome: m.isHome,
      scoreFor: m.goalsFor,
      scoreAgainst: m.goalsAgainst,
      scoreFormatted: m.isHome ? `${m.goalsFor} - ${m.goalsAgainst}` : `${m.goalsAgainst} - ${m.goalsFor}`,
      result: m.result,
    })),
  );
}
