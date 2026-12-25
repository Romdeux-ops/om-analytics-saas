import type { ProbableLineup } from "@/src/lib/types/lineup";
import type { RateablePlayer } from "./types";

/** Clé de rapprochement entre noms des compositions (notes) et noms de l'effectif en base. */
export function normalizePlayerName(name: string): string {
  return name
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

/** Joueurs notables : les titulaires, puis les remplaçants entrés en jeu quand on les connaît. */
export function rateablePlayersOf(lineup: ProbableLineup | null): RateablePlayer[] {
  if (!lineup) return [];

  const entered = lineup.enteredIds && new Set(lineup.enteredIds);
  const seen = new Set<string>();
  const players: RateablePlayer[] = [];

  for (const slot of lineup.starters) {
    if (!slot.player.id || seen.has(slot.player.id)) continue;
    seen.add(slot.player.id);
    players.push({
      key: slot.player.id,
      name: slot.player.displayName || slot.player.shortName,
      shortName: slot.player.shortName || slot.player.displayName,
      jersey: slot.player.jersey,
      position: slot.player.position,
      role: slot.role,
      starter: true,
    });
  }

  for (const player of lineup.substitutes) {
    if (!player.id || seen.has(player.id) || (entered && !entered.has(player.id))) continue;
    seen.add(player.id);
    players.push({
      key: player.id,
      name: player.displayName || player.shortName,
      shortName: player.shortName || player.displayName,
      jersey: player.jersey,
      position: player.position,
      role: null,
      starter: false,
    });
  }

  return players;
}
