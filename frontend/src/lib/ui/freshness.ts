/** Au-delà, la synchro a manqué : le rythme normal est d'une demi-heure, et de six heures et demie la nuit. */
export const STALE_AFTER_MS = 12 * 60 * 60 * 1000;

export type Freshness =
  | { state: "fresh" | "stale"; text: string; syncedAt: string }
  /** Aucune donnée synchronisée : la page affiche les tableaux de secours. */
  | { state: "fallback"; text: string };

const PARIS_TZ = "Europe/Paris";
const dayKey = (date: Date) => new Intl.DateTimeFormat("fr-CA", { timeZone: PARIS_TZ }).format(date);

function clock(date: Date): string {
  return new Intl.DateTimeFormat("fr-FR", { hour: "numeric", minute: "2-digit", timeZone: PARIS_TZ })
    .format(date)
    .replace(":", " h ");
}

/** Âge des données d'un tableau. S'il en croise plusieurs, la source la plus ancienne compte. */
export function describeFreshness(syncedAt: readonly (string | null)[], now = new Date()): Freshness {
  if (syncedAt.length === 0 || syncedAt.some((s) => s === null)) {
    return { state: "fallback", text: "Données de secours, peut-être périmées : synchro indisponible" };
  }
  const oldest = (syncedAt as string[]).reduce((a, b) => (Date.parse(a) <= Date.parse(b) ? a : b));
  const date = new Date(oldest);
  const today = dayKey(date) === dayKey(now);
  const day = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "long", timeZone: PARIS_TZ }).format(date);
  const when = today ? `à ${clock(date)}` : `le ${day} à ${clock(date)}`;

  return now.getTime() - date.getTime() > STALE_AFTER_MS
    ? { state: "stale", text: `Pas de mise à jour depuis ${today ? clock(date) : `le ${day} à ${clock(date)}`}`, syncedAt: oldest }
    : { state: "fresh", text: `Données à jour ${when}`, syncedAt: oldest };
}

/** Compétition sans source automatique : son tableau s'est arrêté à la dernière synchro, ou aux données de secours. */
export function describeFrozen(label: string, syncedAt: string | null): string {
  if (!syncedAt) return `${label} : données de secours, sans mise à jour automatique`;
  const day = new Intl.DateTimeFormat("fr-FR", { dateStyle: "long", timeZone: PARIS_TZ }).format(new Date(syncedAt));
  return `${label} : plus de mise à jour automatique depuis le ${day}`;
}
