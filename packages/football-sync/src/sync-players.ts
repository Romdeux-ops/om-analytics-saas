import { clubs, eq, players, type Db } from "@om/db";
import type { RosterPlayer } from "./espn-roster";
import { normalize } from "./text";

const OM_CLUB_NAME = "Olympique de Marseille";
/** En dessous, l'effectif renvoyé est jugé incomplet et on ne touche à rien. */
const MIN_MATCHED_PLAYERS = 15;

type Named = { name: string };

const tokensOf = (name: string) => normalize(name).split(" ").filter(Boolean);

/** « Emerson » et « Emerson Palmieri », « Antoine Valero » et « Antoine Dominique Henri Valero ». */
function nameContains(a: string, b: string): boolean {
  const [short, long] = [tokensOf(a), tokensOf(b)].sort((x, y) => x.length - y.length);
  return short.length > 0 && short.every((token) => long.includes(token));
}

/**
 * Associe chaque joueur en base à sa fiche ESPN : nom identique d'abord, puis nom inclus dans l'autre.
 * Une correspondance ambiguë est ignorée : mieux vaut une stat en retard que celle d'un autre joueur.
 */
export function matchRoster<T extends Named>(squad: readonly T[], roster: readonly RosterPlayer[]): Map<T, RosterPlayer> {
  const matched = new Map<T, RosterPlayer>();
  const pair = (same: (a: string, b: string) => boolean) => {
    const used = new Set(matched.values());
    const freeSquad = squad.filter((p) => !matched.has(p));
    const freeRoster = roster.filter((r) => !used.has(r));
    for (const player of freeSquad) {
      const candidates = freeRoster.filter((r) => same(player.name, r.displayName));
      if (candidates.length !== 1) continue;
      const rivals = freeSquad.filter((p) => same(p.name, candidates[0].displayName));
      if (rivals.length === 1) matched.set(player, candidates[0]);
    }
  };
  pair((a, b) => normalize(a) === normalize(b));
  pair(nameContains);
  return matched;
}

/**
 * Ce que l'association n'a pas couvert : joueurs ESPN ayant joué mais absents de la base,
 * et joueurs en base introuvables chez ESPN.
 */
export function rosterGaps<T extends Named>(
  squad: readonly T[],
  roster: readonly RosterPlayer[],
  matched: ReadonlyMap<T, RosterPlayer>,
): { missing: RosterPlayer[]; unmatched: T[] } {
  const known = new Set(matched.values());
  return {
    missing: roster.filter((r) => r.appearances > 0 && !known.has(r)),
    unmatched: squad.filter((p) => !matched.has(p)),
  };
}

/**
 * Met à jour âge, matchs joués, buts et passes décisives de l'OM en Ligue 1.
 * `omPlayed` : matchs de Ligue 1 déjà joués par l'OM, pour refuser un effectif renvoyé sans statistiques.
 */
export async function syncSquadStats(db: Db, roster: readonly RosterPlayer[], omPlayed: number): Promise<number> {
  if (omPlayed > 0 && roster.every((r) => r.appearances === 0)) {
    throw new Error("effectif renvoyé sans statistiques, données conservées");
  }

  const squad = await db
    .select({
      id: players.id,
      name: players.name,
      age: players.age,
      matchesPlayed: players.matchesPlayed,
      goals: players.goals,
      assists: players.assists,
    })
    .from(players)
    .innerJoin(clubs, eq(players.clubId, clubs.id))
    .where(eq(clubs.name, OM_CLUB_NAME));

  const matched = matchRoster(squad, roster);
  if (matched.size < MIN_MATCHED_PLAYERS) {
    throw new Error(`seulement ${matched.size} joueurs reconnus, données conservées`);
  }

  let updated = 0;
  for (const [player, source] of matched) {
    const next = {
      age: source.age || player.age,
      matchesPlayed: source.appearances,
      goals: source.goals,
      assists: source.assists,
    };
    const changed = (Object.keys(next) as (keyof typeof next)[]).some((key) => next[key] !== player[key]);
    if (!changed) continue;
    await db.update(players).set({ ...next, updatedAt: new Date() }).where(eq(players.id, player.id));
    updated++;
  }
  console.log(`✓ effectif OM : ${matched.size} joueurs reconnus, ${updated} mis à jour`);

  const { missing, unmatched } = rosterGaps(squad, roster, matched);
  if (missing.length > 0) {
    console.warn(`⚠ ont joué mais absents de la page Effectif : ${missing.map((r) => r.displayName).join(", ")}`);
  }
  if (unmatched.length > 0) {
    console.warn(`⚠ introuvables dans l'effectif ESPN, stats inchangées : ${unmatched.map((p) => p.name).join(", ")}`);
  }

  return updated;
}
