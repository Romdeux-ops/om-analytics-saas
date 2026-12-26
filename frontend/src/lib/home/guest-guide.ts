/**
 * Ce que la Une propose à un visiteur : les actions possibles sur les prochains matchs, et une phrase sur le modèle.
 * Code pur : les lectures sont dans `GuestGuide.tsx`.
 */
import type { MatchView } from "@om/db";
import type { ModelParams } from "@om/match-model";
import { resolveTeamName } from "@/src/lib/data/lineup";
import { hasKickedOff } from "@/src/lib/predictions/window";
import { isOmTeam } from "@/src/lib/ui/teams";

export type GuideMatch = Pick<
  MatchView,
  "id" | "competition" | "home_team_name" | "away_team_name" | "date" | "postponed"
>;

export interface GuideAction {
  id: "predict" | "simulate";
  label: string;
  note: string;
  href: string;
}

/** Tiret insécable : « Brest–OM » passe à la ligne d'un bloc. */
export const POSTER_DASH = "\u2060–\u2060";

/** « Brest–OM » : des noms de ville plutôt que des sigles, pour qui découvre le site. */
function posterOf(match: GuideMatch): string {
  return [match.home_team_name, match.away_team_name]
    .map((name) => (isOmTeam(name) ? "OM" : resolveTeamName(name)))
    .join(POSTER_DASH);
}

/** Ni commencé, ni reporté : un report garde son ancienne date, et la nouvelle n'est pas connue. */
const isAhead = (match: GuideMatch, now: number) => !match.postponed && !hasKickedOff(match, now);

/**
 * @param toPredict match proposé par la page des pronos (`getNextMatchToPredict`), toutes compétitions.
 * @param simulable matchs ouverts au simulateur (`getUpcomingMatches`), dans l'ordre du calendrier : ni Coupe, ni report.
 *
 * Les deux listes peuvent dater de quelques secondes : un match commencé ou reporté entre-temps est écarté ici.
 */
export function guideActions(
  toPredict: GuideMatch | null,
  simulable: readonly GuideMatch[],
  now = Date.now(),
): GuideAction[] {
  const actions: GuideAction[] = [];
  const predicted = toPredict && isAhead(toPredict, now) ? toPredict : null;
  if (predicted) {
    actions.push({
      id: "predict",
      label: `Pronostique ${posterOf(predicted)}`,
      note: "Avec un compte gratuit",
      href: "/pronostics",
    });
  }

  // Même règle que la page du match : seul le premier match simulable non commencé est ouvert.
  const simulated = simulable.find((match) => isAhead(match, now));
  if (simulated) {
    actions.push({
      id: "simulate",
      // Avant un match de Coupe, le simulateur porte sur le match suivant : il faut alors le nommer.
      label: simulated.id === predicted?.id ? "Simule le match" : `Simule ${posterOf(simulated)}`,
      note:
        simulated.competition === "ligue1"
          ? "Minute par minute, sans compte"
          : "Minute par minute, sans compte ni probabilités",
      href: `/simulation/${simulated.id}?tab=simulation`,
    });
  }
  return actions;
}

/** « 2324 » → « 2023-24 ». */
const seasonLabel = (code: string) => `20${code.slice(0, 2)}-${code.slice(2)}`;

/** Le nombre de matchs vient du backtest livré avec les paramètres ; sans backtest, aucun chiffre. */
export function modelSentence(backtest: Pick<NonNullable<ModelParams["backtest"]>, "matches" | "testSeasons"> | null): string {
  const seasons = backtest?.testSeasons ?? [];
  const tested =
    backtest && seasons.length > 0
      ? ` testé sur ${backtest.matches.toLocaleString("fr-FR")} matchs de Ligue\u00a01 (${[...new Set([seasons[0], seasons[seasons.length - 1]])].map(seasonLabel).join(" à ")})`
      : "";
  return `Les probabilités viennent d'un modèle statistique${tested}. Il ne couvre que la Ligue\u00a01 et ne tient compte ni des absents, ni des compositions.`;
}
