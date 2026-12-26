/** Match d'exemple pour l'aperçu en développement : le vrai moteur, sans base de données ni effectif réel. */
import type { ComponentProps } from "react";
import { REFERENCE_PARAMS } from "@om/match-model/reference-params";
import type { LiveSimulationView } from "@/src/components/simulation/live/LiveSimulationView";
import { buildSimulationModelData } from "@/src/lib/simulation/model-input";
import type { MatchLineups, PlayerPosition, ProbableLineup, RosterPlayer } from "@/src/lib/types/lineup";
import type { StandingRow } from "@/src/lib/types/standing";

type SimulationData = ComponentProps<typeof LiveSimulationView>["data"];

const HOME = "Marseille";
const AWAY = "Toulouse";

/** Classement vierge : l'aperçu n'affiche aucun résultat, vrai ou faux. */
const STANDINGS: StandingRow[] = Object.keys(REFERENCE_PARAMS.teams).map((clubName, i) => ({
  rank: i + 1, clubName, played: 0, won: 0, drawn: 0, lost: 0, goalsFor: 0, goalsAgainst: 0, points: 0, isOm: clubName === HOME,
}));

const POSITIONS: PlayerPosition[] = ["GK", "DEF", "DEF", "DEF", "DEF", "MID", "MID", "MID", "FWD", "FWD", "FWD", "GK", "DEF", "MID", "FWD", "FWD"];

function squad(prefix: string, names: Record<number, string> = {}): ProbableLineup {
  const players = POSITIONS.map((position, i): RosterPlayer => ({
    id: `${prefix}-${i}`,
    displayName: names[i] ? `A. ${names[i]}` : `Joueur ${prefix} ${i + 1}`,
    shortName: names[i] ? `A. ${names[i]}` : `${prefix} ${i + 1}`,
    jersey: i + 1, position, positionLabel: position, age: 0, nationality: "", headshotUrl: null,
    appearances: 0, subIns: 0, starts: 0, goals: 0, assists: 0, saves: 0, isInjured: false,
  }));
  return {
    formation: "4-3-3",
    starters: players.slice(0, 11).map((player, i) => ({ player, role: player.position, x: 10 + ((i * 23) % 80), y: 10 + i * 8 })),
    substitutes: players.slice(11),
  };
}

export const LINEUPS: MatchLineups = {
  homeTeam: HOME,
  awayTeam: AWAY,
  home: squad("OM", { 3: "Egan-Riley", 6: "Højbjerg", 8: "Gouiri" }),
  away: squad("TFC"),
};

/** `matchId` fixe la graine de départ : le même numéro rejoue le même match. */
export function exampleData(matchId: number): SimulationData {
  return {
    match: {
      id: matchId, competition: "ligue1", external_id: null, home_team_name: HOME, away_team_name: AWAY, date: new Date(0),
      time_tbd: false, postponed: false, match_log: [], played: false, home_score: 0, away_score: 0,
    },
    homeStanding: STANDINGS.find((r) => r.clubName === HOME),
    awayStanding: STANDINGS.find((r) => r.clubName === AWAY),
    standings: STANDINGS,
    simulation: buildSimulationModelData(REFERENCE_PARAMS, HOME, AWAY),
    competitionLabel: "Exemple",
    stage: "Exemple",
  };
}
