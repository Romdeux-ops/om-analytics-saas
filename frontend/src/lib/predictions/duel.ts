/**
 * « Toi contre le modèle » : le prono du supporter face à la dernière prédiction que le modèle a
 * consignée avant le coup d'envoi. Code pur : les lectures sont dans `queries.server.ts`.
 *
 * Deux duels : au score, avec le barème des pronos, et à l'issue (1/N/2). Le second existe parce que
 * le score le plus probable est presque toujours un petit score (1-1, 1-0), même quand un favori se dégage.
 */
import type { MatchView, PreMatchPrediction } from "@om/db";
import { predictionPoints, scoreOutcome } from "@om/db/prediction-points";
import { mostLikelyScore } from "@om/match-model";
import { isOmTeam } from "@/src/lib/ui/teams";
import type { DuelResult, MatchOutcome, ModelPick, ModelSide, PredictionHistoryItem, Scoreline, SeasonDuel } from "./types";

function toModelPick(entry: PreMatchPrediction): ModelPick {
  const probabilities: [MatchOutcome, number][] = [
    ["home", entry.pHome],
    ["draw", entry.pDraw],
    ["away", entry.pAway],
  ];
  const [outcome, probability] = probabilities.reduce((best, p) => (p[1] > best[1] ? p : best));
  return {
    status: "pick",
    score: mostLikelyScore(entry.grid),
    outcome,
    probability,
    writtenAt: new Date(entry.writtenAt).toISOString(),
  };
}

/** @param entries prédictions d'avant-match par match, ou null si le journal n'a pas pu être lu. */
export function modelSideOf(
  match: Pick<MatchView, "id" | "competition" | "home_team_name">,
  entries: ReadonlyMap<number, PreMatchPrediction> | null,
): ModelSide {
  if (match.competition !== "ligue1") return { status: "uncovered" };
  if (!entries) return { status: "unavailable" };
  const entry = entries.get(match.id);
  // Terrain inversé depuis l'écriture : la prédiction portait sur une autre affiche.
  if (!entry || isOmTeam(entry.homeTeam) !== isOmTeam(match.home_team_name)) return { status: "missing" };
  return toModelPick(entry);
}

export function settleDuel(mine: Scoreline, model: ModelPick, result: Scoreline): DuelResult {
  const outcome = scoreOutcome(result);
  return {
    points: { me: predictionPoints(mine, result), model: predictionPoints(model.score, result) },
    outcome: { me: scoreOutcome(mine) === outcome, model: model.outcome === outcome },
  };
}

/**
 * Cumul sur les matchs joués que les deux camps ont pronostiqués : un match sans prono ou sans
 * prédiction ne rapporte rien à personne. Null si le journal n'a pas pu être lu.
 */
export function seasonDuel(
  items: readonly Pick<PredictionHistoryItem, "prediction" | "model" | "result">[],
): SeasonDuel | null {
  const total: SeasonDuel = { played: 0, withoutModel: 0, points: { me: 0, model: 0 }, outcomes: { me: 0, model: 0 } };
  for (const { prediction, model, result } of items) {
    if (model.status === "unavailable") return null;
    if (!result) continue;
    if (model.status === "missing") total.withoutModel++;
    if (model.status !== "pick") continue;
    const duel = settleDuel(prediction, model, result);
    total.played++;
    total.points.me += duel.points.me;
    total.points.model += duel.points.model;
    total.outcomes.me += Number(duel.outcome.me);
    total.outcomes.model += Number(duel.outcome.model);
  }
  return total;
}
