/**
 * Le calcul commun à l'étude et au simulateur : même poids, même probabilité des deux côtés.
 */
import type { SimPlayer } from "../types";
import type { CoachHabits, Move, Period, Phase, Role, ScoreState, Stake, WindowsUsed } from "./types";

export const HALF_TIME = 46;
/** Dernière minute où un changement est envisagé : 90+2. */
export const LAST_MINUTE = 92;

const LINE: Record<Role, number> = { CB: 0, FB: 0, CM: 1, AM: 2, ST: 2 };
/** Sans habitude connue, le rôle se déduit du poste de l'effectif. */
export const DEFAULT_ROLE: Record<Exclude<SimPlayer["position"], "GK">, Role> = { DEF: "CB", MID: "CM", FWD: "ST" };

export const scoreState = (lead: number): ScoreState => (lead < 0 ? "trailing" : lead === 0 ? "level" : lead === 1 ? "leading" : "leadingWide");
export const stakeOf = (lead: number): Stake => (lead < 0 ? "trailing" : lead === 0 ? "level" : "ahead");
export const periodOf = (minute: number): Period =>
  minute <= HALF_TIME ? "halfTime" : minute < 60 ? "47-59" : minute < 70 ? "60-69" : minute < 80 ? "70-79" : minute < 87 ? "80-86" : "87-92";
/** Trop tôt après la dernière fenêtre pour en ouvrir une autre ? */
export const isTooSoon = (timing: Pick<CoachHabits["timing"], "minGap">, minute: number, lastWindow: number | null) =>
  lastWindow !== null && minute - lastWindow < timing.minGap.minutes;
export const phaseOf = (minute: number): Phase => (minute < 70 ? "before70" : "from70");

export function moveOf(out: Role, incoming: Role): Move {
  if (out === incoming) return "sameRole";
  const step = LINE[incoming] - LINE[out];
  if (LINE[out] === 0 && step > 0) return "openDefence";
  if (out === "ST" && step < 0) return "strikerBack";
  if (out === "CB" || incoming === "CB") return "centreBack";
  return step === 0 ? "sameLine" : step > 0 ? "forward" : "back";
}

export const roleOf = (habits: Pick<CoachHabits, "players">, player: Pick<SimPlayer, "id" | "position">): Role =>
  habits.players[player.id]?.role ?? DEFAULT_ROLE[player.position === "GK" ? "DEF" : player.position];

/** Ce que l'entraîneur sait au moment d'ouvrir, ou non, une fenêtre de changement. */
export interface Moment {
  minute: number;
  lead: number;
  isHome: boolean;
  /** Fenêtres déjà utilisées, mi-temps non comprise. */
  windowsUsed: number;
}

export const usedKey = (windowsUsed: number): WindowsUsed => (windowsUsed <= 0 ? "0" : windowsUsed === 1 ? "1" : "2");

/** Probabilité d'ouvrir une fenêtre de changement à cette minute. */
export function openingProbability(timing: CoachHabits["timing"], { minute, lead, isHome, windowsUsed }: Moment): number {
  const period = periodOf(minute);
  const rate = timing.openings[period].perMinute * timing.byScore[scoreState(lead)][phaseOf(minute)].index;
  return Math.min(1, rate * timing.byVenue[isHome ? "home" : "away"].index * timing.byWindowsUsed[usedKey(windowsUsed)][period].index);
}

export function leaveWeight(habits: CoachHabits, player: SimPlayer, lead: number): number {
  const own = habits.players[player.id];
  return habits.leavesByRole[roleOf(habits, player)].index * (own ? own.leaves.index * own.leavesByStake[stakeOf(lead)].index : 1);
}

export function enterWeight(habits: CoachHabits, out: SimPlayer, incoming: SimPlayer, lead: number): number {
  const role = roleOf(habits, incoming);
  const move = moveOf(roleOf(habits, out), role);
  const moveIndex = habits.moves.overall[move].index * habits.moves.byScore[scoreState(lead)][move].index;
  const pair = habits.pairs.find((p) => p.out === out.id && p.in === incoming.id)?.index ?? 1;
  return habits.entersByRole[role].index * (habits.players[incoming.id]?.enters.index ?? 1) * moveIndex * pair;
}
