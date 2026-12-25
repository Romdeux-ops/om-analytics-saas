import type { SeasonProjectionRow } from "@om/db";
import { isOmTeam } from "@/src/lib/ui/teams";

type Projection = Pick<SeasonProjectionRow, "matchday" | "places" | "probabilities">;

export interface RaceContender {
  clubName: string;
  isOm: boolean;
  probability: number;
  label: string;
}

export interface EuropeRace {
  places: number;
  matchday: number;
  /** « 66 % ». */
  chance: string;
  /** Évolution depuis la dernière valeur publiée lors d'une journée antérieure. */
  trend: string;
  /** Clubs encore en course, du mieux au moins bien placé ; l'OM y est toujours. */
  contenders: RaceContender[];
}

/** En dessous, un club n'est pas listé. */
const MIN_LISTED = 0.01;

/**
 * Pourcentage entier : l'erreur de simulation est inférieure au point. « 0 % » et « 100 % » sont réservés
 * aux certitudes, un club très mal ou très bien placé n'en étant pas une.
 */
export function formatChance(p: number): string {
  if (p === 0 || p === 1) return `${100 * p} %`;
  if (p < 0.01) return "< 1 %";
  if (p > 0.99) return "> 99 %";
  return `${Math.round(100 * p)} %`;
}

/** Ce que le site affiche de la projection. Null si l'OM n'y figure pas. */
export function describeEuropeRace(latest: Projection, previous: Projection | null): EuropeRace | null {
  const contenders = Object.entries(latest.probabilities)
    .map(([clubName, probability]) => ({ clubName, isOm: isOmTeam(clubName), probability, label: formatChance(probability) }))
    .filter((c) => c.isOm || c.probability >= MIN_LISTED)
    .sort((a, b) => b.probability - a.probability || a.clubName.localeCompare(b.clubName, "fr"));
  const om = contenders.find((c) => c.isOm);
  if (!om) return null;

  const before = previous && Object.entries(previous.probabilities).find(([club]) => isOmTeam(club))?.[1];
  return { places: latest.places, matchday: latest.matchday, chance: om.label, trend: describeTrend(om, before ?? null, previous), contenders };
}

/** Les deux valeurs telles qu'elles étaient affichées : le lecteur peut refaire la comparaison. */
function describeTrend(om: RaceContender, before: number | null, previous: Projection | null): string {
  if (before === null || !previous) return "Première valeur publiée : l'évolution viendra avec la prochaine journée";
  const was = formatChance(before);
  if (was === om.label) return `Stable depuis la J${previous.matchday}`;
  return `En ${om.probability > before ? "hausse" : "baisse"} : ${was} à la J${previous.matchday}`;
}
