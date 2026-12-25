"use client";

import { useState, type ReactNode } from "react";
import Link from "next/link";
import { currentSeasonYear, formatSeason } from "@om/db/season";
import type { MatchPresentationData } from "@/src/lib/data/match-presentation";
import type { MatchLineups } from "@/src/lib/types/lineup";
import { areComplete, hasStarters } from "@/src/lib/lineup/typed";
import { MatchHeroBanner } from "@/src/components/presentation/MatchHeroBanner";
import { MatchStatsSection } from "@/src/components/presentation/MatchStatsSection";
import { TeamFormSection } from "@/src/components/presentation/TeamFormSection";
import { StandingsComparisonSection } from "@/src/components/presentation/StandingsComparisonSection";
import { MatchEditorialSection } from "@/src/components/presentation/MatchEditorialSection";
import { CoachesFaceOffSection } from "@/src/components/presentation/CoachesFaceOffSection";
import { ProbableLineupsSection } from "@/src/components/presentation/ProbableLineupsSection";
import { LiveSimulationView } from "@/src/components/simulation/live/LiveSimulationView";
import { PredictionCard } from "@/src/components/predictions/PredictionCard";
import { PlayerRatingsPanel } from "@/src/components/predictions/PlayerRatingsPanel";
import { PredictorsWrapUp } from "@/src/components/predictions/PredictorsWrapUp";
import { RatingsVerdict } from "@/src/components/predictions/RatingsVerdict";
import { SectionHeading } from "@/src/components/ui/SectionHeading";
import type { MatchCommunityData } from "@/src/lib/predictions/types";
import { simulationLock } from "@/src/components/presentation/simulation-lock";
import { cn } from "@/src/lib/ui/cn";
import { fullTeamName, shortTeamName } from "@/src/lib/ui/teams";
import { useAuth } from "@/src/components/auth/AuthProvider";

export type MatchViewTab = "presentation" | "simulation" | "notes";

interface MatchPresentationViewProps {
  data: MatchPresentationData;
  community?: MatchCommunityData;
  initialTab?: MatchViewTab;
}

/** La fiche d'un match : l'affiche avant, ce qu'on sait pendant, l'édition d'après-match ensuite. */
export function MatchPresentationView({ data, community, initialTab = "presentation" }: MatchPresentationViewProps) {
  const { isAdmin } = useAuth();
  const { phase, match, report } = data;

  // État local réactif pour les compositions
  const [lineups, setLineups] = useState<MatchLineups>(data.lineups);

  const notesAvailable = community !== undefined && community.ratings.window !== "upcoming";
  const [activeTab, setActiveTab] = useState<MatchViewTab>(() => {
    if (initialTab === "notes" && notesAvailable) return "notes";
    if (initialTab === "simulation" && data.isNextMatch) return "simulation";
    return "presentation";
  });
  const openTab = (tab: MatchViewTab) => {
    setActiveTab(tab);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const season = formatSeason(currentSeasonYear(new Date(match.date)), "short");
  const tabs: { id: MatchViewTab; label: string; lockedBecause?: string }[] = [
    { id: "presentation", label: phase === "before" ? "Présentation" : "Le match" },
    // Une fois le match commencé, il n'y a plus rien à simuler.
    ...(phase !== "before"
      ? []
      : data.isNextMatch
        ? [{ id: "simulation" as const, label: "Simulateur live" }]
        : [{ id: "simulation" as const, label: "Simulateur verrouillé", lockedBecause: simulationLock(data).detail }]),
    ...(notesAvailable ? [{ id: "notes" as const, label: "Notes des fans" }] : []),
  ];

  const predictions = community && (
    <section>
      <SectionHeading
        title={phase === "after" ? "Ce qui était prévu" : community.prediction.isOpen ? "À toi de pronostiquer" : "Les pronos"}
        subtitle="Communauté · Pronostics des supporters"
      />
      <PredictionCard data={community.prediction} />
    </section>
  );

  // Sans source pour les feuilles de match, seule la saisie du staff remplit cette rubrique, et ouvre les notes.
  const hasLineups = [lineups.home, lineups.away].some((l) => hasStarters(l) || (l.unavailable ?? []).length > 0);
  const lineupsSection =
    hasLineups || isAdmin ? (
      <ProbableLineupsSection
        lineups={lineups}
        homeTeamName={match.home_team_name}
        awayTeamName={match.away_team_name}
        matchId={match.id}
        isAdmin={isAdmin}
        index={phase === "before" ? "05" : undefined}
        onLineupsChange={(upd) => setLineups(upd)}
      />
    ) : phase === "after" ? (
      <p className="editorial text-lg text-ink/60">La composition de ce match n&apos;a pas été saisie.</p>
    ) : null;

  const preview = <PreMatchSections data={data} season={season} isAdmin={isAdmin} />;

  return (
    <div className="w-full space-y-10">
      <h1 className="sr-only">
        {fullTeamName(match.home_team_name)} – {fullTeamName(match.away_team_name)}
      </h1>

      {/* Match à venir qui n'est pas le prochain : pourquoi il ne se simule pas */}
      {phase === "before" && !data.isNextMatch && <LockBanner data={data} />}

      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-ink">
        <div className="flex items-end gap-1" role="tablist" aria-label="Vue du match">
          {tabs.map(({ id, label, lockedBecause }, i) => {
            const text = `0${i + 1} · ${label}`;
            return lockedBecause ? (
              <span
                key={id}
                title={lockedBecause}
                className="label -mb-px cursor-not-allowed border border-b-0 border-dashed border-ink px-4 py-2 text-ink/40"
              >
                {text}
              </span>
            ) : (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={activeTab === id}
                onClick={() => setActiveTab(id)}
                className={cn(
                  "-mb-px border border-b-0 border-ink px-4 transition-all duration-100",
                  activeTab !== id
                    ? "py-2 text-ink hover:bg-accent hover:py-3 hover:text-on-accent"
                    : id === "simulation"
                      ? "bg-accent py-3 text-on-accent"
                      : "bg-ink py-3 text-paper",
                )}
              >
                <span className="label">{text}</span>
              </button>
            );
          })}
        </div>

        <p className="label pb-2 text-ink/60">
          <span className="text-ink">
            {shortTeamName(match.home_team_name)} – {shortTeamName(match.away_team_name)}
          </span>{" "}
          · Saison {season}
        </p>
      </div>

      {activeTab === "presentation" ? (
        <div className="space-y-16 animate-fade-in">
          <MatchHeroBanner data={data} onLaunchSimulation={() => setActiveTab("simulation")} />

          {phase === "before" && (
            <>
              {predictions}
              {preview}
              {lineupsSection}
              {data.isNextMatch ? <SimulationCta onLaunch={() => openTab("simulation")} /> : <LockedCta data={data} />}
            </>
          )}

          {phase === "during" && (
            <>
              {lineupsSection}
              {predictions}
              <BeforeKickoff>{preview}</BeforeKickoff>
            </>
          )}

          {phase === "after" && (
            <>
              {report && <MatchStatsSection stats={report.stats} />}
              {community && <RatingsVerdict data={community.ratings} onOpenRatings={() => openTab("notes")} />}
              {predictions}
              {community?.wrapUp && (
                <PredictorsWrapUp data={community.wrapUp} currentUserId={community.userId ?? undefined} />
              )}
              {lineupsSection}
              <BeforeKickoff>{preview}</BeforeKickoff>
              {data.nextMatchId && <NextMatchLink matchId={data.nextMatchId} label="Voir le prochain match" />}
            </>
          )}
        </div>
      ) : activeTab === "notes" && community ? (
        <div className="animate-fade-in">
          <PlayerRatingsPanel data={community.ratings} />
        </div>
      ) : (
        <div className="space-y-6 animate-fade-in">
          {/* Bouton retour vers la présentation */}
          <div className="flex items-center justify-between">
            <button
              type="button"
              onClick={() => setActiveTab("presentation")}
              className="label inline-flex items-center gap-2 border-b-2 border-ink pb-0.5 hover:border-accent"
            >
              ← Retour à la présentation du match
            </button>
          </div>

          {/* Simulation live locale, avec les noms des joueurs quand les deux onze sont saisis */}
          <LiveSimulationView data={data} lineups={areComplete(lineups) ? lineups : null} />
        </div>
      )}
    </div>
  );
}

/** Forme, classement, article et bancs : le programme d'avant-match, figé une fois le match commencé. */
function PreMatchSections({ data, season, isAdmin }: { data: MatchPresentationData; season: string; isAdmin: boolean }) {
  const { match, competition, phase } = data;
  const teams = { homeTeamName: match.home_team_name, awayTeamName: match.away_team_name };
  const atKickoff = phase !== "before";
  return (
    <>
      {data.hasSeasonResults ? (
        <TeamFormSection
          {...teams}
          homeForm={data.homeForm}
          awayForm={data.awayForm}
          competition={competition}
          season={season}
          atKickoff={atKickoff}
        />
      ) : (
        <p className="editorial text-lg text-ink/60">
          {data.isTracked || competition === "coupe"
            ? "Les résultats de la saison ne sont pas disponibles pour l'instant : la forme des équipes ne peut pas être calculée."
            : "Les résultats de cette compétition ne sont plus mis à jour automatiquement : la forme des équipes n'est pas affichée."}
        </p>
      )}
      {(!atKickoff || data.hasSeasonResults) && (
        <StandingsComparisonSection
          {...teams}
          homeStanding={data.homeStanding}
          awayStanding={data.awayStanding}
          competition={competition}
          atKickoff={atKickoff}
          frozenAt={data.standingsFrozenAt}
        />
      )}

      {/* Avant-match calculé sur les données de la saison (textes modifiables si admin) */}
      <MatchEditorialSection
        {...teams}
        editorial={data.editorialPreview}
        homeCoach={data.homeCoach.name}
        awayCoach={data.awayCoach.name}
        matchId={match.id}
        isAdmin={isAdmin}
      />
      <CoachesFaceOffSection
        {...teams}
        homeCoach={data.homeCoach}
        awayCoach={data.awayCoach}
        finished={phase === "after"}
      />
    </>
  );
}

/** Sépare ce qui s'est passé de ce qu'on savait avant. */
function BeforeKickoff({ children }: { children: ReactNode }) {
  return (
    <div className="space-y-16 border-t-[6px] border-ink pt-4">
      <header>
        <p className="label text-ink/60">Le programme, tel qu&apos;il était</p>
        <h2 className="display mt-2 text-5xl md:text-7xl">Avant le coup d&apos;envoi</h2>
      </header>
      {children}
    </div>
  );
}

function LockBanner({ data }: { data: MatchPresentationData }) {
  const lock = simulationLock(data);
  return (
    <div className="flex flex-col justify-between gap-3 border border-dashed border-ink p-4 sm:flex-row sm:items-center">
      <p className="text-xs">
        <span className="label mr-2 bg-ink px-1.5 py-0.5 text-paper">{lock.title}</span>
        {lock.detail}
      </p>
      {data.nextMatchId && (
        <Link
          href={`/simulation/${data.nextMatchId}`}
          className="label inline-flex shrink-0 items-center gap-2 border border-ink px-3 py-2 invert-hover"
        >
          Aller au match à simuler <span className="arrow">→</span>
        </Link>
      )}
    </div>
  );
}

function LockedCta({ data }: { data: MatchPresentationData }) {
  const lock = simulationLock(data);
  return (
    <section className="border-y-[6px] border-ink py-10">
      <p className="label text-ink/60">Simulation verrouillée</p>
      <p className="display mt-3 text-5xl text-ink/40 md:text-7xl">{lock.headline}</p>
      <p className="editorial mt-3 max-w-xl text-xl text-ink/70">{lock.detail}</p>
      {data.nextMatchId && <NextMatchLink matchId={data.nextMatchId} label="Aller au match à simuler" className="mt-6" />}
    </section>
  );
}

function NextMatchLink({ matchId, label, className }: { matchId: number; label: string; className?: string }) {
  return (
    <Link
      href={`/simulation/${matchId}`}
      className={cn("stamp label inline-flex items-center gap-3 border border-ink bg-accent px-5 py-3 text-on-accent", className)}
    >
      {label} <span className="arrow">→</span>
    </Link>
  );
}

function SimulationCta({ onLaunch }: { onLaunch: () => void }) {
  return (
    <section className="ink-block relative left-1/2 w-screen -translate-x-1/2 py-14 md:py-20">
      <div className="mx-auto grid max-w-[1400px] gap-8 px-4 md:grid-cols-12 md:px-8 lg:px-12">
        <div className="md:col-span-8">
          <p className="label text-paper/60">Prêt pour le coup d&apos;envoi</p>
          <h3 className="display mt-3 text-[clamp(3.5rem,8vw,7.5rem)]">
            Que le match <span className="text-accent-inverse">commence.</span>
          </h3>
        </div>
        <div className="flex flex-col justify-end gap-6 md:col-span-4">
          <p className="editorial text-xl leading-snug text-paper/75">
            Simulation de démonstration minute par minute : score, xG, notes des joueurs et classement en direct.
          </p>
          <button
            type="button"
            onClick={onLaunch}
            className="label inline-flex w-fit items-center gap-3 border border-paper bg-accent px-6 py-4 text-sm text-on-accent transition-all duration-150 hover:-translate-x-0.5 hover:-translate-y-0.5 hover:shadow-[5px_5px_0_0_var(--paper)] active:translate-x-0 active:translate-y-0 active:shadow-none"
          >
            Accéder au simulateur <span className="arrow">→</span>
          </button>
        </div>
      </div>
    </section>
  );
}
