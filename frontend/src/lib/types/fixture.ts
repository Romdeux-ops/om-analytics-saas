import type { CompetitionId } from "@/src/lib/types/competition";

export interface CalendarFixture {
  /** Compétition à laquelle appartient le match */
  competition: CompetitionId;
  /** Identifiant chez la source, préfixé ; rattache le match à sa ligne dans `matches`. */
  externalId?: string;
  /** Numéro de journée / tour (0 si non pertinent) */
  matchday: number;
  /** Tour à élimination directe (« 32es de finale ») */
  round?: string;
  /** Stade annoncé par la source */
  venue?: { name: string; city?: string };
  /** Nom canonique aligné sur competitions.ts / teams.ts */
  homeTeam: string;
  awayTeam: string;
  /** ISO 8601 avec offset Europe/Paris */
  date: string;
  /** Horaire non confirmé — affiche la date seule */
  timeTbd: boolean;
  /** Reporté sans nouvelle date */
  postponed?: boolean;
  played: boolean;
  homeScore?: number;
  awayScore?: number;
  /** Prévu pour la future couche simulation */
  isSimulated?: boolean;
}
