/**
 * Outils partagés par les évaluations hors ligne du modèle (`backtest.ts`, `favorites.ts`, `promoted.ts`) :
 * contexte de chaque match, prédictions sans fuite, pertes, intervalles et mise en forme.
 */
import type { EloConfig, EloRun } from "../src/elo";
import { fitDixonColes, matchLogRates, type FitConfig, type FitResult } from "../src/fit";
import { gridOutcome, predictiveGrid, scoreGrid, type ScoreGrid } from "../src/grid";
import { oddsPower, oddsProportional, seasonTeams, type HistoryMatch } from "../src/history";
import { asTriple, brier, logLoss, outcomeOf, rps, scoreLogLoss, type Outcome } from "../src/metrics";
import { ELO_BASE, eloPrior, fitEloGoalModel, runElo, toModelMatches, type EloGoalModel, type ModelMatch } from "../src/model";
import { blockBootstrap } from "../src/prospective";

export const WINDOW_DAYS = 1500;
export const BOOTSTRAP = 2000;

/** Grilles de réglages candidates, communes à toutes les évaluations. */
export const ELO_K_GRID = [10, 15, 20, 30];
export const PROMOTED_GRID = [1350, 1400, 1450, 1500];
export const HALF_LIFE_GRID = [365, 730, Infinity];
export const SIGMA_GRID = [0.06, 0.1, 0.15, 0.25, 0.4];

// ------------------------------------------------------------------ données
export interface Dataset {
  history: readonly HistoryMatch[];
  matches: readonly ModelMatch[];
  teamsBySeason: Record<string, string[]>;
  seasons: string[];
  /** Premier jour de match de chaque saison. */
  firstDay: Record<string, number>;
  outcome: Outcome[];
  /** Matchs déjà joués cette saison par le moins avancé des deux clubs. */
  playedBefore: number[];
  withPromoted: boolean[];
  /** Numéro de « journée » : matchs séparés de moins de deux jours du précédent. */
  block: number[];
}

export function createDataset(history: readonly HistoryMatch[]): Dataset {
  const matches = toModelMatches(history);
  const teamsBySeason = seasonTeams(history);
  const seasons = Object.keys(teamsBySeason).sort();
  const playedBefore: number[] = [];
  const withPromoted: boolean[] = [];
  const block: number[] = [];
  const count = new Map<string, number>();
  let season = "";
  let lastDay = -99;
  let blockId = -1;
  for (const m of matches) {
    if (m.season !== season) {
      season = m.season;
      count.clear();
      lastDay = -99;
    }
    const h = count.get(m.home) ?? 0;
    const a = count.get(m.away) ?? 0;
    playedBefore.push(Math.min(h, a));
    count.set(m.home, h + 1);
    count.set(m.away, a + 1);
    const previous = seasons[seasons.indexOf(season) - 1];
    withPromoted.push(!!previous && (!teamsBySeason[previous].includes(m.home) || !teamsBySeason[previous].includes(m.away)));
    if (m.day - lastDay >= 2) blockId++;
    lastDay = m.day;
    block.push(blockId);
  }
  return {
    history,
    matches,
    teamsBySeason,
    seasons,
    firstDay: Object.fromEntries(seasons.map((s) => [s, matches.find((m) => m.season === s)!.day])),
    outcome: matches.map((m) => outcomeOf(m.hg, m.ag)),
    playedBefore,
    withPromoted,
    block,
  };
}

/** Indices des matchs des saisons demandées, dans l'ordre chronologique. */
export function indicesOf(data: Dataset, seasons: readonly string[]): number[] {
  return data.matches.flatMap((m, i) => (seasons.includes(m.season) ? [i] : []));
}

/** Ce que le code d'évaluation a le droit de voir : les `matches` joués jusqu'à une date, rien au-delà. */
export interface View {
  data: Dataset;
  matches: readonly ModelMatch[];
  teamsBySeason: Record<string, string[]>;
}

export function viewUntil(data: Dataset, lastDay = Infinity): View {
  return {
    data,
    matches: data.matches.filter((m) => m.day <= lastDay),
    teamsBySeason: Object.fromEntries(Object.entries(data.teamsBySeason).filter(([s]) => data.firstDay[s] <= lastDay)),
  };
}

/** Garde-fou contre la fuite : un match hors de la vue ne peut être ni prédit ni évalué. */
export function assertVisible(view: View, i: number): void {
  if (i >= view.matches.length) throw new Error(`Fuite : accès au match ${i} (${view.data.matches[i].season}) hors de la vue autorisée.`);
}

// ------------------------------------------------------------------ prédictions
export type Triple = [number, number, number];
export interface Pred {
  p: Triple;
  grid?: ScoreGrid;
}
/** Prédictions rangées par indice de match. */
export type Preds = (Pred | undefined)[];

export interface EloContext {
  k: number;
  promoted: number;
  run: EloRun;
  goals: Record<string, EloGoalModel>;
}

export function makeElo(view: View, k: number, promoted: number, extra: Partial<EloConfig> = {}): EloContext {
  const run = runElo(view.matches, view.teamsBySeason, { ...ELO_BASE, k, promotedRating: promoted, ...extra });
  const known = Object.keys(view.teamsBySeason).sort();
  const goals = Object.fromEntries(known.slice(1).map((s) => [s, fitEloGoalModel(view.matches, run, view.data.firstDay[s], view.data.seasons[0])]));
  return { k, promoted, run, goals };
}

export function predictElo(view: View, ctx: EloContext, idx: readonly number[]): Preds {
  const out: Preds = new Array(view.data.matches.length);
  for (const i of idx) {
    assertVisible(view, i);
    const g = ctx.goals[view.matches[i].season];
    const x = (ctx.run.pre[i].home - ctx.run.pre[i].away) / 400;
    const grid = scoreGrid(Math.exp(g.home + g.beta * x), Math.exp(g.away - g.beta * x));
    out[i] = { p: asTriple(gridOutcome(grid)), grid };
  }
  return out;
}

export interface DcOptions extends Partial<FitConfig> {
  halfLifeDays: number;
  sigma: number;
  eloPrior: boolean;
}

/** Dixon-Coles réajusté à chaque jour de match sur les seuls matchs strictement antérieurs. */
export function predictDixonColes(view: View, ctx: EloContext, idx: readonly number[], opts: DcOptions): { plugin: Preds; predictive: Preds; last?: FitResult } {
  const plugin: Preds = new Array(view.data.matches.length);
  const predictive: Preds = new Array(view.data.matches.length);
  const { eloPrior: useElo, ...overrides } = opts;
  const cfg: FitConfig = { windowDays: WINDOW_DAYS, rho: true, covidGamma: true, ...overrides };
  let fit: FitResult | undefined;
  let day = -1;
  let season = "";
  for (const i of idx) {
    assertVisible(view, i);
    const m = view.matches[i];
    const teams = view.teamsBySeason[m.season];
    if (m.season !== season) {
      season = m.season;
      fit = undefined;
    }
    if (m.day !== day) {
      day = m.day;
      const prior = useElo ? eloPrior(ctx.run.snapshots.get(day)!, teams, ctx.goals[season].beta, ELO_BASE.initialRating) : { att: {}, def: {} };
      fit = fitDixonColes(view.matches, day, cfg, prior, teams, fit);
    }
    const r = matchLogRates(fit!, m.home, m.away, { covid: cfg.covidGamma && m.covid });
    const rest = fit!.rest;
    const logHome = r.logHome + (cfg.restEffect && m.shortRestHome ? rest : 0);
    const logAway = r.logAway + (cfg.restEffect && m.shortRestAway ? rest : 0);
    const g1 = scoreGrid(Math.exp(logHome), Math.exp(logAway), fit!.rho);
    const g2 = predictiveGrid(logHome, r.sdHome, logAway, r.sdAway, fit!.rho);
    plugin[i] = { p: asTriple(gridOutcome(g1)), grid: g1 };
    predictive[i] = { p: asTriple(gridOutcome(g2)), grid: g2 };
  }
  return { plugin, predictive, last: fit };
}

export function predictOdds(data: Dataset, idx: readonly number[], method: "proportional" | "power"): Preds {
  const out: Preds = new Array(data.matches.length);
  for (const i of idx) {
    const o = data.history[i].odds;
    if (o) out[i] = { p: method === "power" ? oddsPower(o) : oddsProportional(o) };
  }
  return out;
}

/** Recalibrage par puissance : p^k renormalisé (k < 1 rapproche les trois issues). */
export function powerTransform(p: Triple, k: number): Triple {
  const q = p.map((x) => x ** k);
  const s = q[0] + q[1] + q[2];
  return [q[0] / s, q[1] / s, q[2] / s];
}

/** Applique une correction aux probabilités 1/N/2 (la grille de scores, non corrigée, est retirée). */
export const mapPreds = (preds: Preds, transform: (p: Triple) => Triple): Preds => preds.map((pr) => pr && { p: transform(pr.p) });

// ------------------------------------------------------------------ mesures
export type Metric = "rps" | "logloss" | "brier" | "score";

export function lossOf(view: View, pr: Pred, i: number, metric: Metric): number {
  assertVisible(view, i);
  const outcome = view.data.outcome[i];
  if (metric === "rps") return rps(pr.p, outcome);
  if (metric === "logloss") return logLoss(pr.p, outcome);
  if (metric === "brier") return brier(pr.p, outcome);
  return pr.grid ? scoreLogLoss(pr.grid, view.matches[i].hg, view.matches[i].ag) : NaN;
}

export function meanLoss(view: View, preds: Preds, idx: readonly number[], metric: Metric): number {
  let s = 0;
  for (const i of idx) s += lossOf(view, preds[i]!, i, metric);
  return s / idx.length;
}

export interface Interval {
  mean: number;
  lo: number;
  hi: number;
}

/** Différence moyenne de perte (a − b) et intervalle à 95 % par bootstrap apparié par blocs de journées. */
export function lossDifference(view: View, a: Preds, b: Preds, idx: readonly number[], metric: Metric): Interval {
  return blockBootstrap(
    idx.map((i) => lossOf(view, a[i]!, i, metric) - lossOf(view, b[i]!, i, metric)),
    idx.map((i) => String(view.data.block[i])),
    BOOTSTRAP,
  );
}

// ------------------------------------------------------------------ mise en forme
export const f4 = (x: number) => (Number.isNaN(x) ? "—" : x.toFixed(4).replace(".", ","));
export const signed = (x: number, digits = 4) => `${x >= 0 ? "+" : "−"}${Math.abs(x).toFixed(digits).replace(".", ",")}`;
export const ci = (d: Interval) => `${signed(d.mean)} [${signed(d.lo)} ; ${signed(d.hi)}]`;
export const pct = (x: number) => (100 * x).toFixed(1).replace(".", ",");
/** Écart de probabilités, en points de pourcentage. */
export const ciPoints = (d: Interval) => `${signed(100 * d.mean, 1)} [${signed(100 * d.lo, 1)} ; ${signed(100 * d.hi, 1)}]`;
export const halfLifeLabel = (h: number) => (h === Infinity ? "aucune" : `${h} j`);

/** Rapport Markdown accumulé et affiché au fil de l'eau. */
export function createReport() {
  const lines: string[] = [];
  const say = (line = "") => {
    lines.push(line);
    console.log(line);
  };
  const table = (header: string[], rows: string[][]) => {
    say(`| ${header.join(" | ")} |`);
    say(`|${header.map(() => "---").join("|")}|`);
    for (const row of rows) say(`| ${row.join(" | ")} |`);
    say();
  };
  return { say, table, markdown: () => `${lines.join("\n")}\n` };
}
