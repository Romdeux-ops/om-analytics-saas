/** « La course à l'Europe » : projection des 3 premiers de Ligue 1, recalculée quand le classement change. */
import { createHash } from "node:crypto";
import { appendSeasonProjection, getSeasonProjections, seasonCode, type Db, type SeasonProjectionEntry, type SnapshotStanding } from "@om/db";
import { learnPaceError, projectTopPlaces } from "@om/match-model/fit";
import { loadHistory } from "@om/match-model/history";
import { ligue1Zone } from "./football-data";
import { currentCodeCommit } from "./simulation-model";

/** Pas de projection avant : c'est le plus tôt où elle a été évaluée (`docs/course-europe-resultats.md`, partie 5). */
export const MIN_PLAYED = 3;
/** Erreur de simulation d'environ 0,1 point : l'entier affiché ne bouge pas au hasard des tirages. */
export const DRAWS = 200_000;

/** Projection tirée du classement officiel, retraits de points compris. Null tant qu'un club a trop peu joué. */
export function buildSeasonProjection(standings: readonly SnapshotStanding[], seasonYear: number, codeCommit = currentCodeCommit()): SeasonProjectionEntry | null {
  if (standings.length === 0 || standings.some((row) => row.played < MIN_PLAYED)) return null;
  const season = seasonCode(seasonYear);
  const clubs = standings
    .map((row) => {
      const earned = 3 * row.won + row.drawn;
      return {
        club: row.clubName,
        rank: row.rank,
        points: row.points,
        ...(earned === row.points ? {} : { earned }),
        played: row.played,
        goalDifference: row.goalsFor - row.goalsAgainst,
      };
    })
    .sort((a, b) => a.rank - b.rank);
  const places = clubs.filter((_, i) => ligue1Zone(i + 1, clubs.length) === "champions-league").length;
  return {
    season,
    matchday: Math.max(...clubs.map((c) => c.played)),
    matchesPlayed: clubs.reduce((sum, c) => sum + c.played, 0) / 2,
    standingsHash: createHash("sha256").update(JSON.stringify({ places, clubs })).digest("hex"),
    codeCommit,
    places,
    probabilities: projectTopPlaces({ clubs, places, paceError: learnPaceError(loadHistory(), season), draws: DRAWS }),
  };
}

/** Publie la projection si le classement a changé depuis la dernière. Renvoie true s'il a écrit. */
export async function publishSeasonProjection(db: Db | null, standings: readonly SnapshotStanding[], seasonYear: number): Promise<boolean> {
  const entry = buildSeasonProjection(standings, seasonYear);
  if (!entry) {
    console.log(`ℹ course à l'Europe : pas de projection avant ${MIN_PLAYED} matchs joués par chaque club`);
    return false;
  }
  const latest = db ? (await getSeasonProjections(db, entry.season)).latest : null;
  if (latest?.standingsHash === entry.standingsHash) {
    console.log(`✓ course à l'Europe : à jour (J${entry.matchday}, ${entry.matchesPlayed} matchs)`);
    return false;
  }
  if (db) await appendSeasonProjection(db, entry);
  console.log(`✓ course à l'Europe : OM dans les ${entry.places} premiers à ${(100 * (entry.probabilities.Marseille ?? 0)).toFixed(1)} % (J${entry.matchday}, ${entry.matchesPlayed} matchs)`);
  return db !== null;
}
