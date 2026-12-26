import { buildLineup, FORMATION_SLOTS, type FormationSlot } from "@/src/lib/data/lineup";
import type { Formation, LineupSlot, MatchLineups, ProbableLineup, RosterPlayer } from "@/src/lib/types/lineup";

/** Saisie d'une composition par le staff. Code pur : l'éditeur est dans `ProbableLineupsSection`. */

export const STARTERS = 11;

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

/** Les mêmes onze sur un autre schéma : même poste, même côté, même ligne, puis qui reste. */
function rearrange(starters: readonly LineupSlot[], slots: readonly FormationSlot[]): LineupSlot[] {
  const left = [...starters];
  const sideOf = (role: string) => (/^[LR]/.test(role) ? role[0] : null);
  const fits: ((from: LineupSlot, to: FormationSlot) => boolean)[] = [
    (from, to) => from.role === to.role,
    (from, to) => sideOf(from.role) !== null && sideOf(from.role) === sideOf(to.role),
    (from, to) => from.player.position === to.position,
    () => true,
  ];
  const placed: (LineupSlot | undefined)[] = slots.map(() => undefined);
  for (const fit of fits) {
    slots.forEach((slot, i) => {
      const index = placed[i] ? -1 : left.findIndex((from) => fit(from, slot));
      if (index !== -1) placed[i] = left.splice(index, 1)[0];
    });
  }
  return slots.map(({ role, x, y }, i) => ({ player: placed[i]!.player, role, x, y }));
}

/** Nouveau schéma : les onze saisis restent titulaires. Sans onze complet et disponible, il est proposé depuis l'effectif. */
export function withFormation(lineup: ProbableLineup, formation: Formation): ProbableLineup {
  const available = availablePlayersOf(lineup);
  const ids = new Set(available.map((p) => p.id));
  const eleven = lineup.starters.filter((s) => ids.has(s.player.id));
  const next =
    eleven.length === STARTERS
      ? { starters: rearrange(eleven, FORMATION_SLOTS[formation]), substitutes: lineup.substitutes }
      : buildLineup(available, formation);
  return { ...lineup, ...next, formation, allSquadPlayers: squadOf(lineup) };
}

/** Remplace la composition d'une équipe par sa version corrigée, signée du staff. */
export function withStaffLineup(lineups: MatchLineups, side: "home" | "away", edited: ProbableLineup): MatchLineups {
  return { ...lineups, [side]: { ...edited, origin: "staff" } };
}

/** Un onze ou un absent : sinon, il n'y a rien à montrer ni à enregistrer. */
export const hasContent = (lineup: ProbableLineup): boolean => lineup.starters.length > 0 || (lineup.unavailable ?? []).length > 0;

/** Ce qui s'enregistre : seulement les équipes saisies. */
export function staffLineups({ home, away }: MatchLineups): Partial<MatchLineups> {
  const isSaved = (lineup: ProbableLineup) => lineup.origin === "staff" && hasContent(lineup);
  return { ...(isSaved(home) && { home }), ...(isSaved(away) && { away }) };
}
