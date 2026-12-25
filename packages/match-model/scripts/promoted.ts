/**
 * Que peut-on gagner, au mieux, avec une note d'entrée propre à chaque promu ?
 *
 * Avant de collecter l'historique de Ligue 2, on mesure un plafond avec les seules données du dépôt. Les
 * variantes TRICHENT volontairement : elles lisent les résultats de la saison testée. Une note tirée de la
 * Ligue 2, qui ne connaît pas la suite, doit en principe faire moins bien.
 * Réglages choisis sur 2018-19 à 2022-23 (backtest de référence), test sur 2023-24 à 2025-26.
 *
 * Usage : `bun run model:promoted`. Écrit `docs/simulation-promus-resultats.md`.
 */
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import historyFile from "../data/ligue1-history.json";
import type { EloConfig } from "../src/elo";
import { FROZEN_HYPER } from "../src/frozen-hyper";
import { decodeHistory, seasonLabel, type HistoryFile } from "../src/history";
import { blockBootstrap } from "../src/prospective";
import {
  BOOTSTRAP, ci, createDataset, createReport, f4, indicesOf, lossDifference, lossOf, makeElo, meanLoss, predictDixonColes, predictOdds, viewUntil,
  type Preds,
} from "./evaluation";
import { argmin } from "./walk-forward";

type EntryRatings = Record<string, Record<string, number>>;

const TEST = ["2324", "2425", "2526"];
const RATINGS = [1300, 1350, 1400, 1450, 1500, 1550, 1600, 1650, 1700, 1750];
const hyper = FROZEN_HYPER["2627"].hyper;

const view = viewUntil(createDataset(decodeHistory(historyFile as unknown as HistoryFile)));
const { data } = view;
const testIdx = indicesOf(data, TEST);
const promotedIdx = testIdx.filter((i) => data.withPromoted[i]);
const otherIdx = testIdx.filter((i) => !data.withPromoted[i]);
const promoted = TEST.flatMap((season) => {
  const previous = data.teamsBySeason[data.seasons[data.seasons.indexOf(season) - 1]];
  return data.teamsBySeason[season].filter((team) => !previous.includes(team)).map((team) => ({ season, team }));
});

const eloWith = (extra: Partial<EloConfig>) => makeElo(view, hyper.elo.k, hyper.elo.promotedRating, extra);
const predict = (entryRatings: EntryRatings): Preds =>
  predictDixonColes(view, eloWith({ entryRatings }), testIdx, { halfLifeDays: hyper.halfLifeDays, sigma: hyper.sigma, windowDays: hyper.windowDays, eloPrior: true }).predictive;
const ratingsFrom = (ratingOf: (season: string, team: string) => number): EntryRatings => {
  const out: EntryRatings = {};
  for (const { season, team } of promoted) (out[season] ??= {})[team] = ratingOf(season, team);
  return out;
};

const reference = predict({});
const odds = predictOdds(data, testIdx, "proportional");

// Niveau révélé : note d'Elo du club après son dernier match de la saison testée.
const referenceElo = eloWith({});
const finalRating = (season: string, team: string) => {
  const last = indicesOf(data, [season]).filter((i) => [view.matches[i].home, view.matches[i].away].includes(team)).at(-1)!;
  return view.matches[last].home === team ? referenceElo.run.pre[last].home : referenceElo.run.pre[last].away;
};
const revealed = ratingsFrom(finalRating);

// Meilleure note a posteriori : pour chaque club, celle qui minimise le RPS de ses propres matchs.
const sweeps = RATINGS.map((rating) => ({ rating, preds: predict(ratingsFrom(() => rating)) }));
const best = ratingsFrom((season, team) => {
  const own = indicesOf(data, [season]).filter((i) => view.matches[i].home === team || view.matches[i].away === team);
  return argmin(sweeps, (s) => meanLoss(view, s.preds, own, "rps")).rating;
});

const { say, table, markdown } = createReport();
say("# Promus : gain maximal d'une note d'entrée propre à chaque club");
say();
say(`Fichier généré par \`bun run model:promoted\` le ${new Date().toISOString().slice(0, 10)}. Ne pas modifier à la main.`);
say();
say(`- Test : ${TEST.map(seasonLabel).join(", ")}, ${testIdx.length} matchs dont ${promotedIdx.length} avec un promu (${promoted.length} promotions). Réglages gelés, choisis avant 2023-24.`);
say(`- Aucune donnée de Ligue 2 n'est utilisée. Intervalles à 95 % : bootstrap par blocs de journées, ${BOOTSTRAP} rééchantillonnages.`);
say();
say("## 1. Écart avec les cotes (RPS du modèle − RPS des cotes)");
say();
const gapOf = (i: number) => lossOf(view, reference[i]!, i, "rps") - lossOf(view, odds[i]!, i, "rps");
table(["Matchs", "n", "Écart [IC 95 %]"], [["Avec un promu", promotedIdx], ["Sans promu", otherIdx]].map(([name, idx]) => [
  name as string, String(idx.length), ci(lossDifference(view, reference, odds, idx as number[], "rps")),
]));
// Contraste des deux moyennes : chaque match est pondéré pour que la moyenne d'ensemble soit « avec − sans ».
const contrast = blockBootstrap(
  testIdx.map((i) => gapOf(i) * testIdx.length * (data.withPromoted[i] ? 1 / promotedIdx.length : -1 / otherIdx.length)),
  testIdx.map((i) => String(data.block[i])),
  BOOTSTRAP,
);
say(`Différence entre ces deux écarts (avec − sans, effectifs fixés) : ${ci(contrast)}.`);
say();
say("## 2. Plafond de gain sur les matchs avec un promu");
say();
say("Δ = perte de la variante − perte du modèle : négatif, la variante améliore.");
say();
const row = (name: string, preds: Preds) => [
  name, f4(meanLoss(view, preds, promotedIdx, "rps")), ci(lossDifference(view, preds, reference, promotedIdx, "rps")), ci(lossDifference(view, preds, reference, promotedIdx, "logloss")),
];
table(["Note d'entrée", "RPS", "ΔRPS [IC 95 %]", "Δlog-loss [IC 95 %]"], [
  [`${hyper.elo.promotedRating} pour tous (modèle)`, f4(meanLoss(view, reference, promotedIdx, "rps")), "référence", "référence"],
  row("Niveau révélé en fin de saison (triche)", predict(revealed)),
  row("Meilleure note a posteriori par club (triche maximale)", predict(best)),
]);
say("## 3. Notes utilisées");
say();
table(["Saison", "Promu", "Niveau révélé", "Meilleure note a posteriori"], promoted.map(({ season, team }) => [seasonLabel(season), team, revealed[season][team].toFixed(0), String(best[season][team])]));

writeFileSync(join(import.meta.dir, "..", "..", "..", "docs", "simulation-promus-resultats.md"), markdown());
