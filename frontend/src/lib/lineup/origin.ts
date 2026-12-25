import type { LineupOrigin, MatchLineups, RosterPlayer, UnavailablePlayer } from "@/src/lib/types/lineup";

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

/** Joueurs que l'effectif d'ESPN signale blessés, à la date du relevé. */
export const injuredIn = (squad: readonly RosterPlayer[], asOf = new Date()): UnavailablePlayer[] =>
  squad.filter((p) => p.isInjured).map((player) => ({ player, reason: "injured", source: "espn", asOf: asOf.toISOString() }));

/** « 13 décembre 2026 », à l'heure de Paris. */
export const sourceDate = (date: Date | string): string =>
  new Intl.DateTimeFormat("fr-FR", { dateStyle: "long", timeZone: "Europe/Paris" }).format(new Date(date));

/** Qui déclare cet absent, et quand. */
export function absenceSourceLabel({ source, asOf }: Pick<UnavailablePlayer, "source" | "asOf">): string {
  if (!source || !asOf) return "Source et date non enregistrées";
  return `${source === "staff" ? "Déclaré par la rédaction" : "Effectif ESPN, relevé"} le ${sourceDate(asOf)}`;
}
