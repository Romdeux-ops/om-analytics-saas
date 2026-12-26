import Link from "next/link";
import { getUpcomingMatches } from "@/src/lib/data/matches";
import { getSimulationModelParams } from "@/src/lib/data/simulation-model";
import { guideActions, modelSentence, type GuideAction } from "@/src/lib/home/guest-guide";
import { getNextMatchToPredict } from "@/src/lib/predictions/queries.server";
import { cn } from "@/src/lib/ui/cn";

/** Base illisible : mieux vaut une Une sans boutons qu'une Une en erreur. */
async function loadActions(): Promise<GuideAction[]> {
  try {
    const [toPredict, simulable] = await Promise.all([getNextMatchToPredict(), getUpcomingMatches(6)]);
    return guideActions(toPredict, simulable);
  } catch (error) {
    console.warn("[une] Actions du prochain match indisponibles :", error);
    return [];
  }
}

/**
 * Sous l'affiche : quoi faire ici, et d'où viennent les probabilités. Réservé aux visiteurs non connectés.
 * La Une est la même page pour tous : le bloc est masqué en CSS, avant le premier affichage (`session-hint.ts`).
 */
export async function GuestGuide() {
  const [actions, params] = await Promise.all([loadActions(), getSimulationModelParams()]);

  return (
    <section className="mt-8 border border-ink in-data-signed-in:hidden" aria-labelledby="guest-guide-title">
      <h2 id="guest-guide-title" className="display px-4 pb-3 pt-4 text-4xl text-ink">
        {actions.length > 0 ? "À toi de jouer" : "Comment ça marche"}
      </h2>

      {actions.length > 0 && (
        <ul className={cn("grid border-t border-ink", actions.length > 1 && "sm:grid-cols-2")} role="list">
          {actions.map((action, i) => (
            <li key={action.id} className={cn(i > 0 && "border-t border-ink sm:border-l sm:border-t-0")}>
              <Link
                href={action.href}
                className={cn(
                  "group flex h-full flex-col justify-between gap-3 px-4 py-4",
                  i === 0 ? "bg-accent text-on-accent" : "text-ink invert-hover",
                )}
              >
                <span className="display flex justify-between gap-3 text-[1.7rem] leading-none sm:text-3xl">
                  {action.label} <span className="arrow">→</span>
                </span>
                <span className="label">{action.note}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}

      <p className="editorial border-t border-ink px-4 py-3 text-base text-ink/70">{modelSentence(params.backtest)}</p>
    </section>
  );
}
