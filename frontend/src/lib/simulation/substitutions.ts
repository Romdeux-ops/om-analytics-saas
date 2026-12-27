/**
 * Remplacements simulés : quand, qui sort, qui entre.
 *
 * Une `SubstitutionPolicy` décide pour une équipe. Ce fichier contient le contrat, les règles du jeu et la
 * politique GÉNÉRALE, celle de toute équipe dont on n'a pas étudié les habitudes. Une équipe étudiée a la
 * sienne dans `habits/`. Aucune n'agit sur le score ni sur les probabilités.
 *
 * Les règles générales sont CHOISIES, pas mesurées :
 *   - un joueur entré en jeu ne ressort pas ;
 *   - poste pour poste tant que le score ne commande rien ;
 *   - à partir de `SCORE_MATTERS_FROM`, l'équipe menée peut avancer d'une ligne (un milieu pour un
 *     défenseur, un attaquant pour un milieu) et celle qui mène reculer d'une ligne ;
 *   - une ligne ne descend jamais sous `MIN_ON_PITCH` par choix tactique.
 */
import type { Rng } from "./rng";
import type { SimPlayer } from "./types";

/**
 * Ligue 1 (LFP, 2025-26, titre des remplacements), Europa League (UEFA, 2026/27, article 56), Coupe de France :
 * cinq changements en trois arrêts de jeu au plus, la mi-temps ne comptant pas comme un arrêt.
 */
export const MAX_CHANGES = 5;
export const MAX_WINDOWS = 3;

type Line = Exclude<SimPlayer["position"], "GK">;
/** 1 = l'équipe avance d'une ligne, -1 = elle recule, 0 = poste pour poste. */
type Shift = -1 | 0 | 1;

const WINDOW_MINUTES = [56, 60, 64, 68, 71, 75, 79, 84];
export const SCORE_MATTERS_FROM = 70;
export const MIN_ON_PITCH: Record<Line, number> = { DEF: 3, MID: 2, FWD: 1 };

const LINE_RANK: Record<Line, number> = { DEF: 0, MID: 1, FWD: 2 };
/** Propension à sortir selon le poste : menée, une équipe garde ses attaquants ; devant, ses défenseurs. */
const OUT_WEIGHT: Record<Shift, Record<Line, number>> = {
  [-1]: { DEF: 0.4, MID: 1.2, FWD: 2.4 },
  0: { DEF: 0.8, MID: 1.4, FWD: 1.8 },
  1: { DEF: 1.6, MID: 1.6, FWD: 0.6 },
};

/** Minute de chaque changement d'une équipe : 3 à 5 joueurs, sur 2 ou 3 fenêtres. */
export function planSubstitutions(rng: Rng, benchSize: number): number[] {
  if (benchSize === 0) return [];
  const windows = rng.shuffle(WINDOW_MINUTES).slice(0, rng.int(2, 3));
  let remaining = Math.min(rng.int(3, 5), benchSize);
  return windows.flatMap((minute, i) => {
    const count = i === windows.length - 1 ? remaining : Math.min(remaining, rng.int(1, 2));
    remaining -= count;
    return new Array<number>(count).fill(minute);
  });
}

export interface SubstitutionContext {
  onPitch: readonly SimPlayer[];
  bench: readonly SimPlayer[];
  /** Joueurs déjà entrés en jeu : ils ne ressortent pas. */
  enteredIds: ReadonlySet<string>;
  minute: number;
  /** Écart au score de l'équipe qui change : négatif si elle est menée. */
  lead: number;
}

const isOutfield = (p: SimPlayer): p is SimPlayer & { position: Line } => p.position !== "GK";

export interface Substitution {
  out: SimPlayer;
  incoming: SimPlayer;
}

/** Tirage propre à une équipe et à un match : une politique peut y garder ce qu'elle a déjà fait. */
export interface SubstitutionPolicy {
  /** Minutes où l'entraîneur regarde son banc, dans l'ordre (46 : mi-temps, 92 : 90+2). Une minute peut revenir. */
  minutes: readonly number[];
  /** Changements décidés à cette minute, souvent aucun. Appelée une fois par minute annoncée. */
  decide(context: SubstitutionContext): Substitution[];
}

export function generalPolicy(rng: Rng, benchSize: number): SubstitutionPolicy {
  return {
    minutes: planSubstitutions(rng, benchSize),
    decide(context) {
      const change = chooseSubstitution(rng, context);
      return change ? [change] : [];
    },
  };
}

/** Un changement, ou null si aucun joueur ne peut sortir ou entrer. */
export function chooseSubstitution(
  rng: Rng,
  { onPitch, bench, enteredIds, minute, lead }: SubstitutionContext,
): Substitution | null {
  const wanted: Shift = minute < SCORE_MATTERS_FROM || lead === 0 ? 0 : lead < 0 ? 1 : -1;
  const outfield = onPitch.filter(isOutfield);
  const reserves = bench.filter(isOutfield);

  const optionsFor = (out: SimPlayer & { position: Line }) => {
    const canLeaveLine = outfield.filter((p) => p.position === out.position).length > MIN_ON_PITCH[out.position];
    const shiftOf = (p: { position: Line }) => LINE_RANK[p.position] - LINE_RANK[out.position];
    const preferred = reserves.filter((p) => shiftOf(p) === 0 || (canLeaveLine && shiftOf(p) === wanted));
    // Banc épuisé à ce poste : on dépanne avec la ligne voisine plutôt que de renoncer au changement.
    return preferred.length > 0 || !canLeaveLine ? preferred : reserves.filter((p) => Math.abs(shiftOf(p)) === 1);
  };

  const candidates = outfield
    .filter((p) => !enteredIds.has(p.id))
    .map((out) => ({ out, options: optionsFor(out) }))
    .filter(({ options }) => options.length > 0);
  const chosen = rng.weighted(candidates, ({ out }) => OUT_WEIGHT[wanted][out.position]);
  if (!chosen) return null;
  // Les remplaçants les plus utilisés cette saison entrent en priorité.
  const incoming = rng.weighted(chosen.options, (p) => 1 + (p.seasonAppearances ?? 0));
  return incoming ? { out: chosen.out, incoming } : null;
}
