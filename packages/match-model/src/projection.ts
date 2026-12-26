/**
 * Projection des points de Ligue 1 : et si chaque club gardait son rythme jusqu'à la fin ?
 *
 * Le rythme (points par match) est prolongé sur les matchs restants, avec une marge d'erreur mesurée sur les
 * saisons passées. Ni l'adversaire ni le calendrier restant n'entrent en compte. C'est elle qui est publiée,
 * et non la simulation match par match (`season.ts`), qui n'a pas fait mieux : `docs/course-europe-resultats.md`.
 */
import { seasonTeams, type HistoryMatch } from "./history";
import { mulberry, normal } from "./random";
import { SEASON_DRAWS, SEASON_SEED } from "./season";

export interface ProjectedClub {
  club: string;
  rank: number;
  points: number;
  /** Points gagnés sur le terrain, s'ils diffèrent de `points` : un retrait ne ralentit pas le rythme du club. */
  earned?: number;
  played: number;
  goalDifference: number;
}

/** Écart-type de (rythme des `rest` matchs suivants − rythme des `played` premiers), en points par match. */
export type PaceError = (played: number, rest: number) => number;

/** Mesure l'erreur du rythme sur les saisons complètes strictement antérieures à `season`. */
export function learnPaceError(history: readonly HistoryMatch[], season: string): PaceError {
  const teams = seasonTeams(history);
  const runs: number[][] = [];
  for (const past of Object.keys(teams).filter((s) => s < season)) {
    const matches = history.filter((m) => m.season === past);
    // Une saison interrompue (2019-20) n'a pas de fin à comparer.
    if (matches.length !== teams[past].length * (teams[past].length - 1)) continue;
    for (const club of teams[past]) {
      runs.push(matches.flatMap((m) => {
        if (m.home !== club && m.away !== club) return [];
        const margin = m.home === club ? m.hg - m.ag : m.ag - m.hg;
        return [margin > 0 ? 3 : margin === 0 ? 1 : 0];
      }));
    }
  }
  const mean = (values: readonly number[]) => values.reduce((a, b) => a + b, 0) / values.length;
  const known = new Map<string, number>();
  return (played, rest) => {
    const key = `${played}|${rest}`;
    const cached = known.get(key);
    if (cached !== undefined) return cached;
    const errors = runs.filter((run) => run.length >= played + rest).map((run) => mean(run.slice(played, played + rest)) - mean(run.slice(0, played)));
    if (errors.length === 0) throw new Error(`Aucune saison passée pour mesurer l'erreur du rythme (${played} joués, ${rest} à jouer).`);
    const error = Math.sqrt(mean(errors.map((e) => e * e)));
    known.set(key, error);
    return error;
  };
}

export interface ProjectionInput {
  clubs: readonly ProjectedClub[];
  /** Nombre de places visées, en partant de la première. */
  places: number;
  paceError: PaceError;
  draws?: number;
  seed?: number;
}

/** Probabilité, pour chaque club, de finir dans les `places` premiers d'un championnat aller-retour. */
export function projectTopPlaces({ clubs, places, paceError, draws = SEASON_DRAWS, seed = SEASON_SEED }: ProjectionInput): Record<string, number> {
  const rounds = 2 * (clubs.length - 1);
  const rows = [...clubs].sort((a, b) => (a.club < b.club ? -1 : 1)).map((row) => {
    const rest = rounds - row.played;
    if (row.played === 0 || rest < 0) throw new Error(`${row.club} : ${row.played} match(s) joué(s), projection impossible.`);
    return { ...row, rest, pace: (row.earned ?? row.points) / row.played, error: rest > 0 ? paceError(row.played, rest) : 0 };
  });
  const random = mulberry(seed);
  const hits = rows.map(() => 0);
  for (let draw = 0; draw < draws; draw++) {
    // Total entier et atteignable : au moins les points acquis, au plus une victoire à chaque match restant.
    const totals = rows.map((r) => {
      const gain = Math.round(r.rest * (r.pace + r.error * normal(random)));
      return r.points + Math.min(3 * r.rest, Math.max(0, gain));
    });
    // À égalité, différence de buts actuelle, puis classement officiel actuel.
    [...rows.keys()]
      .sort((a, b) => totals[b] - totals[a] || rows[b].goalDifference - rows[a].goalDifference || rows[a].rank - rows[b].rank)
      .slice(0, places)
      .forEach((i) => hits[i]++);
  }
  return Object.fromEntries(rows.map((r, i) => [r.club, hits[i] / draws]));
}
