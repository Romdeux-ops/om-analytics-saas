"use client";

import { useCallback, useEffect, useState } from "react";
import type { SimEvent, SimulatedMatch } from "@/src/lib/simulation";
import { allowsCelebration, celebrationOf, goalToCelebrate, overturnOf } from "@/src/lib/simulation/celebration";
import type { Playback } from "@/src/lib/simulation/usePlayback";
import { GOAL_MS, REFUSED_MS } from "./GoalCelebration";

/** But bientôt annulé : la lecture repart dès que le nom est posé, pour atteindre la décision de la VAR. */
const BEFORE_VAR_MS = 700;

interface Current {
  goal: SimEvent;
  /** Lecture continue pendant laquelle le but a été vu : un saut dans le temps referme le tifo. */
  run: Playback["run"];
  closed: boolean;
  refusalShown: boolean;
}

/**
 * Déclenche le tifo quand la lecture atteint un but de l'OM, et retient l'horloge du match pendant qu'il est levé :
 * rien n'est joué derrière, et la barre de probabilité bascule une fois l'écran dégagé.
 */
export function useGoalCelebration(match: SimulatedMatch, playback: Playback, recentEvent: SimEvent | undefined) {
  const { clock: t, speed, run, hold, release } = playback;
  const [current, setCurrent] = useState<Current | null>(null);

  const goal = goalToCelebrate(match, recentEvent, { t, speed, playedFrom: run.from });
  if (goal && (current?.goal !== goal || current.run !== run)) {
    setCurrent({ goal, run, closed: false, refusalShown: false });
  } else if (current && !current.closed && (current.run !== run || !allowsCelebration(speed))) {
    setCurrent({ ...current, closed: true });
  }

  const shown = current && !current.closed ? current.goal : null;
  const celebration = shown ? celebrationOf(match, shown, t) : null;
  const refused = celebration?.refused ?? false;
  if (current && refused && !current.refusalShown) setCurrent({ ...current, refusalShown: true });

  useEffect(() => {
    if (!shown) return;
    hold(refused ? REFUSED_MS : overturnOf(match, shown) ? BEFORE_VAR_MS : GOAL_MS);
    return release;
  }, [match, shown, refused, hold, release]);

  const close = useCallback(() => setCurrent((c) => c && { ...c, closed: true }), []);

  return {
    celebration,
    close,
    /** Cet événement a eu son tifo : le bandeau du tableau d'affichage ferait doublon. */
    covers: (event: SimEvent) =>
      current?.run === run && (event === current.goal || (current.refusalShown && event.varTargetId === current.goal.id)),
  };
}
