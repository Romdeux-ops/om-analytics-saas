/**
 * Points retirés à un club de Ligue 1 par une décision officielle. Les sources de résultats l'intègrent avec retard,
 * ou jamais. À remplir à la main, avec la date d'effet et un article ou un communiqué qui l'atteste.
 */
export interface PointAdjustment {
  /** Nom canonique du club, celui des classements synchronisés. */
  club: string;
  /** Année de début de saison : 2026 pour 2026-2027. */
  seasonYear: number;
  /** Négatif pour un retrait. */
  points: number;
  /** Date de la décision (AAAA-MM-JJ) : un classement antérieur n'en tient pas compte. */
  effectiveOn: string;
  authority: string;
  sourceUrl: string;
}

export const LIGUE1_POINT_ADJUSTMENTS: readonly PointAdjustment[] = [
  {
    club: "Marseille",
    seasonYear: 2026,
    points: -1,
    effectiveOn: "2026-12-17",
    authority: "DNCG",
    sourceUrl:
      "https://www.eurosport.fr/football/ligue-1/2026-2027/ligue-1-la-dncg-retire-un-point-a-lolympique-de-marseille-mais-leve-lencadrement-de-sa-masse-salariale_sto23365680/story.shtml",
  },
];

/** Décisions de la saison déjà en vigueur à cette date. */
export function pointAdjustmentsAt(seasonYear: number, at: Date, all = LIGUE1_POINT_ADJUSTMENTS): PointAdjustment[] {
  return all.filter((a) => a.seasonYear === seasonYear && new Date(a.effectiveOn) <= at);
}

interface AdjustableRow {
  rank: number;
  clubName: string;
  won: number;
  drawn: number;
  goalsFor: number;
  goalsAgainst: number;
  points: number;
}

/**
 * Applique les décisions et refait les rangs. Un club dont les points ne sont plus ceux de ses résultats est laissé
 * tel quel : la source a déjà intégré la décision, elle ne doit pas compter deux fois.
 * À égalité de points et de différence de buts, l'ordre de la source est gardé.
 */
export function applyPointAdjustments<T extends AdjustableRow>(rows: readonly T[], adjustments: readonly PointAdjustment[]): T[] {
  const totals = new Map<string, number>();
  for (const { club, points } of adjustments) totals.set(club, (totals.get(club) ?? 0) + points);

  let changed = false;
  const adjusted = rows.map((row) => {
    const delta = totals.get(row.clubName);
    if (!delta || row.points !== 3 * row.won + row.drawn) return row;
    changed = true;
    return { ...row, points: row.points + delta };
  });
  if (!changed) return adjusted;
  return adjusted
    .sort((a, b) => b.points - a.points || b.goalsFor - b.goalsAgainst - (a.goalsFor - a.goalsAgainst))
    .map((row, i) => ({ ...row, rank: i + 1 }));
}
