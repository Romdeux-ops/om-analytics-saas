/**
 * Entraîneurs corrigés à la main, par nom canonique de club : football-data.org met parfois
 * des semaines à enregistrer un changement.
 *
 * `stale` est le nom que l'API renvoyait au moment de la correction. La correction s'applique
 * tant que l'API renvoie ce nom (ou rien) ; dès qu'elle en donne un autre, c'est l'API qui prime,
 * pour qu'une correction oubliée ici ne devienne pas à son tour une donnée périmée.
 *
 * Liste relevée le 14 décembre 2026.
 */
export const COACH_CORRECTIONS: Readonly<Record<string, { coach: string; stale: string | null }>> = {
  Lyon: { coach: "Carlos Vicens", stale: "Paulo Fonseca" },
  Lens: { coach: "Didier Digard", stale: "Yannick Cahuzac" },
  "Le Havre": { coach: "Valérien Ismaël", stale: "Didier Digard" },
  Strasbourg: { coach: "Vítor Matos", stale: "Hugo Oliveira" },
  Rennes: { coach: "Walid Regragui", stale: "Franck Haise" },
  Brest: { coach: "Julien Lachuer", stale: null },
  Auxerre: { coach: "Will Still", stale: "William Still" },
  Monaco: { coach: "Filipe Luís", stale: "Filipe Luis" },
};

/** Entraîneur à afficher pour un club, à partir du nom renvoyé par l'API. */
export function resolveCoach(team: string, fromApi: string | null): string | null {
  const correction = COACH_CORRECTIONS[team];
  if (correction && (fromApi === null || fromApi === correction.stale)) return correction.coach;
  return fromApi;
}
