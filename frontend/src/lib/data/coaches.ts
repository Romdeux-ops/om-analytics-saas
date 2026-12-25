import type { UsualFormation } from "@/src/lib/data/season-matches";
import type { TeamStyle } from "@/src/lib/preview/compose";

/**
 * Banc d'une équipe. Le nom est celui enregistré pour ce match par la synchro, figé au coup d'envoi, ou la
 * correction du staff ; le schéma et le style sont calculés sur les matchs joués, jamais décrits de mémoire.
 */
export interface CoachProfile {
  /** null : entraîneur inconnu de la source, à renseigner par le staff. */
  name: string | null;
  formation: UsualFormation | null;
  style: TeamStyle | null;
}
