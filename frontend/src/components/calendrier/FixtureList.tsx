import { useId } from "react";
import { FixtureRow } from "@/src/components/calendrier/FixtureRow";
import { DataFreshness } from "@/src/components/ui/DataFreshness";
import { splitFixtures } from "@/src/lib/calendar/sections";
import type { CalendarFixture } from "@/src/lib/types/fixture";
import { formatSeason } from "@om/db/season";

const PARIS_TZ = "Europe/Paris";

function monthKey(dateStr: string): string {
  const date = new Date(dateStr);
  return new Intl.DateTimeFormat("fr-FR", {
    month: "long",
    year: "numeric",
    timeZone: PARIS_TZ,
  }).format(date);
}

function groupByMonth(fixtures: readonly CalendarFixture[]): Map<string, CalendarFixture[]> {
  const groups = new Map<string, CalendarFixture[]>();
  for (const fixture of fixtures) {
    const key = monthKey(fixture.date);
    const list = groups.get(key) ?? [];
    list.push(fixture);
    groups.set(key, list);
  }
  return groups;
}

const matchCount = (count: number) => `${count} match${count > 1 ? "s" : ""}`;

interface FixtureListProps {
  fixtures: readonly CalendarFixture[];
  /** Titre affiché en tête (ex. "Ligue 1", "Calendrier général") */
  title?: string;
  season?: string;
  /** Affiche le badge de compétition sur chaque ligne */
  showCompetition?: boolean;
  /** Note d'information optionnelle (ex. tirages à venir) */
  note?: string;
}

/** Le calendrier ouvert sur aujourd'hui : dernier résultat et prochains matchs, le reste de la saison replié. */
export function FixtureList({
  fixtures,
  title = "Ligue 1",
  season = formatSeason(),
  showCompetition = false,
  note,
}: FixtureListProps) {
  const { earlier, lastResult, missing, upcoming, postponed, later } = splitFixtures(fixtures);
  const competitions = [...new Set(fixtures.map((f) => f.competition))];

  return (
    <section className="flex flex-col">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <h2 className="display text-4xl text-ink md:text-6xl">
          {title} <span className="text-accent-text">{season}</span>
        </h2>
        <span className="label border border-ink bg-ink px-2 py-1 text-paper">{matchCount(fixtures.length)}</span>
      </div>

      {note && <p className="editorial mb-8 max-w-2xl text-xl leading-snug text-ink/70">{note}</p>}

      <div className="space-y-10">
        {earlier.length > 0 && (
          <FoldedFixtures label="Matchs précédents" fixtures={earlier} showCompetition={showCompetition} />
        )}
        {lastResult && (
          <FixtureGroup title="Dernier résultat" fixtures={[lastResult]} showCompetition={showCompetition} />
        )}
        {missing.length > 0 && (
          <FixtureGroup title="Sans résultat" fixtures={missing} showCompetition={showCompetition} />
        )}
        <MonthGroups fixtures={upcoming} showCompetition={showCompetition} />
        {postponed.length > 0 && (
          <FixtureGroup title="Date à fixer" fixtures={postponed} showCompetition={showCompetition} />
        )}
        {later.length > 0 && (
          <FoldedFixtures label="Suite de la saison" fixtures={later} showCompetition={showCompetition} />
        )}
      </div>

      <div className="mt-10 flex flex-wrap items-center justify-between gap-3 border-t border-ink pt-3">
        <p className="label text-ink/50">
          {fixtures.length} rencontre{fixtures.length > 1 ? "s" : ""}
        </p>
        <DataFreshness competitions={competitions} />
      </div>
    </section>
  );
}

interface FixturesProps {
  fixtures: readonly CalendarFixture[];
  showCompetition: boolean;
}

/** Repli natif : clavier, lecteurs d'écran et recherche dans la page fonctionnent sans JavaScript. */
function FoldedFixtures({ label, fixtures, showCompetition }: FixturesProps & { label: string }) {
  return (
    <details className="group/fold">
      <summary className="flex cursor-pointer list-none items-center justify-between gap-3 border border-ink px-3 py-3 transition-colors duration-100 hover:bg-ink hover:text-paper sm:px-5 [&::-webkit-details-marker]:hidden">
        <span className="display text-2xl md:text-3xl">{label}</span>
        <span className="label flex shrink-0 items-center gap-3">
          {matchCount(fixtures.length)}
          <span aria-hidden="true" className="text-lg leading-none group-open/fold:hidden">+</span>
          <span aria-hidden="true" className="hidden text-lg leading-none group-open/fold:inline">−</span>
        </span>
      </summary>
      <div className="mt-6 space-y-10">
        <MonthGroups fixtures={fixtures} showCompetition={showCompetition} />
      </div>
    </details>
  );
}

function MonthGroups({ fixtures, showCompetition }: FixturesProps) {
  return Array.from(groupByMonth(fixtures), ([month, monthFixtures]) => (
    <FixtureGroup key={month} title={month} fixtures={monthFixtures} showCompetition={showCompetition} />
  ));
}

function FixtureGroup({ title, fixtures, showCompetition }: FixturesProps & { title: string }) {
  // Un même mois peut figurer dans deux parties de la liste : l'identifiant ne peut pas venir du titre.
  const titleId = useId();
  return (
    <section aria-labelledby={titleId} className="grid gap-3 md:grid-cols-[9rem_1fr] md:gap-6">
      <h3
        id={titleId}
        className="display border-t-[6px] border-ink pt-2 text-3xl text-ink md:sticky md:top-4 md:self-start"
      >
        {title}
      </h3>
      <ul className="space-y-2">
        {fixtures.map((fixture) => (
          <li key={fixture.externalId ?? `${fixture.competition}-${fixture.matchday}-${fixture.date}`}>
            <FixtureRow fixture={fixture} showCompetition={showCompetition} />
          </li>
        ))}
      </ul>
    </section>
  );
}
