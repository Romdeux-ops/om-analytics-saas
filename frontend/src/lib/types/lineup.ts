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
  age: number;
  nationality: string;
  headshotUrl: string | null;
  appearances: number;
  subIns: number;
  starts: number;
  goals: number;
  assists: number;
  saves: number;
  isInjured: boolean;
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
  /** Qui l'affirme. Absent des compositions enregistrées avant l'ajout de ce champ. */
  source?: "staff" | "espn";
  /** Date de la déclaration, ou du relevé de l'effectif (ISO 8601). */
  asOf?: string;
}

/**
 * D'où vient une composition : feuille de match officielle, correction du staff, dernier onze
 * aligné, ou à défaut les joueurs les plus titularisés de l'effectif.
 */
export type LineupOrigin = "official" | "staff" | "last-match" | "squad";

export interface ProbableLineup {
  /** Absent des compositions enregistrées par le staff avant l'ajout de ce champ. */
  origin?: LineupOrigin;
  /** Schéma annoncé par la source ; l'éditeur, lui, ne propose que les `Formation`. */
  formation: string;
  starters: LineupSlot[];
  substitutes: RosterPlayer[];
  /** Remplaçants entrés en jeu (feuille officielle seulement). */
  enteredIds?: string[];
  unavailable?: UnavailablePlayer[];
  allSquadPlayers?: RosterPlayer[];
}

export interface MatchLineups {
  home: ProbableLineup;
  away: ProbableLineup;
  homeTeam: string;
  awayTeam: string;
}
