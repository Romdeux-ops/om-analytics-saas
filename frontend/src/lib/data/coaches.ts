import type { TeamStyle } from "@/src/lib/preview/compose";

/**
 * Banc d'une équipe. Le nom est celui enregistré pour ce match par la synchro, figé au coup d'envoi, ou la
 * correction du staff ; le style est calculé sur les matchs joués, jamais décrit de mémoire.
 */
export interface CoachProfile {
  /** null : entraîneur inconnu de la source, à renseigner par le staff. */
  name: string | null;
  /** null sans statistiques de match (possession, tirs). */
  style: TeamStyle | null;
}
