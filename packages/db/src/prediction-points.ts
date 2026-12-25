/** Barème des pronostics. Dupliqué dans prediction_leaderboard (exact_count = points 3). */
export const PREDICTION_POINTS = {
  exact: 3,
  outcome: 1,
  miss: 0,
} as const;

export interface Scoreline {
  home: number;
  away: number;
}

/** Issue 1/N/2 : victoire à domicile, nul, victoire à l'extérieur. */
export type MatchOutcome = "home" | "draw" | "away";

export function scoreOutcome({ home, away }: Scoreline): MatchOutcome {
  if (home === away) return "draw";
  return home > away ? "home" : "away";
}

export function predictionPoints(prediction: Scoreline, result: Scoreline): number {
  if (prediction.home === result.home && prediction.away === result.away) {
    return PREDICTION_POINTS.exact;
  }
  return scoreOutcome(prediction) === scoreOutcome(result) ? PREDICTION_POINTS.outcome : PREDICTION_POINTS.miss;
}
