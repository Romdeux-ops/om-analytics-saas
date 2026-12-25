import type { Scoreline } from "@om/db/prediction-points";
import type { FormResultType } from "@/src/lib/match/form";

/** Résultat vu d'un camp. */
export function resultFor(score: Scoreline, side: "home" | "away"): FormResultType {
  const diff = (score.home - score.away) * (side === "home" ? 1 : -1);
  return diff > 0 ? "V" : diff < 0 ? "D" : "N";
}
