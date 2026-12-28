import type { PollView } from "./types";

/** Ouvert au vote : ni fermé par un administrateur, ni arrivé à sa date de clôture. */
export function isPollOpen(poll: Pick<PollView, "is_active" | "closes_at">, now = Date.now()): boolean {
  return poll.is_active && (poll.closes_at === null || new Date(poll.closes_at).getTime() > now);
}
