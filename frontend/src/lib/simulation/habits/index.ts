/**
 * Habitudes connues, par club. Pour étudier un autre club : lancer `scripts/study-substitutions.ts` après y avoir
 * décrit le club, puis ajouter ici le fichier produit. Le moteur n'a rien à savoir de plus.
 */
import type { Rng } from "../rng";
import { generalPolicy, type SubstitutionPolicy } from "../substitutions";
import type { SimTeam } from "../types";
import marseille from "./marseille.json";
import { habitPolicy } from "./policy";
import type { CoachHabits } from "./types";

const KNOWN: readonly CoachHabits[] = [marseille as unknown as CoachHabits];

const normalize = (name: string) => name.normalize("NFD").replace(/\p{M}/gu, "").trim().toLowerCase();

/**
 * Habitudes à appliquer à un club, ou rien. Elles sont celles d'un homme : si le site connaît un autre entraîneur,
 * on revient aux règles générales jusqu'à la prochaine étude. Entraîneur inconnu : on suppose qu'il n'a pas changé.
 */
export function habitsFor(club: string, coach?: string | null): CoachHabits | undefined {
  const habits = KNOWN.find((h) => h.club === club);
  return habits && (!coach || normalize(coach) === normalize(habits.coach)) ? habits : undefined;
}

/** Politique de remplacement d'une équipe : la sienne si elle a été étudiée, sinon les règles générales. */
export function policyOf(team: SimTeam, isHome: boolean, rng: Rng): SubstitutionPolicy {
  return team.habits && team.bench.length > 0 ? habitPolicy(team.habits, isHome, rng) : generalPolicy(rng, team.bench.length);
}
