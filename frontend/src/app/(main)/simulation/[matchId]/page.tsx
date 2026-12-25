import type { Metadata } from "next";
import nextDynamic from "next/dynamic";
import { Button } from "@/src/components/ui/Button";
import { CardSkeleton } from "@/src/components/ui/CardSkeleton";
import { getMatch } from "@/src/lib/data/match";
import { getMatchPresentationData } from "@/src/lib/data/match-presentation";
import { getMatchCommunityData } from "@/src/lib/predictions/queries.server";
import type { MatchViewTab } from "@/src/components/presentation/MatchPresentationView";
import { hasKickedOff } from "@/src/lib/predictions/window";
import { pageMetadata } from "@/src/lib/site";
import { fullTeamName, shortTeamName } from "@/src/lib/ui/teams";

export const dynamic = "force-dynamic";

const MatchPresentationView = nextDynamic(
  () => import("@/src/components/presentation/MatchPresentationView").then((mod) => mod.MatchPresentationView),
  { loading: () => <CardSkeleton rows={8} className="min-h-[70vh]" /> },
);

interface SimulationPageProps {
  params: Promise<{ matchId: string }>;
  searchParams: Promise<{ tab?: string }>;
}

const TABS: readonly MatchViewTab[] = ["presentation", "simulation", "notes"];

export async function generateMetadata({ params }: SimulationPageProps): Promise<Metadata> {
  const { matchId } = await params;
  const match = await getMatch(matchId);
  if (!match) return { title: "Match introuvable", robots: { index: false } };

  const affiche = `${fullTeamName(match.home_team_name)} – ${fullTeamName(match.away_team_name)}`;
  return pageMetadata({
    title: `${shortTeamName(match.home_team_name)} – ${shortTeamName(match.away_team_name)}`,
    description: hasKickedOff(match)
      ? `${affiche} : le match, les notes et les pronos des supporters.`
      : `Avant-match ${affiche} : forme, classement, compositions probables et simulation.`,
    path: `/simulation/${match.id}`,
  });
}

export default async function SimulationPage({ params, searchParams }: SimulationPageProps) {
  const [{ matchId }, { tab }] = await Promise.all([params, searchParams]);
  const id = Number(matchId);

  if (Number.isNaN(id)) {
    return <SimulationError message="Identifiant de match invalide." />;
  }

  const match = await getMatch(matchId);

  if (!match) {
    return <SimulationError message="Ce match n'existe pas ou a été supprimé." />;
  }

  const presentationData = await getMatchPresentationData(match);
  const community = await getMatchCommunityData(match, presentationData.phase === "after");
  const initialTab = TABS.find((t) => t === tab);

  return <MatchPresentationView data={presentationData} community={community} initialTab={initialTab} />;
}

function SimulationError({ message }: { message: string }) {
  return (
    <section className="min-h-[50vh] border-t-[6px] border-ink pt-3">
      <p className="label text-live-text">Hors-jeu</p>
      <h2 className="display mt-3 text-6xl text-ink md:text-8xl">Match introuvable</h2>
      <p className="editorial mb-8 mt-4 max-w-xl text-xl text-ink/70">{message}</p>
      <Button href="/" variant="ghost">
        ← Retour à la Une
      </Button>
    </section>
  );
}
