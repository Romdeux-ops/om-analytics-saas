"use client";

import { useCallback, useMemo, useState } from "react";
import { GoalCelebration } from "@/src/components/simulation/live/GoalCelebration";
import { LiveSimulationView } from "@/src/components/simulation/live/LiveSimulationView";
import { ThemeToggle } from "@/src/components/ui/ThemeToggle";
import type { Celebration } from "@/src/lib/simulation/celebration";
import { exampleData, LINEUPS } from "./example-match";

const goal = (label: string, extra: Partial<Celebration> = {}) => ({
  label,
  celebration: {
    goalId: label,
    kicker: "But !",
    headline: "Gouiri",
    jersey: 9,
    detail: "67e · OM 2–1",
    refused: false,
    announcement: `Aperçu : ${label}.`,
    ...extra,
  } satisfies Celebration,
});

const SCENARIOS = [
  goal("But"),
  goal("Doublé", { kicker: "Doublé" }),
  goal("Triplé après la 90e", { kicker: "Triplé · temps additionnel", detail: "90e+4 · OM 3–2" }),
  goal("Nom long", { headline: "Egan-Riley", jersey: 4 }),
  goal("Lettre Ø", { headline: "Højbjerg", jersey: 23 }),
  goal("Nom très long", { headline: "Papastathopoulos", jersey: 25 }),
  goal("Sans numéro", { jersey: null }),
  goal("Buteur inconnu", { headline: "OM", jersey: null }),
];

/** Délai avant la décision de la VAR, proche de celui du simulateur à ×1. */
const VAR_DELAY_MS = 1100;

export function GoalPreview({ matchId }: { matchId: number }) {
  const [celebration, setCelebration] = useState<Celebration | null>(null);
  const close = useCallback(() => setCelebration(null), []);
  const data = useMemo(() => exampleData(matchId), [matchId]);

  function playRefused() {
    const { celebration: first } = goal("But refusé");
    setCelebration(first);
    window.setTimeout(
      () => setCelebration((c) => c && { ...c, kicker: "VAR", detail: "67e · OM 1–1", refused: true }),
      VAR_DELAY_MS,
    );
  }

  return (
    <div className="page-shell mx-auto max-w-[1400px] space-y-8 px-4 py-6 md:px-8">
      <header className="space-y-4">
        <div className="flex items-start justify-between gap-4">
          <h1 className="display text-5xl">Aperçu : but de l&apos;OM</h1>
          <ThemeToggle />
        </div>
        <p className="editorial text-xl text-ink/70">
          Page de développement, absente du site en ligne. Noms, numéros, minutes et scores sont des exemples.
        </p>
        <div className="flex flex-wrap gap-2">
          {SCENARIOS.map((s) => (
            <button key={s.label} type="button" className="label border border-ink px-3 py-2" onClick={() => setCelebration(s.celebration)}>
              {s.label}
            </button>
          ))}
          <button type="button" className="label border border-ink px-3 py-2" onClick={playRefused}>
            But refusé
          </button>
        </div>
      </header>
      <GoalCelebration celebration={celebration} onClose={close} />
      <LiveSimulationView key={matchId} data={data} lineups={LINEUPS} />
    </div>
  );
}
