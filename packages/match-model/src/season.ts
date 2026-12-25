/**
 * Simulation de la fin de saison de Ligue 1 : où chaque club peut-il finir ?
 *
 * Chaque tirage joue tous les matchs restants puis établit le classement final avec le départage officiel.
 * Les forces des clubs sont tirées UNE fois par saison simulée, dans leur loi a posteriori : un club
 * surestimé l'est sur tous ses matchs restants. Tirer chaque match séparément sous-estimerait l'incertitude.
 * Non modélisé : l'évolution des forces en cours de route (mercato, blessures) et l'erreur sur μ, γ et ρ.
 */
import type { ModelParams } from "./params";
import { mulberry, normal } from "./random";

export interface SeasonPairing {
  home: string;
  away: string;
}

export interface SeasonScore extends SeasonPairing {
  homeGoals: number;
  awayGoals: number;
}

/** Graine des simulations de saison : fixe, pour que deux calculs sur les mêmes données donnent le même chiffre. */
export const SEASON_SEED = 20261225;
/** Erreur de simulation d'au plus 0,23 point (écart-type) sur une probabilité. */
export const SEASON_DRAWS = 50_000;

interface Row {
  points: number;
  goalDifference: number;
  goalsFor: number;
  wins: number;
  awayWins: number;
}

/** Bilan des matchs d'un championnat aller-retour. Les clubs sont désignés par leur indice. */
export class Season {
  readonly rows: Row[];
  /** Buts de `home` contre `away` à domicile : `goals[home * n + away]`, −1 si le match n'est pas joué. */
  private readonly homeGoals: Int16Array;
  private readonly awayGoals: Int16Array;

  constructor(readonly size: number) {
    this.rows = Array.from({ length: size }, () => ({ points: 0, goalDifference: 0, goalsFor: 0, wins: 0, awayWins: 0 }));
    this.homeGoals = new Int16Array(size * size).fill(-1);
    this.awayGoals = new Int16Array(size * size).fill(-1);
  }

  /** Repart de l'état de `source`. */
  copyFrom(source: Season): void {
    source.rows.forEach((row, i) => Object.assign(this.rows[i], row));
    this.homeGoals.set(source.homeGoals);
    this.awayGoals.set(source.awayGoals);
  }

  play(home: number, away: number, hg: number, ag: number): void {
    const h = this.rows[home];
    const a = this.rows[away];
    this.homeGoals[home * this.size + away] = hg;
    this.awayGoals[home * this.size + away] = ag;
    h.goalsFor += hg;
    a.goalsFor += ag;
    h.goalDifference += hg - ag;
    a.goalDifference += ag - hg;
    if (hg > ag) {
      h.points += 3;
      h.wins += 1;
    } else if (hg < ag) {
      a.points += 3;
      a.wins += 1;
      a.awayWins += 1;
    } else {
      h.points += 1;
      a.points += 1;
    }
  }

  /** Points et différence de buts entre les seuls clubs du groupe, ou null si l'un de leurs matchs manque. */
  private headToHead(group: readonly number[]): Map<number, { points: number; goalDifference: number }> | null {
    const table = new Map(group.map((team) => [team, { points: 0, goalDifference: 0 }]));
    for (const home of group) {
      for (const away of group) {
        if (home === away) continue;
        const hg = this.homeGoals[home * this.size + away];
        const ag = this.awayGoals[home * this.size + away];
        if (hg < 0) return null;
        const h = table.get(home)!;
        const a = table.get(away)!;
        h.goalDifference += hg - ag;
        a.goalDifference += ag - hg;
        if (hg >= ag) h.points += hg > ag ? 3 : 1;
        if (hg <= ag) a.points += hg < ag ? 3 : 1;
      }
    }
    return table;
  }

  /**
   * Classement, du premier au dernier, avec le départage de l'article 518 ter du règlement des compétitions
   * de la LFP 2026-2027 : différence de buts, points puis différence de buts entre les clubs à égalité
   * (seulement si tous leurs matchs sont joués), buts marqués, victoires, victoires à l'extérieur.
   * Le critère suivant, les cartons, n'est pas simulé : on passe directement au tirage au sort, le dernier.
   * https://www.lfp.fr/assets/26_27_Reglement_Competitions_08_09_2026_45d0881157.pdf
   */
  ranking(random: () => number): number[] {
    const { rows } = this;
    const order = rows.map((_, team) => team).sort((a, b) => rows[b].points - rows[a].points || rows[b].goalDifference - rows[a].goalDifference);
    for (let start = 0; start < order.length; ) {
      let end = start + 1;
      const first = rows[order[start]];
      while (end < order.length && rows[order[end]].points === first.points && rows[order[end]].goalDifference === first.goalDifference) end++;
      if (end - start > 1) {
        const group = order.slice(start, end);
        const direct = this.headToHead(group);
        const lot = new Map(group.map((team) => [team, random()]));
        group.sort(
          (a, b) =>
            (direct ? direct.get(b)!.points - direct.get(a)!.points || direct.get(b)!.goalDifference - direct.get(a)!.goalDifference : 0) ||
            rows[b].goalsFor - rows[a].goalsFor ||
            rows[b].wins - rows[a].wins ||
            rows[b].awayWins - rows[a].awayWins ||
            lot.get(a)! - lot.get(b)!,
        );
        order.splice(start, group.length, ...group);
      }
      start = end;
    }
    return order;
  }
}

function poisson(lambda: number, random: () => number): number {
  const limit = Math.exp(-lambda);
  let k = 0;
  let p = random();
  while (p > limit) {
    k++;
    p *= random();
  }
  return k;
}

/** Score tiré dans la loi de Dixon-Coles : deux Poisson, acceptés en proportion de la correction des petits scores. */
export function drawScore(lambdaHome: number, lambdaAway: number, rho: number, random: () => number): [number, number] {
  const tau00 = Math.max(0, 1 - lambdaHome * lambdaAway * rho);
  const tau01 = Math.max(0, 1 + lambdaHome * rho);
  const tau10 = Math.max(0, 1 + lambdaAway * rho);
  const tau11 = Math.max(0, 1 - rho);
  const bound = Math.max(1, tau00, tau01, tau10, tau11);
  for (;;) {
    const x = poisson(lambdaHome, random);
    const y = poisson(lambdaAway, random);
    const tau = x > 1 || y > 1 ? 1 : x === 0 ? (y === 0 ? tau00 : tau01) : y === 0 ? tau10 : tau11;
    if (random() * bound < tau) return [x, y];
  }
}

export interface SeasonInput {
  params: Pick<ModelParams, "league" | "teams">;
  teams: readonly string[];
  played: readonly SeasonScore[];
  /** Points à ajouter au bilan des matchs (négatif pour un retrait de points). */
  adjustments?: Readonly<Record<string, number>>;
  draws?: number;
  seed?: number;
}

/** Affiches d'un championnat aller-retour qui n'ont pas encore de résultat. */
export function remainingPairings(teams: readonly string[], played: readonly SeasonPairing[]): SeasonPairing[] {
  const done = new Set(played.map((m) => `${m.home}|${m.away}`));
  return teams.flatMap((home) => teams.filter((away) => away !== home && !done.has(`${home}|${away}`)).map((away) => ({ home, away })));
}

/**
 * Probabilité de chaque place finale : `ranks[club][i]` = probabilité de finir (i + 1)e.
 * Ne dépend pas de l'ordre des clubs ou des matchs reçus.
 */
export function simulateSeason(input: SeasonInput): Record<string, number[]> {
  const { params, draws = SEASON_DRAWS } = input;
  const teams = [...input.teams].sort();
  const index = new Map(teams.map((team, i) => [team, i]));
  const at = (team: string) => {
    const i = index.get(team);
    if (i === undefined) throw new Error(`Club hors de la saison : ${team}`);
    return i;
  };
  const strengths = teams.map((team) => {
    const strength = params.teams[team];
    if (!strength) throw new Error(`Club inconnu du modèle : ${team}`);
    return strength;
  });

  const start = new Season(teams.length);
  for (const m of input.played) start.play(at(m.home), at(m.away), m.homeGoals, m.awayGoals);
  for (const [team, points] of Object.entries(input.adjustments ?? {})) start.rows[at(team)].points += points;
  const remaining = remainingPairings(teams, input.played).map((m) => [at(m.home), at(m.away)] as const);

  const { mu, gamma, rho } = params.league;
  const random = mulberry(input.seed ?? SEASON_SEED);
  const counts = teams.map(() => new Array<number>(teams.length).fill(0));
  const season = new Season(teams.length);
  for (let draw = 0; draw < draws; draw++) {
    const att = strengths.map((s) => s.att + s.attSd * normal(random));
    const def = strengths.map((s) => s.def + s.defSd * normal(random));
    season.copyFrom(start);
    for (const [home, away] of remaining) {
      const [hg, ag] = drawScore(Math.exp(mu + gamma + att[home] + def[away]), Math.exp(mu + att[away] + def[home]), rho, random);
      season.play(home, away, hg, ag);
    }
    season.ranking(random).forEach((team, rank) => counts[team][rank]++);
  }
  return Object.fromEntries(teams.map((team, i) => [team, counts[i].map((n) => n / draws)]));
}
