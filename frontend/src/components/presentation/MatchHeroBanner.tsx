"use client";

import { memo } from "react";
import { currentSeasonYear, formatSeason } from "@om/db/season";
import { ResultMark } from "@/src/components/ui/ResultMark";
import { shortTeamName, fullTeamName, isOmTeam } from "@/src/lib/ui/teams";
import { formatKickoffLong, joinLabels } from "@/src/lib/ui/fixture";
import { simulationLock } from "@/src/components/presentation/simulation-lock";
import { cn } from "@/src/lib/ui/cn";
import type { MatchPresentationData } from "@/src/lib/data/match-presentation";
import type { FormResultType } from "@/src/lib/match/form";
import { resultFor, type MatchReport, type ScorerLine } from "@/src/lib/match/report";

interface MatchHeroBannerProps {
  data: MatchPresentationData;
  onLaunchSimulation: () => void;
}

/** En-tête du match : l'affiche avant et pendant, le score en titre après. */
export const MatchHeroBanner = memo(function MatchHeroBanner({ data, onLaunchSimulation }: MatchHeroBannerProps) {
  const { match, stadium, competitionLabel, stage, report } = data;

  return (
    <section className="border-y-[6px] border-ink">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-ink py-2.5">
        <p className="label">
          {joinLabels(competitionLabel, stage, formatSeason(currentSeasonYear(new Date(match.date))))}
        </p>
        <p className="label text-ink/60">
          {stadium.name} · {stadium.city} · {" "}
          <span className="inline-block first-letter:uppercase">
            {match.postponed ? "Reporté, nouvelle date à venir" : formatKickoffLong(match.date, match.time_tbd)}
          </span>
        </p>
      </div>

      {report ? <FinalScore data={data} report={report} /> : <Poster data={data} />}

      <div className="flex flex-col items-start justify-between gap-3 border-t border-ink py-4 sm:flex-row sm:items-center">
        {report ? (
          <FinalFooter data={data} report={report} />
        ) : data.phase === "during" ? (
          <DuringFooter resultPending={data.resultPending} isTracked={data.isTracked} />
        ) : (
          <>
            <p className="label text-ink/60">Avant-match</p>
            {data.isNextMatch ? (
              <button
                type="button"
                onClick={onLaunchSimulation}
                className="stamp label inline-flex items-center gap-3 border border-ink bg-accent px-6 py-3.5 text-sm text-on-accent"
              >
                Lancer la simulation <span className="arrow">→</span>
              </button>
            ) : (
              <span className="label border border-dashed border-ink px-4 py-2.5 text-ink/60">
                {simulationLock(data).short}
              </span>
            )}
          </>
        )}
      </div>
    </section>
  );
});

/** Le site ne suit pas le score en direct : on le dit, plutôt que d'afficher un 0-0. */
function DuringFooter({ resultPending, isTracked }: { resultPending: boolean; isTracked: boolean }) {
  return (
    <>
      <p className={cn("label px-2 py-1", resultPending ? "border border-dashed border-ink" : "bg-live text-on-accent")}>
        {!resultPending ? "Match commencé" : isTracked ? "Résultat en attente" : "Résultat non suivi"}
      </p>
      <p className="editorial text-lg leading-snug text-ink/70">
        {!isTracked
          ? "Les résultats de cette compétition ne sont plus mis à jour automatiquement ici."
          : resultPending
          ? "Le match devrait être terminé. Le score s'affichera dès que la source l'aura publié."
          : "Pas de score en direct ici : le résultat s'affichera après le coup de sifflet final."}
      </p>
    </>
  );
}

const RESULT_LABELS = { V: "Victoire de l'OM", N: "Match nul", D: "Défaite de l'OM" } as const;

function FinalFooter({ data, report }: { data: MatchPresentationData; report: MatchReport }) {
  const result = resultFor(report, isOmTeam(data.match.home_team_name) ? "home" : "away");
  return (
    <>
      <p className="label flex items-center gap-2">
        <ResultMark result={result} size="sm" />
        {RESULT_LABELS[result]}
      </p>
      <p className="label text-ink/60">
        {joinLabels(
          "Score final",
          report.extraTime && "après prolongation",
          report.shootout && `tirs au but ${report.shootout.home}–${report.shootout.away}`,
        )}
      </p>
    </>
  );
}

// ---------------------------------------------------------------------------
// Après : le score en titre
// ---------------------------------------------------------------------------

function FinalScore({ data, report }: { data: MatchPresentationData; report: MatchReport }) {
  const { home_team_name: home, away_team_name: away } = data.match;
  const total = report.score.home + report.score.away;
  return (
    <>
      <h2 className="sr-only">
        {fullTeamName(home)} {report.score.home}, {fullTeamName(away)} {report.score.away}
      </h2>
      <div className="grid md:grid-cols-2">
        <ScoreHalf name={home} goals={report.score.home} scorers={report.scorers.home} align="left" />
        <ScoreHalf name={away} goals={report.score.away} scorers={report.scorers.away} align="right" />
      </div>
      {/* Sans aucun buteur, la source ne les suit pas : rien à signaler match après match. */}
      {report.missingGoals > 0 && report.missingGoals < total && (
        <p className="label border-t border-ink/20 py-2 text-ink/60">
          {`Buteurs incomplets : la source ne détaille que ${total - report.missingGoals} but${total - report.missingGoals > 1 ? "s" : ""} sur ${total}`}
        </p>
      )}
    </>
  );
}

function ScoreHalf({
  name,
  goals,
  scorers,
  align,
}: {
  name: string;
  goals: number;
  scorers: ScorerLine[];
  align: "left" | "right";
}) {
  const label = shortTeamName(name);
  const isRight = align === "right";
  return (
    <div
      className={cn(
        "@container min-w-0 py-6 md:py-10",
        isRight ? "border-t border-ink md:border-t-0 md:pl-8" : "md:border-r md:border-ink md:pr-8",
      )}
    >
      {/* Les deux scores se font face de part et d'autre de la ligne médiane. */}
      <div aria-hidden="true" className={cn("flex items-end justify-between gap-4", isRight && "md:flex-row-reverse")}>
        <p
          className={cn("display min-w-0 [overflow-wrap:anywhere]", isOmTeam(name) ? "text-accent-text" : "text-ink")}
          style={{ fontSize: `min(8rem, ${Math.round(110 / Math.max(label.length, 3))}cqi)` }}
        >
          {label}
        </p>
        <p className="display shrink-0 tabular text-[min(16rem,42cqi)]">{goals}</p>
      </div>
      <ul className={cn("mt-5 space-y-1 text-[13px]", isRight && "md:text-right")} aria-label={`Buteurs, ${fullTeamName(name)}`}>
        {scorers.map((scorer, i) => (
          <li key={i}>
            <span className="font-bold">{scorer.name ?? "Buteur non précisé"}</span>{" "}
            <span className="tabular text-ink/70">{scorer.goals.join(", ")}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Avant et pendant : l'affiche
// ---------------------------------------------------------------------------

/** Face-à-face en split-screen : deux moitiés séparées par la ligne médiane. */
function Poster({ data }: { data: MatchPresentationData }) {
  const { match, homeStanding, awayStanding, homeForm, awayForm, statsLabel } = data;
  // Un classement arrêté est montré plus bas, avec sa date.
  const rankOf = (row: typeof homeStanding) => (row && data.isTracked ? `${row.rank}e · ${row.points} pts` : null);
  return (
    <div className="relative grid md:grid-cols-2">
      <TeamHalf
        name={match.home_team_name}
        side="Domicile"
        align="left"
        standing={rankOf(homeStanding)}
        form={homeForm.formSequence}
        formTitle={`Forme (${statsLabel})`}
      />
      <TeamHalf
        name={match.away_team_name}
        side="Extérieur"
        align="right"
        standing={rankOf(awayStanding)}
        form={awayForm.formSequence}
        formTitle={`Forme (${statsLabel})`}
      />

      {/* Rond central */}
      <div className="pointer-events-none absolute left-1/2 top-1/2 hidden h-28 w-28 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border border-ink bg-paper md:flex">
        <span className="editorial text-2xl text-ink/70">contre</span>
      </div>
    </div>
  );
}

function TeamHalf({
  name,
  side,
  align,
  standing,
  form,
  formTitle,
}: {
  name: string;
  side: string;
  align: "left" | "right";
  standing: string | null;
  form: FormResultType[];
  formTitle: string;
}) {
  const om = isOmTeam(name);
  const label = shortTeamName(name);
  return (
    <div
      className={cn(
        "@container flex min-w-0 flex-col gap-4 py-8 md:py-12",
        align === "left" ? "md:border-r md:border-ink md:pr-20" : "border-t border-ink md:border-t-0 md:pl-20 md:text-right",
      )}
    >
      <p className="label text-ink/60">{side}</p>
      <h2
        className={cn("display [overflow-wrap:anywhere]", om ? "text-accent-text" : "text-ink")}
        // Taille calée sur la largeur de la moitié : un nom long (Olympiacos) rétrécit au lieu d'être coupé.
        style={{ fontSize: `min(10rem, ${Math.round(185 / Math.max(label.length, 3))}cqi)` }}
      >
        {label}
      </h2>
      <p className="label">{fullTeamName(name)}</p>
      <div className={cn("flex flex-wrap items-center gap-3", align === "right" && "md:justify-end")}>
        {standing && <span className="label bg-ink px-2 py-1 text-paper">{standing}</span>}
        <span className="flex items-center gap-1" title={formTitle}>
          {form.map((res, i) => (
            <ResultMark key={i} result={res} size="sm" />
          ))}
        </span>
      </div>
    </div>
  );
}
