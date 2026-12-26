"use client";

import { memo } from "react";
import { SectionHeading } from "@/src/components/ui/SectionHeading";
import { shortTeamName } from "@/src/lib/ui/teams";
import { cn } from "@/src/lib/ui/cn";

interface CoachesFaceOffSectionProps {
  homeCoach: string | null;
  awayCoach: string | null;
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
        subtitle="Les entraîneurs des deux équipes"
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
  coach: string | null;
  teamName: string;
  isHome: boolean;
  finished: boolean;
}) {
  return (
    <article className={cn("flex flex-col", isHome ? "md:border-r md:border-ink md:pr-8" : "mt-10 md:mt-0 md:pl-8")}>
      <p className="label text-ink/60">
        {isHome ? "Domicile" : "Extérieur"} · Entraîneur · {teamName}
      </p>
      <h4 className={cn("display mt-2 text-5xl md:text-6xl", coach ? "text-ink" : "text-ink/40")}>
        {coach ?? (finished ? "Nom non conservé" : "Non renseigné")}
      </h4>
    </article>
  );
}
