const POSITION_ORDER = ["GK", "DEF", "MID", "FWD"] as const;

const POSITION_LABELS: Record<(typeof POSITION_ORDER)[number], string> = {
  GK: "Gardiens",
  DEF: "Défenseurs",
  MID: "Milieux",
  FWD: "Attaquants",
};

export function groupPlayersByPosition<T extends { position: string }>(
  players: readonly T[],
): Map<string, T[]> {
  const groups = new Map<string, T[]>();
  for (const pos of POSITION_ORDER) {
    const group = players.filter((p) => p.position === pos);
    if (group.length > 0) {
      groups.set(POSITION_LABELS[pos], group);
    }
  }
  return groups;
}
