/**
 * Remplacements d'une équipe dont l'entraîneur a été étudié. À chaque minute, il ouvre ou non une fenêtre, puis
 * tire les joueurs un par un. Il ne connaît que le score du moment, jamais la suite du match.
 */
import type { Rng } from "../rng";
import { MAX_CHANGES, MAX_WINDOWS, MIN_ON_PITCH, type Substitution, type SubstitutionContext, type SubstitutionPolicy } from "../substitutions";
import type { SimPlayer } from "../types";
import { enterWeight, HALF_TIME, isTooSoon, LAST_MINUTE, leaveWeight, openingProbability, roleOf, scoreState } from "./model";
import type { CoachHabits } from "./types";

/** Minutes possibles d'une sortie sur blessure avant la pause. Choisi : deux cas ne disent pas quand elles tombent. */
const INJURY_MINUTES = [10, 44] as const;

export function habitPolicy(habits: CoachHabits, isHome: boolean, rng: Rng): SubstitutionPolicy {
  const secondHalf = Array.from({ length: LAST_MINUTE - HALF_TIME + 1 }, (_, i) => HALF_TIME + i);
  const injured = rng.chance(habits.timing.firstHalfInjury.probability);
  let windows = 0;
  let made = 0;
  let lastWindow: number | null = null;

  const isDefender = (p: SimPlayer) => ["CB", "FB"].includes(roleOf(habits, p));

  /** `forced` : un blessé sort, l'entraîneur ne choisit que l'entrant. */
  function choose({ onPitch, bench, enteredIds, lead }: SubstitutionContext, forced: boolean): Substitution | null {
    const outfield = onPitch.filter((p) => p.position !== "GK");
    const reserves = bench.filter((p) => p.position !== "GK");
    const defenders = outfield.filter(isDefender).length;
    const optionsFor = (out: SimPlayer) => (isDefender(out) && defenders <= MIN_ON_PITCH.DEF ? reserves.filter(isDefender) : reserves);
    const out = rng.weighted(
      outfield.filter((p) => !enteredIds.has(p.id) && optionsFor(p).length > 0),
      (p) => (forced ? 1 : leaveWeight(habits, p, lead)),
    );
    const incoming = out && rng.weighted(optionsFor(out), (p) => enterWeight(habits, out, p, lead));
    return out && incoming ? { out, incoming } : null;
  }

  return {
    minutes: injured ? [rng.int(...INJURY_MINUTES), ...secondHalf] : secondHalf,
    decide(context) {
      const { minute, lead } = context;
      const forced = minute < HALF_TIME;
      if (made >= MAX_CHANGES || (windows >= MAX_WINDOWS && minute !== HALF_TIME)) return [];
      if (isTooSoon(habits.timing, minute, lastWindow)) return [];
      if (!forced && !rng.chance(openingProbability(habits.timing, { minute, lead, isHome, windowsUsed: windows }))) return [];

      const wanted = forced ? 1 : rng.weighted([1, 2, 3], (size) => habits.groupSize[scoreState(lead)].weights[size - 1])!;
      const changes: Substitution[] = [];
      let { onPitch, bench } = context;
      const enteredIds = new Set(context.enteredIds);
      while (changes.length < Math.min(wanted, MAX_CHANGES - made)) {
        const change = choose({ onPitch, bench, enteredIds, minute, lead }, forced);
        if (!change) break;
        changes.push(change);
        enteredIds.add(change.incoming.id);
        onPitch = onPitch.map((p) => (p.id === change.out.id ? change.incoming : p));
        bench = bench.filter((p) => p.id !== change.incoming.id);
      }
      made += changes.length;
      if (changes.length > 0) {
        lastWindow = minute;
        if (minute !== HALF_TIME) windows += 1;
      }
      return changes;
    },
  };
}
