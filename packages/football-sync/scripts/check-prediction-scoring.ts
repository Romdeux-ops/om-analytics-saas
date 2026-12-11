/**
 * Contrôles de la correction des pronostics (pas de framework de test dans le projet).
 * Usage : `bun run predictions:check-scoring`.
 *
 * Base embarquée (PGlite, en mémoire) : la table `predictions` y est recréée avec les mêmes types
 * que la migration 20261101120000_predictions_ratings.sql (SMALLINT). Aucune base réelle n'est touchée.
 */
import { PREDICTION_POINTS, predictionPoints, scoreMatchPredictions } from "@om/db";
import { createTestDb } from "@om/db/testing";

let failures = 0;
function check(label: string, ok: boolean, detail = "") {
  if (!ok) failures += 1;
  console.log(`${ok ? "✓" : "✗"} ${label}${detail ? ` — ${detail}` : ""}`);
}

const SCHEMA = `
  CREATE TABLE predictions (
    id SERIAL PRIMARY KEY,
    match_id INTEGER NOT NULL,
    user_id UUID NOT NULL,
    home_score SMALLINT NOT NULL,
    away_score SMALLINT NOT NULL,
    points SMALLINT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (match_id, user_id)
  );
`;
const pg = await createTestDb([SCHEMA]);
const uuid = (n: number) => `00000000-0000-0000-0000-${String(n).padStart(12, "0")}`;
const picks = [
  [2, 3], // exact
  [0, 1], // bon vainqueur
  [1, 1], // nul : raté
  [3, 0], // mauvais vainqueur : raté
];
await pg.exec(
  `INSERT INTO predictions (match_id, user_id, home_score, away_score) VALUES ${picks
    .map(([h, a], i) => `(11, '${uuid(i + 1)}', ${h}, ${a})`)
    .join(", ")}, (12, '${uuid(1)}', 2, 3);`,
);
const points = async (matchId: number) =>
  (await pg.query<{ points: number | null }>(`SELECT points FROM predictions WHERE match_id = ${matchId} ORDER BY id`)).map((r) => r.points);

const result = { home: 2, away: 3 };
const first = await scoreMatchPredictions(pg.db, 11, result);
const expected = picks.map(([home, away]) => predictionPoints({ home, away }, result));
check("barème appliqué (exact / vainqueur / raté)", JSON.stringify(await points(11)) === JSON.stringify(expected), `${JSON.stringify(await points(11))}`);
check("seules les lignes du match sont corrigées", first === picks.length && (await points(12))[0] === null, `${first} ligne(s)`);
check("idempotent : rien à réécrire au second passage", (await scoreMatchPredictions(pg.db, 11, result)) === 0);

const draw = await scoreMatchPredictions(pg.db, 11, { home: 1, away: 1 });
check("score rectifié : seules les lignes dont les points changent sont réécrites", draw === 3 && JSON.stringify(await points(11)) === JSON.stringify([0, 0, PREDICTION_POINTS.exact, 0]), `${draw} ligne(s)`);

console.log(failures === 0 ? "\nTous les contrôles passent." : `\n${failures} contrôle(s) en échec.`);
process.exit(failures === 0 ? 0 : 1);
