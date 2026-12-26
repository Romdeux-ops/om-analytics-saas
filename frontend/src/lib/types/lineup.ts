// ---------------------------------------------------------------------------
// Types pour le système de compositions probables
// ---------------------------------------------------------------------------

export type PlayerPosition = "GK" | "DEF" | "MID" | "FWD";

export interface RosterPlayer {
  id: string;
  displayName: string;
  shortName: string;
  jersey: number | null;
  position: PlayerPosition;
  positionLabel: string;
}

export type Formation =
  | "4-3-3"
  | "4-4-2"
  | "4-2-3-1"
  | "4-2-2-2"
  | "3-5-2"
  | "3-4-3"
  | "5-3-2";

export interface LineupSlot {
  player: RosterPlayer;
  role: string;
  x: number;
  y: number;
}

export type AbsenceReason = "injured" | "suspended";

export interface UnavailablePlayer {
  player: RosterPlayer;
  reason: AbsenceReason;
  /** Qui l'affirme : la rédaction, ou l'effectif d'ESPN dans les saisies d'avant 2027. Absent des plus anciennes. */
  source?: "staff" | "espn";
  /** Date de la déclaration, ou du relevé de l'effectif (ISO 8601). */
  asOf?: string;
}

export interface ProbableLineup {
  /** Présent si la rédaction a saisi cette équipe : seules celles-là s'enregistrent. */
  origin?: "staff";
  formation: string;
  starters: LineupSlot[];
  substitutes: RosterPlayer[];
  unavailable?: UnavailablePlayer[];
  allSquadPlayers?: RosterPlayer[];
}

export interface MatchLineups {
  home: ProbableLineup;
  away: ProbableLineup;
  homeTeam: string;
  awayTeam: string;
}
