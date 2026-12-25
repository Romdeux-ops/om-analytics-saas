/**
 * Évaluation « pas à pas » : pour chaque saison, les réglages sont rechoisis sur les seules saisons
 * précédentes, avec les mêmes grilles et le même critère (RPS) que le backtest de référence.
 * Les saisons sont prédites en parallèle : chaque prédiction ne dépend que des matchs antérieurs.
 */
import { cpus } from "node:os";
import {
  ELO_K_GRID,
  HALF_LIFE_GRID,
  PROMOTED_GRID,
  SIGMA_GRID,
  indicesOf,
  makeElo,
  meanLoss,
  predictElo,
  type Preds,
  type Triple,
  type View,
} from "./evaluation";

export interface Settings {
  eloK: number;
  promoted: number;
  halfLifeDays: number;
  sigma: number;
}

export interface SeasonTask {
  id: number;
  season: string;
  settings: Settings;
}

export interface SeasonResult {
  id: number;
  probabilities: Triple[];
}

export interface Fold {
  season: string;
  /** Saisons antérieures ayant servi au choix. */
  tuning: string[];
  settings: Settings;
  /** Prédictions des saisons de réglage ET de la saison testée, avec les réglages de cette étape. */
  preds: Preds;
}

/** Au plus la moitié des cœurs logiques, et jamais plus de six : l'ordinateur reste utilisable. */
const WORKERS = Math.max(1, Math.min(6, Math.floor(cpus().length / 2)));
const settingsKey = (s: Settings) => `${s.eloK}|${s.promoted}|${s.halfLifeDays}|${s.sigma}`;

/** Prédit chaque saison avec chaque jeu de réglages ; renvoie les prédictions par jeu de réglages. */
export async function predictSeasons(view: View, jobs: readonly { season: string; settings: Settings }[]): Promise<Map<string, Preds>> {
  const unique = [...new Map(jobs.map((j) => [`${j.season}|${settingsKey(j.settings)}`, j])).values()];
  const tasks = unique.map((j, id): SeasonTask => ({ id, ...j }));
  const out = new Map<string, Preds>();
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(WORKERS, tasks.length) }, () =>
      new Promise<void>((resolve, reject) => {
        const worker = new Worker(new URL("./walk-forward-worker.ts", import.meta.url).href);
        const advance = () => {
          if (next < tasks.length) return worker.postMessage(tasks[next++]);
          worker.terminate();
          resolve();
        };
        worker.onerror = (event) => {
          worker.terminate();
          reject(new Error(`Fil de calcul arrêté : ${event.message}`));
        };
        worker.onmessage = ({ data }: MessageEvent<SeasonResult>) => {
          const { season, settings } = tasks[data.id];
          const key = settingsKey(settings);
          const preds = out.get(key) ?? (new Array(view.data.matches.length) as Preds);
          indicesOf(view.data, [season]).forEach((i, k) => (preds[i] = { p: data.probabilities[k] }));
          out.set(key, preds);
          advance();
        };
        advance();
      }),
    ),
  );
  return out;
}

/** Première valeur qui minimise `score`. */
export function argmin<T>(candidates: readonly T[], score: (candidate: T) => number): T {
  let best = candidates[0];
  let lowest = Infinity;
  for (const candidate of candidates) {
    const value = score(candidate);
    if (value < lowest) {
      lowest = value;
      best = candidate;
    }
  }
  return best;
}

/**
 * Une étape par saison testée. La première saison de l'historique (rodage de l'Elo) ne sert ni au choix ni au test.
 * Choix en deux temps, comme le backtest : l'Elo d'abord, puis demi-vie et σ.
 */
export async function walkForward(view: View, testSeasons: readonly string[]): Promise<Fold[]> {
  const evaluable = view.data.seasons.slice(1);
  const eloCandidates = ELO_K_GRID.flatMap((k) =>
    PROMOTED_GRID.map((promoted) => ({ k, promoted, preds: predictElo(view, makeElo(view, k, promoted), indicesOf(view.data, evaluable)) })),
  );
  const plans = testSeasons.map((season) => {
    const tuning = evaluable.filter((s) => s < season);
    if (tuning.length === 0) throw new Error(`Aucune saison antérieure pour choisir les réglages de ${season}.`);
    const idx = indicesOf(view.data, tuning);
    const elo = argmin(eloCandidates, (c) => meanLoss(view, c.preds, idx, "rps"));
    const candidates = HALF_LIFE_GRID.flatMap((halfLifeDays) => SIGMA_GRID.map((sigma): Settings => ({ eloK: elo.k, promoted: elo.promoted, halfLifeDays, sigma })));
    return { season, tuning, idx, candidates };
  });
  const predicted = await predictSeasons(
    view,
    plans.flatMap(({ season, tuning, candidates }) => candidates.flatMap((settings) => [...tuning, season].map((s) => ({ season: s, settings })))),
  );
  return plans.map(({ season, tuning, idx, candidates }) => {
    const predsOf = (s: Settings) => predicted.get(settingsKey(s))!;
    const settings = argmin(candidates, (c) => meanLoss(view, predsOf(c), idx, "rps"));
    return { season, tuning, settings, preds: predsOf(settings) };
  });
}
