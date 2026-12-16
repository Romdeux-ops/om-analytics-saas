import Link from "next/link";
import { MatchCountdown } from "@/src/components/home/MatchCountdown";
import { getNextOmFixture } from "@/src/lib/data/calendar";
import { getCompetition } from "@/src/lib/data/competitions";
import { formatKickoffLong, joinLabels, stageLabel } from "@/src/lib/ui/fixture";
import { isOmTeam, shortTeamName } from "@/src/lib/ui/teams";
import { cn } from "@/src/lib/ui/cn";

/** Le prochain match en billet pleine largeur : affiche à gauche, talon à droite. */
export async function NextMatchHighlight() {
  const fixture = await getNextOmFixture();

  if (!fixture) {
    return (
      <section className="mb-12 border-t-[6px] border-ink pt-3">
        <p className="label text-ink/60">Prochain match</p>
        <p className="editorial mt-3 text-xl text-ink/70">Aucun match à venir pour l&apos;OM.</p>
      </section>
    );
  }

  const isHome = fixture.homeTeam === "Marseille";
  const competition = getCompetition(fixture.competition);
  const isCup = fixture.competition === "coupe";
  // En Coupe, le club amateur reçoit souvent ailleurs que chez lui : on suit le stade annoncé.
  const place = (isCup && fixture.venue?.city) || shortTeamName(fixture.homeTeam);
  const stage = stageLabel(fixture);

  return (
    <section className="mb-14 grid grid-cols-[minmax(0,1fr)] border border-ink md:grid-cols-[minmax(0,1fr)_18rem]">
      <div className="p-5 md:p-8">
        <p className="label text-ink/60">
          {joinLabels("Billet", competition.label, stageLabel(fixture, "long"))}
        </p>
        <p className="display mt-4 flex flex-wrap items-center gap-x-3 text-[clamp(3.5rem,9vw,8rem)] text-ink">
          <Team name={fixture.homeTeam} />
          <span className="editorial text-[0.3em] normal-case text-ink/60">contre</span>
          <Team name={fixture.awayTeam} />
        </p>
        <p className="mt-4 text-sm font-bold uppercase">
          {isHome ? "Orange Vélodrome, Marseille" : `Déplacement — ${place}`}
          <span className="mx-2 text-ink/40">/</span>
          <span className="inline-block first-letter:uppercase">{formatKickoffLong(fixture.date, fixture.timeTbd)}</span>
        </p>
        <div className="mt-8">
          <MatchCountdown targetDate={fixture.date} />
        </div>
      </div>

      <div className="ink-block flex flex-col justify-between gap-6 border-t border-dashed border-ink p-5 md:border-l md:border-t-0 md:p-6">
        <div>
          <p className="label text-paper/60">Lieu</p>
          <p className="display mt-1 text-4xl">{isHome ? "Vélodrome" : place}</p>
        </div>
        <div>
          <p className="label text-paper/60">{isCup ? "Pronostics" : "Avant-match"}</p>
          <p className="editorial mt-1 text-lg leading-snug text-paper/80">
            {isCup ? "Pas de simulation en Coupe de France, mais ton prono compte." : "Forme, compositions et simulateur."}
          </p>
          <Link
            href={isCup ? "/pronostics" : "/simulation"}
            className="label mt-3 inline-flex items-center gap-2 border-b-2 border-paper pb-0.5 hover:border-accent"
          >
            {isCup ? "Poser mon prono" : "Ouvrir la fiche"} <span className="arrow">→</span>
          </Link>
        </div>
        {stage && (
          <p className={cn("display tabular text-accent-inverse", fixture.round ? "text-4xl" : "text-6xl")}>{stage}</p>
        )}
      </div>
    </section>
  );
}

function Team({ name }: { name: string }) {
  return <span className={cn(isOmTeam(name) ? "text-accent-text" : "text-ink")}>{shortTeamName(name)}</span>;
}
