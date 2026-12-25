import type { Metadata } from "next";
import { formatSeason } from "@om/db/season";
import { CoachCard } from "@/src/components/effectif/CoachCard";
import { SquadTable } from "@/src/components/effectif/SquadTable";
import { PageSectionHeader } from "@/src/components/layout/PageSectionHeader";
import { getOmSquadPageData } from "@/src/lib/data/squad";
import { getSeasonFanRatings } from "@/src/lib/predictions/queries.server";
import { pageMetadata } from "@/src/lib/site";

export const revalidate = 60;

export const metadata: Metadata = pageMetadata({
  title: "Effectif",
  description: "L'effectif de l'Olympique de Marseille : les joueurs par poste et les notes des supporters.",
  path: "/effectif",
});

export default async function EffectifPage() {
  const [{ squad, coach }, fanRatings] = await Promise.all([
    getOmSquadPageData(),
    getSeasonFanRatings(),
  ]);
  const season = formatSeason();

  return (
    <div>
      <PageSectionHeader
        title={
          <>
            Effec<span className="text-accent-text">tif</span>
          </>
        }
        subtitle={`Olympique de Marseille · Saison ${season}`}
      />

      <CoachCard
        coachName={coach}
        playerCount={squad.length}
        season={season}
      />
      <SquadTable players={squad} season={season} fanRatings={fanRatings} />
    </div>
  );
}
