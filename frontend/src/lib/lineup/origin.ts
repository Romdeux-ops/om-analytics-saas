import type { UnavailablePlayer } from "@/src/lib/types/lineup";

/** « 13 décembre 2026 », à l'heure de Paris. */
export const sourceDate = (date: Date | string): string =>
  new Intl.DateTimeFormat("fr-FR", { dateStyle: "long", timeZone: "Europe/Paris" }).format(new Date(date));

/** Qui déclare cet absent, et quand. */
export function absenceSourceLabel({ source, asOf }: Pick<UnavailablePlayer, "source" | "asOf">): string {
  if (!source || !asOf) return "Source et date non enregistrées";
  return `${source === "staff" ? "Déclaré par la rédaction" : "Effectif ESPN, relevé"} le ${sourceDate(asOf)}`;
}
