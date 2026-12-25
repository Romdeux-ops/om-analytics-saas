/**
 * Contrôles de « Toi contre le modèle ». Usage : `bun run scripts/check-duel.ts`.
 *
 * La lecture du journal est testée sur les vraies migrations, dans un Postgres embarqué (PGlite, en mémoire).
 * Le journal impose sa propre horloge : ce sont donc les coups d'envoi de `matches` qui sont placés avant ou
 * après les lignes écrites, jamais l'inverse. Aucune base réelle n'est touchée.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { appendPredictionLog, getPredictionLog, getPreMatchPredictions, PREDICTION_POINTS, type PredictionLogEntry } from "@om/db";
import { createTestDb } from "@om/db/testing";
import { mostLikelyScore, scoreGrid } from "@om/match-model";
import { selectFinalPredictions } from "@om/match-model/fit";
import { modelSideOf, seasonDuel, settleDuel } from "@/src/lib/predictions/duel";
import type { ModelPick, ModelSide, Scoreline } from "@/src/lib/predictions/types";

let failures = 0;
function check(label: string, ok: boolean, detail = "") {
  if (!ok) failures += 1;
  console.log(`${ok ? "✓" : "✗"} ${label}${detail ? ` — ${detail}` : ""}`);
}

// ------------------------------------------------------------------ lecture du journal
const migration = (file: string) => readFileSync(join(import.meta.dirname, "../../supabase/migrations", file), "utf8");
const MATCHES = `
  CREATE TABLE clubs (id SERIAL PRIMARY KEY, name TEXT NOT NULL);
  CREATE TABLE matches (id INTEGER PRIMARY KEY, external_id TEXT UNIQUE, date TIMESTAMPTZ NOT NULL);
`;
const pg = await createTestDb([MATCHES, migration("20261114130000_prediction_log.sql")]);

const HOUR = 3_600_000;
const start = Date.now();
const entry = (matchId: string, paramsHash: string, grid: number[][]): PredictionLogEntry => ({
  matchId, paramsHash, grid, season: "2627", matchday: 14, homeTeam: "Lyon", awayTeam: "Marseille",
  kickoff: new Date(start + 48 * HOUR), hyperHash: "h", codeCommit: "c", dataThrough: null,
  pHome: 0.42, pDraw: 0.26, pAway: 0.32, probabilityInterval: { home: [0, 1], draw: [0, 1], away: [0, 1] },
  lambdaHome: 1.5, lambdaAway: 1.2,
});
/** Grille où un seul score est possible : on reconnaît la ligne lue à son score. */
const only = (home: number, away: number) =>
  Array.from({ length: 11 }, (_, x) => Array.from({ length: 11 }, (_, y) => (x === home && y === away ? 1 : 0)));

for (const [i, params] of ["a", "b", "c"].entries()) {
  await appendPredictionLog(pg.db, [entry("100", params, only(i, 0))]);
  await new Promise((resolve) => setTimeout(resolve, 20));
}
const log = await getPredictionLog(pg.db, "2627");
const between = (i: number) => new Date((log[i].writtenAt.getTime() + log[i + 1].writtenAt.getTime()) / 2).toISOString();
const setMatch = (id: number, externalId: string, date: string) =>
  pg.exec(`INSERT INTO matches VALUES (${id}, '${externalId}', '${date}')
    ON CONFLICT (id) DO UPDATE SET external_id = EXCLUDED.external_id, date = EXCLUDED.date`);
const read = async (id: number) => (await getPreMatchPredictions(pg.db, [id]))[0];

await setMatch(1, "football-data:100", new Date(start + 48 * HOUR).toISOString());
const latest = await read(1);
check("la dernière ligne écrite avant le coup d'envoi est retenue", latest?.matchId === 1 && mostLikelyScore(latest.grid).home === 2);
const [reference] = selectFinalPredictions(
  log.map((r) => ({ ...r, home: r.homeTeam, away: r.awayTeam, probabilities: [r.pHome, r.pDraw, r.pAway] })),
).kept;
check("même ligne que l'évaluation prospective du modèle", reference.writtenAt.getTime() === latest?.writtenAt.getTime());

await setMatch(1, "football-data:100", between(1));
check("une ligne écrite après le coup d'envoi est ignorée", mostLikelyScore((await read(1)).grid).home === 1);
await setMatch(1, "football-data:100", log[0].writtenAt.toISOString());
check("aucune ligne avant le coup d'envoi : rien, pas de repli sur une ligne tardive", (await read(1)) === undefined);

await setMatch(1, "football-data:100", new Date(start + 48 * HOUR).toISOString());
await setMatch(2, "espn:100", new Date(start + 48 * HOUR).toISOString());
await setMatch(3, "football-data:101", new Date(start + 48 * HOUR).toISOString());
const several = await getPreMatchPredictions(pg.db, [1, 2, 3]);
check("un même numéro chez une autre source n'est pas confondu, un match sans ligne est absent", several.length === 1 && several[0].matchId === 1);
check("liste vide : aucun résultat", (await getPreMatchPredictions(pg.db, [])).length === 0);

// ------------------------------------------------------------------ camp du modèle
const favourite = { ...latest, grid: scoreGrid(1.55, 1.1, -0.05), pHome: 0.47, pDraw: 0.26, pAway: 0.27 };
const lyon = { id: 1, competition: "ligue1", home_team_name: "Olympique Lyonnais" } as const;
const side = modelSideOf(lyon, new Map([[1, favourite]]));
check(
  "score et issue sont choisis séparément : 1-1 le plus probable, victoire à domicile favorite",
  side.status === "pick" && side.score.home === 1 && side.score.away === 1 && side.outcome === "home" && side.probability === 0.47,
  JSON.stringify(side),
);
check("Europe et Coupe : hors du modèle, même si une ligne traînait", (["europa", "coupe"] as const).every((competition) => modelSideOf({ ...lyon, competition }, new Map([[1, favourite]])).status === "uncovered"));
check("Ligue 1 sans ligne : absence signalée", modelSideOf(lyon, new Map()).status === "missing");
check("journal illisible : distinct d'une absence", modelSideOf(lyon, null).status === "unavailable");
check("terrain inversé depuis l'écriture : prédiction écartée", modelSideOf({ ...lyon, home_team_name: "Olympique de Marseille" }, new Map([[1, favourite]])).status === "missing");

// ------------------------------------------------------------------ duel et cumul
const pick = (home: number, away: number, outcome: ModelPick["outcome"]): ModelPick => ({
  status: "pick", score: { home, away }, outcome, probability: 0.5, writtenAt: new Date(start).toISOString(),
});
const s = (home: number, away: number): Scoreline => ({ home, away });

const won = settleDuel(s(1, 2), pick(0, 1, "away"), s(1, 2));
check("« Toi 3, modèle 1 » : score exact contre bon vainqueur", won.points.me === PREDICTION_POINTS.exact && won.points.model === PREDICTION_POINTS.outcome && won.outcome.me && won.outcome.model);
const split = settleDuel(s(1, 1), pick(1, 1, "home"), s(2, 0));
check("même score, issues différentes : 0 partout aux points, le modèle gagne à l'issue", split.points.me === 0 && split.points.model === 0 && !split.outcome.me && split.outcome.model);

const item = (prediction: Scoreline, model: ModelSide, result: Scoreline | null) => ({ prediction: { ...prediction, points: null }, model, result });
const settled = [
  item(s(1, 2), pick(0, 1, "away"), s(1, 2)), // 3 à 1, issues 1 à 1
  item(s(1, 1), pick(1, 1, "home"), s(2, 0)), // 0 à 0, issues 0 à 1
  item(s(2, 0), pick(1, 1, "draw"), s(1, 1)), // 0 à 3, issues 0 à 1
];
const outside = [
  item(s(3, 0), { status: "missing" }, s(3, 0)), // Ligue 1 sans prédiction : comptée à part
  item(s(1, 0), { status: "uncovered" }, s(1, 0)), // Europe : ignorée
  item(s(1, 0), pick(1, 0, "home"), null), // pas encore joué
  item(s(1, 0), { status: "missing" }, null), // pas encore joué, pas encore écrit
];
const total = seasonDuel([...settled, ...outside]);
check(
  "cumul : seuls les matchs joués que les deux ont pronostiqués comptent",
  JSON.stringify(total) === JSON.stringify({ played: 3, withoutModel: 1, points: { me: 3, model: 4 }, outcomes: { me: 1, model: 3 } }),
  JSON.stringify(total),
);
check("saison sans duel : zéro partout", seasonDuel([])?.played === 0);
check("journal illisible : pas de cumul partiel", seasonDuel([...settled, item(s(1, 0), { status: "unavailable" }, s(1, 0))]) === null);

console.log(failures === 0 ? "\nTous les contrôles passent." : `\n${failures} contrôle(s) en échec.`);
process.exit(failures === 0 ? 0 : 1);
