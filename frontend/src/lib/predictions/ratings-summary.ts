/** Ce qu'on peut dire des notes des fans : rien avant d'avoir voté, rien sur trop peu de votes. */
import { RATING_MIN_VOTES } from "./constants";
import type { MatchRatingsData, MotmSummary, PlayerRatingSummary } from "./types";

/** Les moyennes restent cachées tant que le supporter peut voter et ne l'a pas fait. */
export const canSeeRatings = ({ window, mine }: Pick<MatchRatingsData, "window" | "mine">): boolean =>
  window === "closed" || (window === "open" && Object.keys(mine).length > 0);

export const hasEnoughVotes = (votes: number): boolean => votes >= RATING_MIN_VOTES;

/** Moyennes publiables, de la meilleure à la moins bonne. */
export function bestRated(summary: readonly PlayerRatingSummary[]): PlayerRatingSummary[] {
  return summary.filter((s) => hasEnoughVotes(s.votes)).sort((a, b) => b.average - a.average || b.votes - a.votes);
}

export interface MotmVerdict {
  total: number;
  /** Un nom, plusieurs en cas d'égalité, aucun s'il manque des votes. */
  winners: MotmSummary[];
}

export function motmVerdict(motm: readonly MotmSummary[]): MotmVerdict {
  const total = motm.reduce((sum, m) => sum + m.votes, 0);
  const best = Math.max(0, ...motm.map((m) => m.votes));
  return { total, winners: hasEnoughVotes(total) ? motm.filter((m) => m.votes === best) : [] };
}
