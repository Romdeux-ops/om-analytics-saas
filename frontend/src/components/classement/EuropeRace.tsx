import { getEuropeRace } from "@/src/lib/data/europe-race";
import type { RaceContender } from "@/src/lib/ui/europe-race";
import { cn } from "@/src/lib/ui/cn";
import { fullTeamName, shortTeamName } from "@/src/lib/ui/teams";

function ContenderLine({ clubName, isOm, probability, label }: RaceContender) {
  return (
    <li className="grid grid-cols-[3.5rem_minmax(0,1fr)_4rem] items-center gap-x-3 border-b border-ink/15 py-1.5 sm:grid-cols-[11rem_minmax(0,1fr)_4rem]">
      <span className={cn("truncate text-[13px] uppercase", isOm ? "font-bold" : "font-medium")}>
        <span className="sm:hidden">{shortTeamName(clubName)}</span>
        <span className="hidden sm:inline">{fullTeamName(clubName)}</span>
      </span>
      <span aria-hidden="true" className="h-3 border-l border-ink">
        <span className={cn("block h-full", isOm ? "bg-accent" : "bg-ink")} style={{ width: `${100 * probability}%` }} />
      </span>
      <span className="text-right text-sm font-bold tabular">{label}</span>
    </li>
  );
}

/** « La course à l'Europe » : les chances de l'OM et de ses rivaux. Rien tant qu'aucune projection n'est publiée. */
export async function EuropeRace({ className }: { className?: string }) {
  const race = await getEuropeRace();
  if (!race) return null;

  return (
    <section className={cn("border-t-[6px] border-ink pt-3", className)} aria-labelledby="course-europe">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="course-europe" className="label text-ink/60">
          La course à l&apos;Europe
        </h2>
        <p className="label text-ink/60">Projection · J{race.matchday}</p>
      </div>

      <div className="mt-4 grid gap-8 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-12">
        <div>
          <p>
            <span className="display block text-4xl text-ink md:text-5xl">OM dans les {race.places}&nbsp;premiers</span>
            <span className="display mt-2 block text-8xl text-accent-text tabular md:text-9xl">{race.chance}</span>
          </p>
          <p className="label mt-3 text-ink">{race.trend}</p>
        </div>

        <ol className="border-t border-ink">
          {race.contenders.map((contender) => (
            <ContenderLine key={contender.clubName} {...contender} />
          ))}
        </ol>
      </div>

      <p className="editorial mt-4 max-w-3xl text-base text-ink/60">
        Et si chacun gardait son rythme ? On prolonge les points par match de chaque club, avec la marge d&apos;erreur
        mesurée sur les saisons passées. Les adversaires restants ne comptent pas. Les {race.places} premiers vont
        directement en Ligue des champions.
      </p>
    </section>
  );
}
