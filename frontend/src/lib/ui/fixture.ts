import type { CalendarFixture } from "@/src/lib/types/fixture";

const PARIS_TZ = "Europe/Paris";

type Stage = Pick<CalendarFixture, "competition" | "matchday" | "round">;

/** « J15 » (ou « Journée 15 »), « 32es de finale »… Vide quand la source ne donne ni tour ni journée. */
export function stageLabel(fixture: Stage, style: "short" | "long" = "short"): string {
  if (fixture.round) return fixture.round;
  // En Coupe, le numéro de match n'est pas un tour : mieux vaut ne rien écrire.
  if (fixture.competition === "coupe" || fixture.matchday <= 0) return "";
  return style === "long" ? `Journée ${fixture.matchday}` : `J${fixture.matchday}`;
}

/** Assemble les parties non vides d'un surtitre : « Coupe de France · 32es de finale ». */
export function joinLabels(...parts: (string | false | null | undefined)[]): string {
  return parts.filter(Boolean).join(" · ");
}

/** « dimanche 20 décembre à 14:45 », ou « … · horaire à confirmer ». */
export function formatKickoffLong(date: Date | string, timeTbd: boolean): string {
  const format = (options: Intl.DateTimeFormatOptions) =>
    new Intl.DateTimeFormat("fr-FR", { ...options, timeZone: PARIS_TZ }).format(new Date(date));
  const day: Intl.DateTimeFormatOptions = { weekday: "long", day: "numeric", month: "long" };
  return timeTbd ? `${format(day)} · horaire à confirmer` : format({ ...day, hour: "2-digit", minute: "2-digit" });
}
