/** Fil de calcul de `walk-forward.ts` : prédit une saison avec un jeu de réglages. */
import historyFile from "../data/ligue1-history.json";
import { decodeHistory, type HistoryFile } from "../src/history";
import { createDataset, indicesOf, makeElo, predictDixonColes, viewUntil, type EloContext } from "./evaluation";
import type { SeasonTask, SeasonResult } from "./walk-forward";

declare const self: Worker;

const view = viewUntil(createDataset(decodeHistory(historyFile as unknown as HistoryFile)));
const elos = new Map<string, EloContext>();

self.onmessage = ({ data: task }: MessageEvent<SeasonTask>) => {
  const { eloK, promoted, halfLifeDays, sigma } = task.settings;
  const eloKey = `${eloK}|${promoted}`;
  const elo = elos.get(eloKey) ?? makeElo(view, eloK, promoted);
  elos.set(eloKey, elo);
  const idx = indicesOf(view.data, [task.season]);
  const { predictive } = predictDixonColes(view, elo, idx, { halfLifeDays, sigma, eloPrior: true });
  self.postMessage({ id: task.id, probabilities: idx.map((i) => predictive[i]!.p) } satisfies SeasonResult);
};
