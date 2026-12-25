import Link from "next/link";
import { LeaderboardTable } from "@/src/components/predictions/LeaderboardTable";
import { SectionHeading } from "@/src/components/ui/SectionHeading";
import type { MatchPredictors, MatchWrapUp } from "@/src/lib/predictions/types";
import { joinList } from "@/src/lib/preview/names";

interface PredictorsWrapUpProps {
  data: MatchWrapUp;
  currentUserId?: string;
}

/** Qui avait vu juste sur ce match, et où en est le classement de la saison. */
export function PredictorsWrapUp({ data: { predictors, leaderboard }, currentUserId }: PredictorsWrapUpProps) {
  return (
    <section>
      <SectionHeading title="Les meilleurs pronostiqueurs" subtitle="Communauté · Ce match et la saison" />
      <div className="grid gap-8 md:grid-cols-12">
        <div className="md:col-span-5">
          <p className="label border-b border-ink pb-2 text-ink/60">Sur ce match</p>
          <OnThisMatch predictors={predictors} />
        </div>
        <div className="md:col-span-7">
          <div className="flex items-baseline justify-between gap-3">
            <p className="label text-ink/60">Le classement de la saison</p>
            <Link href="/pronostics" prefetch className="label shrink-0 border-b-2 border-ink pb-0.5 hover:border-accent">
              En entier <span className="arrow">→</span>
            </Link>
          </div>
          <LeaderboardTable entries={leaderboard} currentUserId={currentUserId} />
        </div>
      </div>
    </section>
  );
}

function OnThisMatch({ predictors }: { predictors: MatchPredictors | null }) {
  const text = (content: string) => <p className="editorial mt-3 text-lg text-ink/60">{content}</p>;
  if (!predictors) return text("Les pronos de ce match sont momentanément illisibles.");
  const { scored, exactCount, outcomeCount, exact } = predictors;
  if (scored === 0) return text("Aucun prono corrigé pour l'instant.");

  const others = exactCount - exact.length;
  const names = [...exact.map((e) => e.displayName), ...(others > 0 ? [`${others} autre${others > 1 ? "s" : ""}`] : [])];
  return (
    <>
      <p className="mt-3 flex items-end gap-3">
        <span className="display text-7xl tabular">{exactCount}</span>
        <span className="label pb-1">
          score{exactCount > 1 ? "s" : ""} exact{exactCount > 1 ? "s" : ""}
          <br />
          <span className="text-ink/60">
            sur {scored} prono{scored > 1 ? "s" : ""}
          </span>
        </span>
      </p>
      {exactCount > 0 && <p className="mt-3 text-sm font-bold [overflow-wrap:anywhere]">{joinList(names)}</p>}
      <p className="mt-2 text-xs text-ink/70">
        {outcomeCount === 0
          ? "Aucun autre prono n'avait la bonne issue."
          : `${outcomeCount} autre${outcomeCount > 1 ? "s" : ""} prono${outcomeCount > 1 ? "s" : ""} avec la bonne issue.`}
      </p>
    </>
  );
}
