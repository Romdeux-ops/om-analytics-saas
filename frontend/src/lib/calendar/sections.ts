/**
 * Découpage du calendrier autour d'aujourd'hui. Code pur : le résultat fait passer un match au passé. L'horloge ne sert
 * qu'aux compétitions sans résultats automatiques.
 */
import { isResultMissing } from "@/src/lib/match/tracking";
import type { CalendarFixture } from "@/src/lib/types/fixture";

export const UPCOMING_SIZE = 5;

export interface CalendarSections {
  /** Matchs joués avant le dernier résultat. */
  earlier: CalendarFixture[];
  lastResult: CalendarFixture | null;
  /** Matchs passés dont le résultat n'arrive plus. */
  missing: CalendarFixture[];
  /** Les prochains matchs datés. */
  upcoming: CalendarFixture[];
  /** Reportés sans nouvelle date : leur ancienne date ne doit pas les faire passer pour les prochains. */
  postponed: CalendarFixture[];
  /** Le reste de la saison. */
  later: CalendarFixture[];
}

/** `fixtures` est attendu dans l'ordre des dates, comme le renvoient `getOmFixtures` et `getAllOmFixtures`. */
export function splitFixtures(fixtures: readonly CalendarFixture[], now = Date.now()): CalendarSections {
  const played = fixtures.filter((f) => f.played);
  const dated = fixtures.filter((f) => !f.played && !f.postponed && !isResultMissing(f, now));
  return {
    earlier: played.slice(0, -1),
    lastResult: played.at(-1) ?? null,
    missing: fixtures.filter((f) => isResultMissing(f, now)),
    upcoming: dated.slice(0, UPCOMING_SIZE),
    postponed: fixtures.filter((f) => !f.played && f.postponed),
    later: dated.slice(UPCOMING_SIZE),
  };
}
