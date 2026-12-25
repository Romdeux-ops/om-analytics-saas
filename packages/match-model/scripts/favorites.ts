/**
 * Le modèle est-il trop sûr de lui sur les gros favoris, et faut-il le corriger ?
 *
 * Protocole, fixé avant le premier calcul :
 * - pas à pas : réglages rechoisis avant chaque saison sur les seules saisons précédentes, modèle réajusté à
 *   chaque jour de match ; 2014-15 rode l'Elo, 2015-16 et 2016-17 ouvrent le réglage, le test va de 2017-18 à
 *   la saison en cours ;
 * - favori = issue annoncée à 70 % ou plus par le modèle ;
 * - deux corrections candidates, chacune à un paramètre, réapprises avant chaque saison par log-loss :
 *   « puissance » (p^k sur toutes les issues) et « favoris » (seul l'excès au-delà de 60 % est multiplié par s) ;
 * - une correction n'est adoptée que si l'intervalle à 95 % de sa différence de log-loss sur l'ensemble du test est
 *   entièrement sous zéro et si le RPS moyen ne se dégrade pas.
 *
 * Usage : `bun run model:favorites`. Écrit `docs/simulation-favoris-resultats.md`.
 */
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import historyFile from "../data/ligue1-history.json";
import { decodeHistory, seasonLabel, type HistoryFile } from "../src/history";
import { blockBootstrap } from "../src/prospective";
import {
  BOOTSTRAP,
  ci,
  ciPoints,
  createDataset,
  createReport,
  f4,
  halfLifeLabel,
  indicesOf,
  lossDifference,
  mapPreds,
  meanLoss,
  pct,
  powerTransform,
  predictOdds,
  viewUntil,
  type Interval,
  type Metric,
  type Preds,
  type Triple,
} from "./evaluation";
import { argmin, predictSeasons, walkForward, type Settings } from "./walk-forward";

const FAVORITE = 0.7;
const SHRINK_FROM = 0.6;
/** Réglages gelés pour 2026-27, appliqués à tout l'historique : lecture complémentaire, non étanche. */
const PRODUCTION: Settings = { eloK: 20, promoted: 1500, halfLifeDays: 365, sigma: 0.15 };

const started = Date.now();
const view = viewUntil(createDataset(decodeHistory(historyFile as unknown as HistoryFile)));
const { data } = view;
const testSeasons = data.seasons.slice(3);
const testIdx = indicesOf(data, testSeasons);
const range = (from: number, to: number) => Array.from({ length: Math.round((to - from) * 100) + 1 }, (_, i) => Math.round((from + i / 100) * 100) / 100);

/** Multiplie par s l'excès du favori au-delà de 60 % ; les deux autres issues gardent leur rapport. */
function shrinkFavorite(p: Triple, s: number): Triple {
  const top = Math.max(...p);
  if (top <= SHRINK_FROM) return p;
  const next = Math.min(0.99, SHRINK_FROM + s * (top - SHRINK_FROM));
  return p.map((x) => (x === top ? next : (x * (1 - next)) / (1 - top))) as Triple;
}
const CORRECTIONS = [
  { name: "Puissance (toutes les issues)", symbol: "k", values: range(0.5, 1.5), transform: powerTransform },
  { name: "Favoris (excès au-delà de 60 %)", symbol: "s", values: range(0, 1.5), transform: shrinkFavorite },
];

const [folds, production] = await Promise.all([
  walkForward(view, testSeasons),
  predictSeasons(view, testSeasons.map((season) => ({ season, settings: PRODUCTION }))).then((m) => [...m.values()][0]),
]);

const model: Preds = [];
const corrected = CORRECTIONS.map(() => [] as Preds);
const learned = folds.map((fold) => {
  const tuningIdx = indicesOf(data, fold.tuning);
  const idx = indicesOf(data, [fold.season]);
  for (const i of idx) model[i] = fold.preds[i];
  return CORRECTIONS.map(({ values, transform }, c) => {
    const value = argmin(values, (v) => meanLoss(view, mapPreds(fold.preds, (p) => transform(p, v)), tuningIdx, "logloss"));
    for (const i of idx) corrected[c][i] = { p: transform(fold.preds[i]!.p, value) };
    return value;
  });
});
const odds = predictOdds(data, testIdx, "proportional");

// ------------------------------------------------------------------ calibration
interface Calibration {
  cases: number;
  predicted: number;
  observed: number;
  /** Observé − prédit. */
  gap: Interval;
}
type CaseFilter = (i: number, outcome: number) => boolean;

/** Issues annoncées entre `lo` et `hi` : fréquence observée contre probabilité moyenne. */
function calibration(preds: Preds, lo: number, hi = 1.01, keep: CaseFilter = () => true, blockOf = (i: number) => String(data.block[i])): Calibration {
  const cases = testIdx.flatMap((i) => preds[i]!.p.flatMap((p, k) => (p >= lo && p < hi && keep(i, k) ? [{ i, p, hit: k === data.outcome[i] ? 1 : 0 }] : [])));
  const average = (f: (c: (typeof cases)[number]) => number) => cases.reduce((s, c) => s + f(c), 0) / cases.length;
  return {
    cases: cases.length,
    predicted: average((c) => c.p),
    observed: average((c) => c.hit),
    gap: blockBootstrap(cases.map((c) => c.hit - c.p), cases.map((c) => blockOf(c.i)), BOOTSTRAP),
  };
}
const calibrationRow = (name: string, c: Calibration) => [name, String(c.cases), pct(c.predicted), pct(c.observed), ciPoints(c.gap)];
const CALIBRATION_HEADER = ["Tranche", "Cas", "Prédit (%)", "Observé (%)", "Observé − prédit, en points [IC 95 %]"];

// ------------------------------------------------------------------ rapport
const report = createReport();
const { say, table } = report;
const favoriteIdx = testIdx.filter((i) => Math.max(...model[i]!.p) >= FAVORITE);

say("# Gros favoris : le modèle est-il trop confiant ?");
say();
say(`Fichier généré par \`bun run model:favorites\` le ${new Date().toISOString().slice(0, 10)}. Ne pas modifier à la main.`);
say();
say(`- Historique : ${data.matches.length} matchs, ${seasonLabel(data.seasons[0])} à ${seasonLabel(data.seasons.at(-1)!)}. Test : ${testIdx.length} matchs, à partir de ${seasonLabel(testSeasons[0])} ; les saisons antérieures ne servent qu'à roder l'Elo et à ouvrir le réglage.`);
say("- Avant chaque saison, réglages et corrections sont rechoisis sur les seules saisons précédentes ; le modèle est réajusté à chaque jour de match.");
say(`- Intervalles à 95 % : bootstrap par blocs de journées, ${BOOTSTRAP} rééchantillonnages.`);
say();

say("## 1. Réglages choisis à chaque étape");
say();
table(
  ["Saison testée", "Saisons de réglage", "K", "Promu", "Demi-vie", "σ", ...CORRECTIONS.map((c) => `${c.symbol} appris`)],
  folds.map((f, j) => [
    seasonLabel(f.season), String(f.tuning.length), String(f.settings.eloK), String(f.settings.promoted), halfLifeLabel(f.settings.halfLifeDays),
    String(f.settings.sigma).replace(".", ","), ...learned[j].map((v) => v.toFixed(2).replace(".", ",")),
  ]),
);

say("## 2. Calibration du modèle au-dessus de 70 %");
say();
const main = calibration(model, FAVORITE);
table(CALIBRATION_HEADER, [
  calibrationRow("**70 % et plus**", main),
  calibrationRow("60 à 70 %", calibration(model, 0.6, 0.7)),
  calibrationRow("70 à 80 %", calibration(model, 0.7, 0.8)),
  calibrationRow("80 % et plus", calibration(model, 0.8)),
  calibrationRow("70 % et plus, avant 2023-24", calibration(model, FAVORITE, 1.01, (i) => data.matches[i].season < "2324")),
  calibrationRow("70 % et plus, depuis 2023-24", calibration(model, FAVORITE, 1.01, (i) => data.matches[i].season >= "2324")),
  calibrationRow("70 % et plus, favori = PSG", calibration(model, FAVORITE, 1.01, (i, k) => (k === 0 ? data.matches[i].home : data.matches[i].away) === "Paris-SG")),
  calibrationRow("70 % et plus, autres favoris", calibration(model, FAVORITE, 1.01, (i, k) => (k === 0 ? data.matches[i].home : data.matches[i].away) !== "Paris-SG")),
  calibrationRow("70 % et plus, réglages de production partout (non étanche)", calibration(production, FAVORITE)),
  calibrationRow("Cotes de clôture, 70 % et plus selon les cotes", calibration(odds, FAVORITE)),
]);
{
  const sameCases = blockBootstrap(
    favoriteIdx.map((i) => {
      const p = model[i]!.p;
      const k = p.indexOf(Math.max(...p));
      return odds[i]!.p[k] - p[k];
    }),
    favoriteIdx.map((i) => String(data.block[i])),
    BOOTSTRAP,
  );
  say(`Sur les ${favoriteIdx.length} favoris du modèle, les cotes donnent en moyenne ${ciPoints(sameCases)} points de différence (cotes − modèle).`);
  const bySeason = calibration(model, FAVORITE, 1.01, undefined, (i) => data.matches[i].season);
  say(`Même écart de calibration, intervalle par blocs de saisons (${testSeasons.length} blocs, plus prudent) : ${ciPoints(bySeason.gap)}.`);
  say();
}
say("Par saison :");
say();
table(CALIBRATION_HEADER, testSeasons.map((s) => calibrationRow(seasonLabel(s), calibration(model, FAVORITE, 1.01, (i) => data.matches[i].season === s))));

say("## 3. Corrections candidates");
say();
say("Δ = perte corrigée − perte du modèle : négatif, la correction améliore.");
say();
const delta = (preds: Preds, idx: readonly number[], metric: Metric) => ci(lossDifference(view, preds, model, idx, metric));
const lossCells = (preds: Preds, idx: readonly number[]) => (["logloss", "rps"] as const).map((m) => f4(meanLoss(view, preds, idx, m)));
for (const [title, idx] of [[`Ensemble du test (${testIdx.length} matchs)`, testIdx], [`Matchs avec un favori à 70 % et plus (${favoriteIdx.length})`, favoriteIdx]] as const) {
  say(`### ${title}`);
  say();
  table(
    ["Version", "Log-loss", "RPS", "Δlog-loss [IC 95 %]", "ΔRPS [IC 95 %]"],
    [
      ["Modèle actuel", ...lossCells(model, idx), "référence", "référence"],
      ...CORRECTIONS.map((c, j) => [c.name, ...lossCells(corrected[j], idx), delta(corrected[j], idx, "logloss"), delta(corrected[j], idx, "rps")]),
      ["Cotes de clôture (comparaison)", ...lossCells(odds, idx), delta(odds, idx, "logloss"), delta(odds, idx, "rps")],
    ],
  );
}
table(CALIBRATION_HEADER, CORRECTIONS.map((c, j) => calibrationRow(`${c.name}, 70 % et plus`, calibration(corrected[j], FAVORITE))));

say("## 4. Décision");
say();
say(main.gap.hi < 0
  ? "- Surcroît de confiance au-dessus de 70 % : **démontré**."
  : main.gap.lo > 0
    ? "- Au-dessus de 70 %, le modèle est au contraire **trop prudent**."
    : "- Surcroît de confiance au-dessus de 70 % : **non démontré**, l'intervalle contient zéro.");
CORRECTIONS.forEach((c, j) => {
  const ll = lossDifference(view, corrected[j], model, testIdx, "logloss");
  const admitted = ll.hi < 0 && meanLoss(view, corrected[j], testIdx, "rps") <= meanLoss(view, model, testIdx, "rps");
  say(`- ${c.name} : ${admitted ? "**admise**" : "**non retenue**"} (Δlog-loss ${ci(ll)}).`);
});
console.log(`\nDurée : ${((Date.now() - started) / 1000).toFixed(0)} s.`);

writeFileSync(join(import.meta.dir, "..", "..", "..", "docs", "simulation-favoris-resultats.md"), report.markdown());
