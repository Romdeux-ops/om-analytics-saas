import { currentSeasonYear } from "@om/db/season";
import {
  MAX_PREDICTED_GOALS,
  RATING_CLOSES_AFTER_MS,
  RATING_MAX,
  RATING_MIN,
  RATING_OPENS_AFTER_MS,
  RATING_STEP,
} from "./constants";
import type { RatingWindow } from "./types";

function toMs(date: Date | string): number {
  return new Date(date).getTime();
}

/** Un match reporté garde son ancienne date en base : il n'a pas commencé pour autant. */
export interface MatchTiming {
  date: Date | string;
  postponed: boolean;
}

/** Même règle que `match_has_kicked_off` en base. */
export function hasKickedOff(match: MatchTiming, now = Date.now()): boolean {
  return !match.postponed && now >= toMs(match.date);
}

export function ratingWindowBounds(kickoff: Date | string): { opensAt: Date; closesAt: Date } {
  const start = toMs(kickoff);
  return {
    opensAt: new Date(start + RATING_OPENS_AFTER_MS),
    closesAt: new Date(start + RATING_CLOSES_AFTER_MS),
  };
}

/** Même règle que `rating_window_open` en base. */
export function ratingWindow(match: MatchTiming, now = Date.now()): RatingWindow {
  if (match.postponed) return "upcoming";
  const { opensAt, closesAt } = ratingWindowBounds(match.date);
  if (now < opensAt.getTime()) return "upcoming";
  if (now < closesAt.getTime()) return "open";
  return "closed";
}

export function isValidGoalCount(value: number): boolean {
  return Number.isInteger(value) && value >= 0 && value <= MAX_PREDICTED_GOALS;
}

export function isValidRating(value: number): boolean {
  return (
    Number.isFinite(value) &&
    value >= RATING_MIN &&
    value <= RATING_MAX &&
    Number.isInteger(value / RATING_STEP)
  );
}

/** Début de saison (1er juillet UTC), borne des classements « saison ». */
export function seasonStart(now = new Date()): Date {
  return new Date(Date.UTC(currentSeasonYear(now), 6, 1));
}

export function formatRating(value: number): string {
  return value.toLocaleString("fr-FR", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
}
