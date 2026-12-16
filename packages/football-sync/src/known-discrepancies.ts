/**
 * Écarts vérifiés où la base a raison et la source se trompe : le contrôle quotidien (`data:audit`) ne les
 * signale plus, mais les rappelle dans son rapport. Recopier sujet et détail tels que le rapport les écrit.
 * Une entrée ne vaut que pour ces valeurs : si la base ou la source change, l'écart est de nouveau signalé.
 */
import type { KnownDiscrepancy } from "./data-audit";

export const KNOWN_DISCREPANCIES: readonly KnownDiscrepancy[] = [
  {
    category: "squad",
    subject: "Jeffrey de Lange",
    detail: "n° 1 en base, n° 12 chez ESPN",
    reason: "Le n° 1 est le bon, vérifié par le propriétaire du site ; ESPN affiche le n° 12 par erreur.",
    verifiedOn: "2026-12-16",
  },
];
