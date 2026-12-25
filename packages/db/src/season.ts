/** Année de début de saison : 2026 pour 2026-2027 (bascule au 1er juillet). */
export function currentSeasonYear(now = new Date()): number {
  return now.getUTCMonth() >= 6 ? now.getUTCFullYear() : now.getUTCFullYear() - 1;
}

/** Code de saison des sources et du modèle : « 2627 » pour 2026-2027. */
export const seasonCode = (startYear: number) =>
  `${String(startYear % 100).padStart(2, "0")}${String((startYear + 1) % 100).padStart(2, "0")}`;

/** "long" → "2026-2027", "short" → "2026/27". */
export function formatSeason(startYear = currentSeasonYear(), style: "long" | "short" = "long"): string {
  const endYear = startYear + 1;
  return style === "long" ? `${startYear}-${endYear}` : `${startYear}/${String(endYear).slice(-2)}`;
}
