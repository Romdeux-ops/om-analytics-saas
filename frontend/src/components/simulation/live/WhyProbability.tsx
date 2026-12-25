import type { PredictionExplanation } from "@om/match-model";
import { explainWin, explanationSentence, factorLabels, formatPoints } from "@/src/lib/simulation/explanation";
import { cn } from "@/src/lib/ui/cn";
import { isOmTeam } from "@/src/lib/ui/teams";
import type { MinuteFrame } from "@/src/lib/simulation";
import type { SideTones } from "./shared";

/** Échelle minimale des barres, en points : un petit écart doit rester une petite barre. */
const MIN_SCALE = 10;

interface WhyProbabilityProps {
  explanation: PredictionExplanation;
  /** Probabilités d'avant-match affichées au-dessus : l'explication s'additionne jusqu'à elles. */
  probability: MinuteFrame["winProbability"];
  homeName: string;
  awayName: string;
  tones: SideTones;
}

/** « Pourquoi 45 % ? » : une phrase et quatre barres, de part et d'autre d'un axe zéro. */
export function WhyProbability({ explanation, probability, homeName, awayName, tones }: WhyProbabilityProps) {
  const side = tones.accentSide;
  const clubName = side === "home" ? homeName : awayName;
  const teamName = isOmTeam(clubName) ? "l'OM" : clubName;
  const win = explainWin(explanation, side, probability[side]);
  const labels = factorLabels(side);
  const scale = Math.max(MIN_SCALE, ...win.parts.map((p) => Math.abs(p.points)));
  const sum = win.parts.map(({ points }) => `${points < 0 ? "−" : "+"} ${Math.abs(points)}`).join(" ");

  return (
    <section className="border-t border-ink pt-3" aria-label={`Pourquoi ${win.total} % pour ${teamName}, selon le modèle`}>
      <h3 className="display text-3xl">Pourquoi {win.total} % ?</h3>
      <p className="editorial mt-2 text-lg leading-snug text-ink/75">{explanationSentence(win, teamName)}</p>
      <dl className="mt-4 space-y-3">
        {win.parts.map(({ factor, points }) => (
          <div key={factor} className="grid grid-cols-[1fr_auto] items-baseline gap-x-3">
            <dt className="text-[12px] leading-snug text-ink/60">
              <span className="label mr-2 text-ink">{labels[factor].label}</span>
              {labels[factor].detail}
            </dt>
            <dd className="display text-2xl leading-none tabular">{formatPoints(points)}</dd>
            <dd className="relative col-span-2 mt-1.5 h-2.5 bg-ink/10" aria-hidden="true">
              <span
                className={cn("absolute inset-y-0", points < 0 ? "right-1/2 bg-ink" : "left-1/2 bg-accent")}
                style={{ width: `${(Math.abs(points) / scale) * 50}%` }}
              />
              <span className="absolute -inset-y-0.5 left-1/2 w-px bg-ink" />
            </dd>
          </div>
        ))}
      </dl>
      <p className="mt-3 text-[12px] leading-relaxed text-ink/60">
        <span className="tabular">
          {win.start} {sum} = {win.total} %.
        </span>{" "}
        Chaque part est une moyenne sur tous les ordres de calcul possibles. Elle décrit le calcul du modèle, pas la cause d&apos;un
        résultat.
      </p>
    </section>
  );
}
