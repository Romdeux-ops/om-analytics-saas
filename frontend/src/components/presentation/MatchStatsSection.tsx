import { CompareRow } from "@/src/components/presentation/StandingsComparisonSection";
import type { MatchReport } from "@/src/lib/match/report";

const percent = (n: number) => `${n.toLocaleString("fr-FR")}\u00a0%`;

/** Statistiques du match, sous le score : domicile à gauche, extérieur à droite. */
export function MatchStatsSection({ stats }: { stats: MatchReport["stats"] }) {
  if (!stats) {
    return (
      <p className="editorial text-lg text-ink/60">La source n&apos;a pas publié les statistiques de ce match.</p>
    );
  }
  const { home, away } = stats;
  return (
    <section aria-label="Statistiques du match">
      <p className="label border-b border-ink pb-2 text-ink/60">Le match en chiffres</p>
      <dl>
        <CompareRow label="Possession" home={home.possession} away={away.possession} format={percent} higherIsBetter />
        <CompareRow label="Tirs" home={home.shots} away={away.shots} higherIsBetter />
        <CompareRow label="Tirs cadrés" home={home.shotsOnTarget} away={away.shotsOnTarget} higherIsBetter />
        <CompareRow label="Corners" home={home.corners} away={away.corners} higherIsBetter />
      </dl>
    </section>
  );
}
