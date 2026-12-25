/** Mise en mots et en points entiers de l'explication d'une prédiction (« Pourquoi 45 % ? »). */
import { EXPLANATION_FACTORS, type ExplanationFactor, type PredictionExplanation } from "@om/match-model";
import type { Side } from "./types";

/** Libellé court et précision de chaque facteur, vus de l'équipe `side`. */
export function factorLabels(side: Side): Record<ExplanationFactor, { label: string; detail: string }> {
  return {
    level: { label: "Niveau", detail: "écart d'Elo entre les deux clubs" },
    home: { label: "Domicile", detail: side === "home" ? "l'avantage de recevoir" : "l'adversaire reçoit" },
    attack: { label: "Attaque", detail: "les deux attaques, au-delà du niveau" },
    defense: { label: "Défense", detail: "les deux défenses, au-delà du niveau" },
  };
}

export interface WinExplanation {
  /** Points de pourcentage entiers : `start` + somme de `parts` = `total`, exactement. */
  start: number;
  total: number;
  parts: { factor: ExplanationFactor; points: number }[];
}

/**
 * Explication de la victoire de `side`, arrondie sans perdre un point : `total` est le pourcentage déjà
 * affiché, et les points d'arrondi vont aux parts qui en étaient le plus proches (plus fort reste).
 */
export function explainWin(explanation: PredictionExplanation, side: Side, probability: number): WinExplanation {
  const total = Math.round(probability * 100);
  const exact = [explanation.baseline[side], ...EXPLANATION_FACTORS.map((f) => explanation.contributions[f][side])].map((v) => v * 100);
  const points = exact.map(Math.floor);
  const missing = total - points.reduce((sum, p) => sum + p, 0);
  const byRemainder = exact.map((_, i) => i).sort((a, b) => exact[b] - points[b] - (exact[a] - points[a]));
  for (const i of byRemainder.slice(0, missing)) points[i] += 1;
  const [start, ...parts] = points;
  return { start, total, parts: EXPLANATION_FACTORS.map((factor, i) => ({ factor, points: parts[i] })) };
}

/** « +18 pts », « −3 pts », « 0 pt ». */
export function formatPoints(points: number): string {
  const sign = points > 0 ? "+" : points < 0 ? "−" : "";
  return `${sign}${Math.abs(points)} pt${Math.abs(points) > 1 ? "s" : ""}`;
}

const SUBJECTS: Record<ExplanationFactor, string> = {
  level: "l'écart de niveau",
  home: "l'avantage du domicile",
  attack: "l'écart entre les attaques",
  defense: "l'écart entre les défenses",
};

export function explanationSentence({ start, parts }: WinExplanation, teamName: string): string {
  const main = parts.reduce((best, p) => (Math.abs(p.points) > Math.abs(best.points) ? p : best));
  const opening = `Selon le modèle, ${teamName} part de ${start} %, comme tout club moyen face à un autre sur terrain neutre`;
  return main.points === 0
    ? `${opening}, et rien ne l'en éloigne ici.`
    : `${opening} ; ce qui pèse le plus ici est ${SUBJECTS[main.factor]} (${formatPoints(main.points)}).`;
}
