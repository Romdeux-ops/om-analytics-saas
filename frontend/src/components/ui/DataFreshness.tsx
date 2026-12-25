import { getCompetition } from "@/src/lib/data/competitions";
import { getFootballSnapshot } from "@/src/lib/data/football";
import { isTracked } from "@/src/lib/match/tracking";
import type { CompetitionId } from "@/src/lib/types/competition";
import { cn } from "@/src/lib/ui/cn";
import { describeFreshness, describeFrozen } from "@/src/lib/ui/freshness";

interface DataFreshnessProps {
  /** Compétitions dont le tableau affiche les données. */
  competitions: readonly CompetitionId[];
  className?: string;
}

/** Heure de la dernière synchro sous un tableau ; encadré quand elle est trop ancienne ou que la compétition n'est plus suivie. */
export async function DataFreshness({ competitions, className }: DataFreshnessProps) {
  const snapshots = await Promise.all(competitions.map(async (id) => ({ id, syncedAt: (await getFootballSnapshot(id))?.syncedAt ?? null })));
  const tracked = snapshots.filter((s) => isTracked(s.id));
  const freshness = tracked.length > 0 ? describeFreshness(tracked.map((s) => s.syncedAt)) : null;
  const warnings = [
    ...(freshness && freshness.state !== "fresh" ? [freshness.text] : []),
    ...snapshots.filter((s) => !isTracked(s.id)).map((s) => describeFrozen(getCompetition(s.id).label, s.syncedAt)),
  ];

  return (
    <div className={cn("space-y-1", className)}>
      {freshness?.state === "fresh" && (
        <p className="label text-ink/50">
          <time dateTime={freshness.syncedAt}>{freshness.text}</time>
        </p>
      )}
      {warnings.map((text) => (
        <p key={text} className="label w-fit border border-dashed border-ink px-2 py-1 text-ink" role="status">
          <span aria-hidden="true">! </span>
          {text}
        </p>
      ))}
    </div>
  );
}
