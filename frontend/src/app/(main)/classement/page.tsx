import type { Metadata } from "next";
import { FixtureList } from "@/src/components/calendrier/FixtureList";
import { ClassementView } from "@/src/components/classement/ClassementView";
import { StandingsTable } from "@/src/components/classement/StandingsTable";
import { EuropeRace } from "@/src/components/classement/EuropeRace";
import { DrawPlaceholder } from "@/src/components/classement/DrawPlaceholder";
import { PageSectionHeader } from "@/src/components/layout/PageSectionHeader";
import { getOmFixtures } from "@/src/lib/data/calendar";
import { pageMetadata } from "@/src/lib/site";
import {
  COMPETITIONS,
  getCompetition,
  getEuropaStandings,
  getLigue1Standings,
  standingsMatchday,
} from "@/src/lib/data/competitions";

export const revalidate = 300;

export const metadata: Metadata = pageMetadata({
  title: "Classements",
  description: "Classement de Ligue 1 et de la phase de ligue d'Europa League, avec la position de l'OM.",
  path: "/classement",
});

export default async function ClassementPage() {
  const ligue1 = getCompetition("ligue1");
  const europa = getCompetition("europa");
  const coupe = getCompetition("coupe");
  const [ligue1Standings, europaStandings, coupeFixtures] = await Promise.all([
    getLigue1Standings(),
    getEuropaStandings(),
    getOmFixtures("coupe"),
  ]);
  const panels = {
    ligue1: (
      <>
        <StandingsTable
          competition="ligue1"
          standings={ligue1Standings}
          title={ligue1.label}
          season={ligue1.season}
          badgeLabel={`Journée ${standingsMatchday(ligue1Standings)}`}
        />
        <EuropeRace className="mt-14" />
      </>
    ),
    europa: (
      <StandingsTable
        competition="europa"
        standings={europaStandings}
        title={europa.label}
        season={europa.season}
        badgeLabel={`Journée ${standingsMatchday(europaStandings)} · Phase de ligue`}
      />
    ),
    // La Coupe n'a pas de classement : le parcours de l'OM en tient lieu.
    coupe:
      coupeFixtures.length > 0 ? (
        <FixtureList fixtures={coupeFixtures} title={coupe.label} season={coupe.season} />
      ) : (
        <DrawPlaceholder competition={coupe} />
      ),
  };

  return (
    <div>
      <PageSectionHeader
        title={
          <>
            Classe<span className="text-accent-text">ments</span>
          </>
        }
        subtitle="Ligue 1 · Europa League · Coupe de France"
      />

      <ClassementView competitions={COMPETITIONS} panels={panels} />
    </div>
  );
}
