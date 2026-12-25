import { buildProbableLineup } from "@/src/lib/data/lineup";
import type { Formation, MatchLineups, ProbableLineup, RosterPlayer } from "@/src/lib/types/lineup";

/** Corrections d'une composition par le staff. Code pur : l'éditeur est dans `ProbableLineupsSection`. */

/** Tous les joueurs connus du club, absents compris. */
export function squadOf(lineup: ProbableLineup): RosterPlayer[] {
  const known = [
    ...lineup.starters.map((s) => s.player),
    ...lineup.substitutes,
    ...(lineup.allSquadPlayers ?? []),
    ...(lineup.unavailable ?? []).map((u) => u.player),
  ];
  return [...new Map(known.map((p) => [p.id, p])).values()];
}

/** Joueurs alignables : un absent déclaré doit d'abord être rétabli. */
export function availablePlayersOf(lineup: ProbableLineup): RosterPlayer[] {
  const absent = new Set((lineup.unavailable ?? []).map((u) => u.player.id));
  return squadOf(lineup).filter((p) => !absent.has(p.id));
}

/** Nouveau schéma : le onze est recomposé, sans les absents. */
export function withFormation(lineup: ProbableLineup, formation: Formation): ProbableLineup {
  const { starters, substitutes } = buildProbableLineup(availablePlayersOf(lineup), formation);
  return { ...lineup, formation, starters, substitutes, allSquadPlayers: squadOf(lineup) };
}

/** Remplace la composition d'une équipe par sa version corrigée, signée du staff. */
export function withStaffLineup(lineups: MatchLineups, side: "home" | "away", edited: ProbableLineup): MatchLineups {
  return { ...lineups, [side]: { ...edited, origin: "staff" } };
}

/** Ce qui s'enregistre : seulement les équipes corrigées, l'autre continue de suivre la source. */
export function staffLineups({ home, away }: MatchLineups): Partial<MatchLineups> {
  return { ...(home.origin === "staff" && { home }), ...(away.origin === "staff" && { away }) };
}
