import { and, asc, desc, eq, gte, inArray, lt, ne, or } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { createDb } from "../client";
import { clubs, matches, matchCustomizations, players, type FootballCompetitionId, type MatchEvent } from "../schema";
import {
  calculateTeamStrength,
  MatchSimulator,
} from "../simulator";

const homeTeam = alias(clubs, "home_team");
const awayTeam = alias(clubs, "away_team");

export interface MatchView {
  id: number;
  competition: FootballCompetitionId;
  external_id: string | null;
  home_team_name: string;
  away_team_name: string;
  date: Date;
  time_tbd: boolean;
  postponed: boolean;
  match_log: MatchEvent[];
  played: boolean;
  home_score: number;
  away_score: number;
  /** Entraîneurs de ce match, figés au coup d'envoi. */
  home_coach?: string | null;
  away_coach?: string | null;
}

const OM_CLUB_NAME = "Olympique de Marseille";

/** Au-delà du coup d'envoi, un match sans résultat automatique n'est plus « le prochain ». */
const UNTRACKED_GRACE_MS = 3 * 3_600_000;

/**
 * Matchs ouverts à la simulation, dans l'ordre du calendrier. La Coupe en est exclue : l'adversaire peut
 * être un club amateur sur lequel aucune source ne donne de force ni d'effectif.
 * Seule la Ligue 1 reçoit ses résultats automatiquement : ailleurs, un match commencé resterait « à jouer » pour toujours.
 */
const simulable = () =>
  and(eq(matches.played, false), eq(matches.postponed, false), ne(matches.competition, "coupe"),
    or(eq(matches.competition, "ligue1"), gte(matches.date, new Date(Date.now() - UNTRACKED_GRACE_MS))));

function matchSelectFields() {
  return {
    id: matches.id,
    competition: matches.competition,
    external_id: matches.externalId,
    home_team_name: homeTeam.name,
    away_team_name: awayTeam.name,
    date: matches.date,
    time_tbd: matches.timeTbd,
    postponed: matches.postponed,
    match_log: matches.matchLog,
    played: matches.played,
    home_score: matches.homeScore,
    away_score: matches.awayScore,
    home_coach: matches.homeCoach,
    away_coach: matches.awayCoach,
  };
}

function matchBaseQuery(db: ReturnType<typeof createDb>) {
  return db
    .select(matchSelectFields())
    .from(matches)
    .innerJoin(homeTeam, eq(matches.homeTeamId, homeTeam.id))
    .innerJoin(awayTeam, eq(matches.awayTeamId, awayTeam.id));
}

export async function getMatchById(
  db: ReturnType<typeof createDb>,
  id: number,
): Promise<MatchView | null> {
  const [row] = await matchBaseQuery(db)
    .where(eq(matches.id, id))
    .limit(1);

  return row ?? null;
}

export async function getMatchesByIds(
  db: ReturnType<typeof createDb>,
  ids: number[],
): Promise<MatchView[]> {
  if (ids.length === 0) return [];
  return matchBaseQuery(db)
    .where(inArray(matches.id, ids))
    .orderBy(desc(matches.date));
}

/** Matchs connus sous ces identifiants chez la source (`football-data:…`, `espn:…`), dans l'ordre du calendrier. */
export async function getMatchesByExternalIds(
  db: ReturnType<typeof createDb>,
  externalIds: readonly string[],
): Promise<MatchView[]> {
  if (externalIds.length === 0) return [];
  return matchBaseQuery(db)
    .where(inArray(matches.externalId, [...externalIds]))
    .orderBy(asc(matches.date));
}

/** Matchs, hors reports, dont le coup d'envoi tombe dans [from, to[, du plus récent au plus ancien. */
export async function getMatchesKickingOffBetween(
  db: ReturnType<typeof createDb>,
  from: Date,
  to: Date,
): Promise<MatchView[]> {
  return matchBaseQuery(db)
    .where(and(eq(matches.postponed, false), gte(matches.date, from), lt(matches.date, to)))
    .orderBy(desc(matches.date));
}

export async function getFirstUnplayedMatch(
  db: ReturnType<typeof createDb>,
): Promise<MatchView | null> {
  const [row] = await matchBaseQuery(db)
    .where(simulable())
    .orderBy(asc(matches.date))
    .limit(1);

  return row ?? null;
}

export async function getUpcomingMatches(
  db: ReturnType<typeof createDb>,
  limit = 10,
): Promise<MatchView[]> {
  return matchBaseQuery(db)
    .where(simulable())
    .orderBy(asc(matches.date))
    .limit(limit);
}

export async function getNextOmMatch(
  db: ReturnType<typeof createDb>,
): Promise<MatchView | null> {
  // Filtrage poussé dans SQL : Postgres trie par date et s'arrête au 1er
  // match OM non joué (LIMIT 1), quel que soit son rang dans le calendrier.
  const [row] = await matchBaseQuery(db)
    .where(
      and(
        simulable(),
        or(eq(homeTeam.name, OM_CLUB_NAME), eq(awayTeam.name, OM_CLUB_NAME)),
      ),
    )
    .orderBy(asc(matches.date))
    .limit(1);

  return row ?? null;
}

export async function simulateMatch(
  db: ReturnType<typeof createDb>,
  matchId: number,
): Promise<{ details: MatchView } | { error: string }> {
  const match = await getMatchById(db, matchId);

  if (!match) {
    return { error: "Match introuvable" };
  }

  if (match.played) {
    return { error: "Match déjà joué !" };
  }

  // L'utilisateur ne peut simuler que le prochain match
  const nextOmMatch = await getNextOmMatch(db);
  const firstUnplayed = await getFirstUnplayedMatch(db);
  const expectedNext = nextOmMatch ?? firstUnplayed;
  if (expectedNext && expectedNext.id !== matchId) {
    return {
      error: `Vous ne pouvez simuler que le prochain match (${expectedNext.home_team_name} vs ${expectedNext.away_team_name}).`,
    };
  }

  const [matchRow] = await db
    .select({
      homeTeamId: matches.homeTeamId,
      awayTeamId: matches.awayTeamId,
    })
    .from(matches)
    .where(eq(matches.id, matchId))
    .limit(1);

  if (!matchRow) {
    return { error: "Match introuvable" };
  }

  const squad = await db
    .select({
      clubId: players.clubId,
      overallRating: players.overallRating,
      formFactor: players.formFactor,
    })
    .from(players)
    .where(
      inArray(players.clubId, [matchRow.homeTeamId, matchRow.awayTeamId]),
    );

  const homePlayers = squad.filter((p) => p.clubId === matchRow.homeTeamId);
  const awayPlayers = squad.filter((p) => p.clubId === matchRow.awayTeamId);

  const [homeClub] = await db
    .select({ reputation: clubs.reputation })
    .from(clubs)
    .where(eq(clubs.id, matchRow.homeTeamId))
    .limit(1);

  const [awayClub] = await db
    .select({ reputation: clubs.reputation })
    .from(clubs)
    .where(eq(clubs.id, matchRow.awayTeamId))
    .limit(1);

  const homeStrength =
    homePlayers.length > 0
      ? calculateTeamStrength(homePlayers)
      : (homeClub?.reputation ?? 72);

  const awayStrength =
    awayPlayers.length > 0
      ? calculateTeamStrength(awayPlayers)
      : (awayClub?.reputation ?? 72);

  const simulator = new MatchSimulator(
    {
      name: match.home_team_name,
      strength: homeStrength,
    },
    {
      name: match.away_team_name,
      strength: awayStrength,
    },
  );

  const result = simulator.simulateMatch();

  await db
    .update(matches)
    .set({
      homeScore: result.final_score.home,
      awayScore: result.final_score.away,
      matchLog: result.timeline,
      played: true,
      updatedAt: new Date(),
    })
    .where(eq(matches.id, matchId));

  const updated = await getMatchById(db, matchId);
  if (!updated) {
    return { error: "Erreur lors de la mise à jour du match" };
  }

  return { details: updated };
}

export interface MatchCustomizationData {
  id: number;
  matchId: number;
  customLineup: Record<string, unknown> | null;
  customEditorial: Record<string, unknown> | null;
  updatedAt: Date;
}

export async function getMatchCustomization(
  db: ReturnType<typeof createDb>,
  matchId: number,
): Promise<MatchCustomizationData | null> {
  const [row] = await db
    .select({
      id: matchCustomizations.id,
      matchId: matchCustomizations.matchId,
      customLineup: matchCustomizations.customLineup,
      customEditorial: matchCustomizations.customEditorial,
      updatedAt: matchCustomizations.updatedAt,
    })
    .from(matchCustomizations)
    .where(eq(matchCustomizations.matchId, matchId))
    .limit(1);

  return (row as MatchCustomizationData | undefined) ?? null;
}

export async function upsertMatchCustomization(
  db: ReturnType<typeof createDb>,
  matchId: number,
  data: {
    customLineup?: Record<string, unknown> | null;
    customEditorial?: Record<string, unknown> | null;
  },
): Promise<MatchCustomizationData> {
  const existing = await getMatchCustomization(db, matchId);

  if (existing) {
    const updatePayload: {
      updatedAt: Date;
      customLineup?: Record<string, unknown> | null;
      customEditorial?: Record<string, unknown> | null;
    } = { updatedAt: new Date() };

    if (data.customLineup !== undefined) {
      updatePayload.customLineup = data.customLineup;
    }
    if (data.customEditorial !== undefined) {
      updatePayload.customEditorial = data.customEditorial;
    }

    const [updated] = await db
      .update(matchCustomizations)
      .set(updatePayload)
      .where(eq(matchCustomizations.matchId, matchId))
      .returning();

    return updated as MatchCustomizationData;
  }

  const [inserted] = await db
    .insert(matchCustomizations)
    .values({
      matchId,
      customLineup: data.customLineup ?? null,
      customEditorial: data.customEditorial ?? null,
    })
    .returning();

  return inserted as MatchCustomizationData;
}
