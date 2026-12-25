import { Button } from "@/src/components/ui/Button";
import { SectionHeading } from "@/src/components/ui/SectionHeading";
import { RATING_MIN_VOTES } from "@/src/lib/predictions/constants";
import { bestRated, canSeeRatings, motmVerdict } from "@/src/lib/predictions/ratings-summary";
import type { MatchRatingsData } from "@/src/lib/predictions/types";
import { formatRating } from "@/src/lib/predictions/window";
import { formatKickoffLong } from "@/src/lib/ui/fixture";

const TOP_SIZE = 5;

interface RatingsVerdictProps {
  data: MatchRatingsData;
  onOpenRatings: () => void;
}

/** Joueur du match et meilleures notes, en tête de la page d'un match terminé. */
export function RatingsVerdict({ data, onOpenRatings }: RatingsVerdictProps) {
  const isVisible = data.votesReadable && canSeeRatings(data);
  const canVote = data.window === "open" && data.players.length > 0;

  return (
    <section>
      <SectionHeading
        className="flex-wrap"
        title="Les notes des fans"
        subtitle="Communauté · Joueurs de l'OM"
        action={
          data.window !== "upcoming" && data.players.length > 0 ? (
            <Button variant={canVote && !isVisible ? "primary" : "ghost"} onClick={onOpenRatings}>
              {canVote && !isVisible ? "Noter les joueurs" : "Toutes les notes"}
            </Button>
          ) : undefined
        }
      />
      {isVisible ? <Verdict data={data} /> : <p className="editorial text-lg text-ink/70">{pendingText(data)}</p>}
    </section>
  );
}

function pendingText({ window, opensAt, players, votesReadable }: MatchRatingsData): string {
  if (!votesReadable) return "Les votes sont momentanément illisibles.";
  if (window === "upcoming") return `Les notes ouvrent ${formatKickoffLong(opensAt, false)}.`;
  if (players.length === 0) return "La composition de l'OM n'est pas publiée : impossible de noter les joueurs.";
  return "Les votes sont ouverts. Les moyennes s'affichent une fois tes notes envoyées.";
}

function Verdict({ data }: { data: MatchRatingsData }) {
  const { total, winners } = motmVerdict(data.motm);
  const top = bestRated(data.summary).slice(0, TOP_SIZE);

  return (
    <div className="grid gap-8 md:grid-cols-12">
      <div className="ink-block p-5 md:col-span-5">
        <p className="label text-paper/60">{winners.length > 1 ? "Joueurs du match, à égalité" : "Joueur du match"}</p>
        {winners.length > 0 ? (
          <>
            {winners.map((w) => (
              <p key={w.key} className="display mt-3 text-5xl [overflow-wrap:anywhere]">
                {w.name}
              </p>
            ))}
            <p className="label mt-4 text-paper/60">
              {winners[0].votes} vote{winners[0].votes > 1 ? "s" : ""} sur {total}
              {winners.length > 1 && " chacun"}
            </p>
          </>
        ) : (
          <p className="editorial mt-3 text-lg leading-snug text-paper/80">
            {total === 0 ? "Personne n'a voté." : `${total} vote${total > 1 ? "s" : ""} seulement.`} Il en faut{" "}
            {RATING_MIN_VOTES} pour désigner un joueur du match.
          </p>
        )}
      </div>

      <div className="md:col-span-7">
        <p className="label border-b border-ink pb-2 text-ink/60">Les mieux notés</p>
        {top.length > 0 ? (
          <ol>
            {top.map((player) => (
              <li key={player.key} className="flex items-center justify-between gap-4 border-b border-ink/15 py-2">
                <span className="min-w-0 truncate text-sm font-bold uppercase">{player.name}</span>
                <span className="flex shrink-0 items-baseline gap-3">
                  <span className="label text-ink/50">{player.votes} votes</span>
                  <span className="display text-3xl tabular text-accent-text">{formatRating(player.average)}</span>
                </span>
              </li>
            ))}
          </ol>
        ) : (
          <p className="editorial mt-3 text-lg text-ink/60">
            Pas de moyenne affichée : aucun joueur n&apos;a reçu {RATING_MIN_VOTES} notes.
          </p>
        )}
      </div>
    </div>
  );
}
