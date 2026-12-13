import type { UsualFormation } from "@/src/lib/data/season-matches";
import type { TeamStyle } from "@/src/lib/preview/compose";

/**
 * Banc d'une équipe. Le nom vient de `clubs.coach`, mis à jour par la synchro, ou de la correction
 * du staff ; le schéma et le style sont calculés sur les matchs joués, jamais décrits de mémoire.
 */
export interface CoachProfile {
  /** null : entraîneur inconnu de la source, à renseigner par le staff. */
  name: string | null;
  formation: UsualFormation | null;
  style: TeamStyle | null;
}
