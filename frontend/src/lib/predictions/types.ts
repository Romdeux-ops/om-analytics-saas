import type { MatchOutcome, Scoreline } from "@om/db/prediction-points";
import type { PlayerPosition } from "@/src/lib/types/lineup";

export type { MatchOutcome, Scoreline };

export type RatingWindow = "upcoming" | "open" | "closed";

export interface PredictionDistribution {
  total: number;
  homeWin: number;
  draw: number;
  awayWin: number;
  topScore: (Scoreline & { count: number }) | null;
}

export interface UserPrediction extends Scoreline {
  points: number | null;
}

/** Ce que le modèle avait consigné avant le coup d'envoi. */
export interface ModelPick {
  status: "pick";
  /** Score le plus probable. */
  score: Scoreline;
  /** Issue la plus probable ; elle peut différer de celle du score le plus probable. */
  outcome: MatchOutcome;
  /** Probabilité de cette issue, entre 0 et 1. */
  probability: number;
  /** ISO 8601 */
  writtenAt: string;
}

/**
 * `uncovered` : hors Ligue 1. `missing` : aucune prédiction consignée avant le coup d'envoi.
 * `unavailable` : journal illisible, on ne sait pas.
 */
export type ModelSide = ModelPick | { status: "uncovered" | "missing" | "unavailable" };

export interface Versus<T> {
  me: T;
  model: T;
}

export interface DuelResult {
  points: Versus<number>;
  /** Issue 1/N/2 trouvée ou non. */
  outcome: Versus<boolean>;
}

export interface SeasonDuel {
  played: number;
  /** Matchs de Ligue 1 pronostiqués et joués, écartés faute de prédiction consignée. */
  withoutModel: number;
  points: Versus<number>;
  /** Nombre d'issues 1/N/2 trouvées. */
  outcomes: Versus<number>;
}

export interface MatchPredictionData {
  /** Faux : le résultat n\'arrive plus automatiquement, les points non plus. */
  isTracked: boolean;
  matchId: number;
  competitionLabel: string;
  homeTeam: string;
  awayTeam: string;
  /** ISO 8601 */
  kickoff: string;
  /** Horaire pas encore fixé : la clôture affichée est provisoire. */
  timeTbd: boolean;
  /** Reporté sans nouvelle date. */
  postponed: boolean;
  /** Évalué côté serveur au rendu ; l'action refait la vérification. */
  isOpen: boolean;
  mine: UserPrediction | null;
  /** Vide avant le coup d'envoi : les pronos des autres restent cachés. */
  distribution: PredictionDistribution | null;
  /** Résultat réel (snapshots football), jamais le score simulé. */
  result: Scoreline | null;
  model: ModelSide;
  /** Cumul de la saison face au modèle, après le coup d'envoi d'un match de Ligue 1. */
  seasonDuel: SeasonDuel | null;
}

export interface RateablePlayer {
  key: string;
  name: string;
  shortName: string;
  jersey: number | null;
  position: PlayerPosition;
  role: string | null;
  starter: boolean;
}

export interface PlayerRatingSummary {
  key: string;
  name: string;
  average: number;
  votes: number;
}

export interface MotmSummary {
  key: string;
  name: string;
  votes: number;
}

export interface MatchRatingsData {
  matchId: number;
  window: RatingWindow;
  opensAt: string;
  closesAt: string;
  teamName: string | null;
  players: RateablePlayer[];
  mine: Record<string, number>;
  myMotm: string | null;
  /** Faux si la lecture des votes a échoué : une liste vide ne veut alors pas dire « aucun vote ». */
  votesReadable: boolean;
  summary: PlayerRatingSummary[];
  motm: MotmSummary[];
}

/** Qui a vu juste sur un match terminé. */
export interface MatchPredictors {
  /** Pronos corrigés ; 0 tant que la synchro n'a pas attribué les points. */
  scored: number;
  exactCount: number;
  outcomeCount: number;
  /** Auteurs du score exact, au plus `WRAP_UP_SIZE`. */
  exact: { userId: string; displayName: string }[];
}

export interface MatchWrapUp {
  /** null : lecture impossible. */
  predictors: MatchPredictors | null;
  /** Tête du classement de la saison. */
  leaderboard: LeaderboardEntry[];
}

export interface MatchCommunityData {
  userId: string | null;
  prediction: MatchPredictionData;
  ratings: MatchRatingsData;
  /** Bilan des pronos, une fois le match terminé. */
  wrapUp: MatchWrapUp | null;
}

export interface LeaderboardEntry {
  rank: number;
  userId: string;
  displayName: string;
  avatarUrl: string | null;
  totalPoints: number;
  exactCount: number;
  outcomeCount: number;
  scoredCount: number;
}

export interface PredictionHistoryItem {
  matchId: number;
  homeTeam: string;
  awayTeam: string;
  kickoff: string;
  prediction: UserPrediction;
  model: ModelSide;
  result: Scoreline | null;
}

export interface MatchToRate {
  matchId: number;
  homeTeam: string;
  awayTeam: string;
  kickoff: string;
  closesAt: string;
  hasVoted: boolean;
}

export interface FanSeasonRating {
  average: number;
  matchesRated: number;
  votes: number;
}
