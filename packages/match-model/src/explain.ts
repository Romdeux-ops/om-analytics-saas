/**
 * D'où vient une prédiction ? Recalcul de l'affiche en neutralisant un facteur à la fois.
 *
 * Point de départ : deux clubs moyens de Ligue 1 sur terrain neutre. Quatre facteurs l'en éloignent :
 *   - `level` : niveau général, c'est-à-dire les forces que l'Elo des deux clubs laisse attendre (a priori du modèle) ;
 *   - `home` : avantage du domicile ;
 *   - `attack` : écart des deux attaques à ce niveau attendu ;
 *   - `defense` : écart des deux défenses à ce niveau attendu.
 *
 * L'effet d'un facteur dépend de ceux déjà pris en compte. On retient donc sa valeur de Shapley : la moyenne
 * de son effet sur tous les ordres possibles. Aucun ordre n'est privilégié, et les parts s'additionnent
 * exactement jusqu'à la prédiction. L'incertitude sur les forces et ρ ne sont pas neutralisés.
 *
 * Ces parts décrivent le calcul du modèle, pas les causes d'un résultat.
 */
import type { OutcomeProbabilities } from "./grid";
import type { ModelParams, TeamParams } from "./params";
import { predictFromParams } from "./predict";

export const EXPLANATION_FACTORS = ["level", "home", "attack", "defense"] as const;
export type ExplanationFactor = (typeof EXPLANATION_FACTORS)[number];

export interface PredictionExplanation {
  /** Deux clubs moyens sur terrain neutre. */
  baseline: OutcomeProbabilities;
  /** Points de probabilité ajoutés ou retirés à chaque issue. `baseline` + somme des parts = prédiction. */
  contributions: Record<ExplanationFactor, OutcomeProbabilities>;
}

const OUTCOMES = ["home", "draw", "away"] as const;
const bit = (factor: ExplanationFactor) => 1 << EXPLANATION_FACTORS.indexOf(factor);

/** Prédiction où seuls les facteurs présents dans `active` (masque de bits) jouent. */
function predictWith(params: ModelParams, home: string, away: string, active: number): OutcomeProbabilities | null {
  const has = (factor: ExplanationFactor) => (active & bit(factor)) !== 0;
  const strength = (value: number, expected: number, own: ExplanationFactor) =>
    has("level") ? (has(own) ? value : expected) : has(own) ? value - expected : 0;
  const neutralized = (t: TeamParams): TeamParams => ({
    ...t,
    att: strength(t.att, t.priorAtt, "attack"),
    def: strength(t.def, t.priorDef, "defense"),
  });
  const prediction = predictFromParams(
    {
      ...params,
      league: { ...params.league, gamma: has("home") ? params.league.gamma : 0 },
      teams: { [home]: neutralized(params.teams[home]), [away]: neutralized(params.teams[away]) },
    },
    home,
    away,
  );
  return prediction?.probabilities ?? null;
}

const factorial = (n: number): number => (n <= 1 ? 1 : n * factorial(n - 1));
const countBits = (mask: number) => EXPLANATION_FACTORS.filter((f) => mask & bit(f)).length;

/** Explication d'une affiche de Ligue 1, ou null si l'un des clubs est inconnu du modèle. */
export function explainPrediction(params: ModelParams, home: string, away: string): PredictionExplanation | null {
  if (!params.teams[home] || !params.teams[away]) return null;
  const n = EXPLANATION_FACTORS.length;
  const predictions: OutcomeProbabilities[] = [];
  for (let mask = 0; mask < 1 << n; mask++) {
    const p = predictWith(params, home, away, mask);
    if (!p) return null;
    predictions.push(p);
  }

  const contributionOf = (factor: ExplanationFactor): OutcomeProbabilities => {
    const share: OutcomeProbabilities = { home: 0, draw: 0, away: 0 };
    predictions.forEach((without, mask) => {
      if (mask & bit(factor)) return;
      // Part des ordres où exactement ces facteurs-là précèdent `factor`.
      const before = countBits(mask);
      const weight = (factorial(before) * factorial(n - before - 1)) / factorial(n);
      const withFactor = predictions[mask | bit(factor)];
      for (const o of OUTCOMES) share[o] += weight * (withFactor[o] - without[o]);
    });
    return share;
  };

  return {
    baseline: predictions[0],
    contributions: {
      level: contributionOf("level"),
      home: contributionOf("home"),
      attack: contributionOf("attack"),
      defense: contributionOf("defense"),
    },
  };
}
