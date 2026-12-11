import { and, eq, sql } from "drizzle-orm";
import type { Db } from "../client";
import { PREDICTION_POINTS, type Scoreline } from "../prediction-points";
import { predictions } from "../schema";

/**
 * Corrige tous les pronostics d'un match à partir du résultat réel.
 * Idempotent : ne réécrit que les lignes dont les points changent.
 */
export async function scoreMatchPredictions(db: Db, matchId: number, result: Scoreline): Promise<number> {
  const actualSign = Math.sign(result.home - result.away);
  // postgres-js (prepare: false) envoie les paramètres sans type : sans cast explicite,
  // Postgres les lit comme du texte et refuse « smallint = text ».
  const points = sql<number>`(CASE
    WHEN ${predictions.homeScore} = ${result.home}::smallint AND ${predictions.awayScore} = ${result.away}::smallint
      THEN ${PREDICTION_POINTS.exact}::smallint
    WHEN sign((${predictions.homeScore} - ${predictions.awayScore})::numeric)::int = ${actualSign}::int
      THEN ${PREDICTION_POINTS.outcome}::smallint
    ELSE ${PREDICTION_POINTS.miss}::smallint
  END)`;

  const updated = await db
    .update(predictions)
    .set({ points })
    .where(and(eq(predictions.matchId, matchId), sql`${predictions.points} IS DISTINCT FROM ${points}`))
    .returning({ id: predictions.id });

  return updated.length;
}
