import type { LineupOrigin, MatchLineups } from "@/src/lib/types/lineup";

/** D'où sort le onze affiché, dit au lecteur. */
const ORIGIN_NOTES: Record<LineupOrigin, string> = {
  official: "feuille de match",
  staff: "choix de la rédaction",
  "last-match": "dernier onze aligné",
  squad: "les plus titularisés",
};

export const isOfficial = (origin: LineupOrigin | undefined): boolean => origin === "official";

/** « Officiel · feuille de match », « Probable · dernier onze aligné ». */
export function originLabel(origin: LineupOrigin | undefined): string {
  const status = isOfficial(origin) ? "Officiel" : "Probable";
  return origin ? `${status} · ${ORIGIN_NOTES[origin]}` : status;
}

/** Les deux feuilles paraissent ensemble : l'affiche est officielle ou elle ne l'est pas. */
export const areOfficial = (lineups: MatchLineups | null): boolean =>
  lineups !== null && isOfficial(lineups.home.origin) && isOfficial(lineups.away.origin);
