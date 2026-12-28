/**
 * Où en est un match : avant, pendant, après. Code pur.
 *
 * Seul un résultat publié par une source fait passer à « après » : le drapeau `played` et le score de
 * `matches` peuvent venir d'une simulation.
 */
import { RATING_OPENS_AFTER_MS } from "@/src/lib/predictions/constants";
import { hasKickedOff, type MatchTiming } from "@/src/lib/predictions/window";

/**
 * Matchs encore à jouer, dans l'ordre reçu : ni commencés, ni reportés (un report garde son ancienne date).
 * Le premier des matchs simulables est le seul ouvert à la simulation. Un match commencé reste « à jouer » en base
 * jusqu'à la synchro, et une liste en cache peut dater de quelques secondes : on revérifie donc ici.
 */
export function matchesAhead<T extends MatchTiming>(matches: readonly T[], now = Date.now()): T[] {
  return matches.filter((match) => !match.postponed && !hasKickedOff(match, now));
}

export type MatchPhase = "before" | "during" | "after";

export interface MatchMoment {
  phase: MatchPhase;
  /** Le match devrait être fini, mais aucune source n'a encore publié le résultat. */
  resultPending: boolean;
}

const HALF_DAY_MS = 12 * 3_600_000;

export function matchMoment(
  match: MatchTiming & { time_tbd: boolean },
  hasResult: boolean,
  now = Date.now(),
): MatchMoment {
  if (hasResult) return { phase: "after", resultPending: false };
  // Horaire inconnu : la base retient midi. On attend la fin de la journée pour dire que le match a commencé.
  const kickoff = new Date(new Date(match.date).getTime() + (match.time_tbd ? HALF_DAY_MS : 0));
  if (!hasKickedOff({ date: kickoff, postponed: match.postponed }, now)) return { phase: "before", resultPending: false };
  return { phase: "during", resultPending: now >= kickoff.getTime() + RATING_OPENS_AFTER_MS };
}
