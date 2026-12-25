"use client";

import { memo } from "react";
import { SectionHeading } from "@/src/components/ui/SectionHeading";
import { shortTeamName } from "@/src/lib/ui/teams";
import { cn } from "@/src/lib/ui/cn";
import type { CoachProfile } from "@/src/lib/data/coaches";

interface CoachesFaceOffSectionProps {
  homeCoach: CoachProfile;
  awayCoach: CoachProfile;
  homeTeamName: string;
  awayTeamName: string;
  /** Match terminé : le nom de l'entraîneur d'alors n'est pas conservé. */
  finished?: boolean;
}

export const CoachesFaceOffSection = memo(function CoachesFaceOffSection({
  homeCoach,
  awayCoach,
  homeTeamName,
  awayTeamName,
  finished = false,
}: CoachesFaceOffSectionProps) {
  return (
    <section>
      <SectionHeading
        index="04"
        title="Le duel des bancs"
        subtitle={
          finished ? "Schéma et style observés avant ce match" : "Schéma et style observés sur les matchs joués cette saison"
        }
      />

      <div className="grid md:grid-cols-2">
        <CoachColumn coach={homeCoach} teamName={shortTeamName(homeTeamName)} isHome finished={finished} />
        <CoachColumn coach={awayCoach} teamName={shortTeamName(awayTeamName)} isHome={false} finished={finished} />
      </div>
    </section>
  );
});

function CoachColumn({
  coach,
  teamName,
  isHome,
  finished,
}: {
  coach: CoachProfile;
  teamName: string;
  isHome: boolean;
  finished: boolean;
}) {
  const { formation, style } = coach;
  return (
    <article className={cn("flex flex-col", isHome ? "md:border-r md:border-ink md:pr-8" : "mt-10 md:mt-0 md:pl-8")}>
      <p className="label text-ink/60">
        {isHome ? "Domicile" : "Extérieur"} · Entraîneur · {teamName}
      </p>
      <h4 className={cn("display mt-2 text-5xl md:text-6xl", coach.name ? "text-ink" : "text-ink/40")}>
        {coach.name ?? (finished ? "Nom non conservé" : "Non renseigné")}
      </h4>

      <div className="mt-5 grid grid-cols-[auto_1fr] border-y border-ink">
        <div className="border-r border-ink py-3 pr-5">
          <span className="label block text-ink/60">Schéma</span>
          <span className="display text-4xl tabular text-accent-text">{formation?.formation ?? "—"}</span>
          {formation && (
            <span className="mt-0.5 block text-[11px] text-ink/60">
              {formation.uses} des {formation.sample} derniers matchs
            </span>
          )}
        </div>
        <div className="py-3 pl-5">
          <span className="label block text-ink/60">Style de jeu</span>
          <span className="mt-1 block text-sm font-bold uppercase leading-snug">
            {style?.label ?? "Pas encore assez de matchs"}
          </span>
        </div>
      </div>

      {style && (
        <dl className="mt-3">
          {style.figures.map((f) => (
            <div key={f.label} className="flex items-baseline justify-between gap-4 border-b border-ink/20 py-2">
              <dt className="text-xs text-ink/70">{f.label}</dt>
              <dd className="text-right">
                <span className="display text-2xl tabular text-ink">{f.value}</span>
                {f.rank && <span className="ml-2 text-[11px] text-ink/60">{f.rank}</span>}
              </dd>
            </div>
          ))}
        </dl>
      )}
    </article>
  );
}
