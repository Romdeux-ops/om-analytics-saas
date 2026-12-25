import type { MatchPresentationData } from "@/src/lib/data/match-presentation";

interface SimulationLock {
  title: string;
  short: string;
  headline: string;
  detail: string;
}

/** Pourquoi le simulateur est fermé pour ce match à venir, dans les mots du programme. */
export function simulationLock({ match, competition }: Pick<MatchPresentationData, "match" | "competition">): SimulationLock {
  if (competition === "coupe") {
    return {
      title: "Pas de simulation en Coupe",
      short: "Pas de simulation en Coupe de France",
      headline: "Place au jeu.",
      detail: "En Coupe de France, l'adversaire peut venir d'une division que le modèle ne connaît pas. Ton prono, lui, compte.",
    };
  }
  if (match.postponed) {
    return {
      title: "Match reporté",
      short: "Match reporté — nouvelle date à venir",
      headline: "Reporté.",
      detail: "La nouvelle date n'est pas connue. Les pronos déjà posés sont conservés.",
    };
  }
  return {
    title: "Match futur verrouillé",
    short: "Simulation verrouillée — seul le prochain match peut être simulé",
    headline: "Pas encore.",
    detail: "Seul le prochain match du calendrier peut être simulé.",
  };
}
