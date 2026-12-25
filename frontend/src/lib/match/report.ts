/**
 * Le compte rendu chiffré d'un match terminé : score, buteurs, statistiques.
 * Fonctions pures : ce que la source ne publie pas reste absent, rien n'est complété.
 */
import type { Scoreline } from "@om/db/prediction-points";
import type { SeasonGoal, SeasonMatch, Side } from "@/src/lib/preview/season-stats";

export interface ScorerLine {
  /** null : la source compte le but sans nommer le buteur. */
  name: string | null;
  /** « 18' », « 35' (s.p.) », « 90'+4' (csc) ». */
  goals: string[];
}

export interface MatchReport {
  score: Scoreline;
  shootout: Scoreline | null;
  extraTime: boolean;
  scorers: Record<Side, ScorerLine[]>;
  /** Buts du score final que la source ne détaille pas. */
  missingGoals: number;
  stats: SeasonMatch["stats"];
}

const goalLabel = ({ clock, penalty, ownGoal }: SeasonGoal) => `${clock}${ownGoal ? " (csc)" : penalty ? " (s.p.)" : ""}`;

/** Une ligne par buteur, dans l'ordre du premier but. */
function scorersOf(goals: readonly SeasonGoal[], side: Side): ScorerLine[] {
  const lines: ScorerLine[] = [];
  for (const goal of goals.filter((g) => g.side === side)) {
    const known = goal.scorer === null ? undefined : lines.find((l) => l.name === goal.scorer);
    if (known) known.goals.push(goalLabel(goal));
    else lines.push({ name: goal.scorer, goals: [goalLabel(goal)] });
  }
  return lines;
}

/**
 * @param official score du calendrier synchronisé ; il l'emporte sur celui de la feuille détaillée.
 * @param detailed le match chez la source des statistiques, ou null si elle ne le donne pas.
 * @returns null tant qu'aucune des deux sources n'a de résultat.
 */
export function buildMatchReport(official: Scoreline | null, detailed: SeasonMatch | null): MatchReport | null {
  const detailedScore = detailed && { home: detailed.homeGoals, away: detailed.awayGoals };
  const score = official ?? detailedScore;
  if (!score) return null;

  const all = detailed?.goals ?? [];
  const count = (side: Side) => all.filter((g) => g.side === side).length;
  // Plus de buts détaillés que de buts au score : les deux sources ne racontent pas le même match.
  const goals = count("home") <= score.home && count("away") <= score.away ? all : [];
  return {
    score,
    shootout: detailed?.shootout ?? null,
    extraTime: detailed?.extraTime ?? false,
    scorers: { home: scorersOf(goals, "home"), away: scorersOf(goals, "away") },
    missingGoals: score.home + score.away - goals.length,
    stats: detailed?.stats ?? null,
  };
}

/** Résultat vu d'un camp ; les tirs au but départagent un nul. */
export function resultFor({ score, shootout }: Pick<MatchReport, "score" | "shootout">, side: Side): "V" | "N" | "D" {
  const decisive = score.home === score.away && shootout ? shootout : score;
  const diff = (decisive.home - decisive.away) * (side === "home" ? 1 : -1);
  return diff > 0 ? "V" : diff < 0 ? "D" : "N";
}
