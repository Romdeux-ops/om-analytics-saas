import { getFootballSnapshot } from "@/src/lib/data/football";
import type { CompetitionId } from "@/src/lib/types/competition";
import { cn } from "@/src/lib/ui/cn";
import { describeFreshness } from "@/src/lib/ui/freshness";

interface DataFreshnessProps {
  /** Compétitions dont le tableau affiche les données. */
  competitions: readonly CompetitionId[];
  className?: string;
}

/** Heure de la dernière synchro sous un tableau ; encadré quand elle est trop ancienne. */
export async function DataFreshness({ competitions, className }: DataFreshnessProps) {
  const snapshots = await Promise.all(competitions.map(getFootballSnapshot));
  const freshness = describeFreshness(snapshots.map((s) => s?.syncedAt ?? null));

  if (freshness.state === "fresh") {
    return (
      <p className={cn("label text-ink/50", className)}>
        <time dateTime={freshness.syncedAt}>{freshness.text}</time>
      </p>
    );
  }
  return (
    <p className={cn("label w-fit border border-dashed border-ink px-2 py-1 text-ink", className)} role="status">
      <span aria-hidden="true">! </span>
      {freshness.text}
    </p>
  );
}
