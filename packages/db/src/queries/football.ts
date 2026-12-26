import { and, asc, desc, eq, inArray, lt, sql } from "drizzle-orm";
import { createDb } from "../client";
import {
  footballSnapshots,
  matches,
  predictionLog,
  seasonProjections,
  simulationParams,
  type PredictionInterval,
  type FootballCompetitionId,
  type SnapshotFixture,
  type SnapshotStanding,
} from "../schema";

export interface FootballSnapshot {
  competition: FootballCompetitionId;
  fixtures: SnapshotFixture[];
  standings: SnapshotStanding[];
  source: string;
  syncedAt: string;
}

export async function getFootballSnapshots(
  db: ReturnType<typeof createDb>,
): Promise<FootballSnapshot[]> {
  const rows = await db.select().from(footballSnapshots);
  return rows.map((row) => ({ ...row, syncedAt: row.syncedAt.toISOString() }));
}

export async function upsertFootballSnapshot(
  db: ReturnType<typeof createDb>,
  snapshot: Omit<FootballSnapshot, "syncedAt">,
): Promise<void> {
  await db
    .insert(footballSnapshots)
    .values(snapshot)
    .onConflictDoUpdate({
      target: footballSnapshots.competition,
      set: {
        fixtures: snapshot.fixtures,
        standings: snapshot.standings,
        source: snapshot.source,
        syncedAt: sql`now()`,
      },
    });
}

export async function getSimulationParams(db: ReturnType<typeof createDb>, key: string): Promise<unknown | null> {
  const rows = await db.select().from(simulationParams).where(eq(simulationParams.key, key)).limit(1);
  return rows[0]?.params ?? null;
}

export async function upsertSimulationParams(db: ReturnType<typeof createDb>, key: string, params: unknown): Promise<void> {
  await db
    .insert(simulationParams)
    .values({ key, params })
    .onConflictDoUpdate({ target: simulationParams.key, set: { params, generatedAt: sql`now()` } });
}

/** Match de Ligue 1 de la saison, tous clubs confondus. */
export interface Ligue1SeasonMatch {
  /** Identifiant football-data.org, stable d'une synchro à l'autre. */
  id: number;
  matchday: number;
  /** Coup d'envoi, ISO UTC. */
  date: string;
  home: string;
  away: string;
  played: boolean;
  homeScore?: number;
  awayScore?: number;
}

/** Rangée à côté des paramètres du modèle, tirés des mêmes matchs. */
const LIGUE1_SEASON_KEY = "ligue1-season";

export async function getLigue1Season(db: ReturnType<typeof createDb>): Promise<Ligue1SeasonMatch[]> {
  return ((await getSimulationParams(db, LIGUE1_SEASON_KEY)) as Ligue1SeasonMatch[] | null) ?? [];
}

export async function upsertLigue1Season(db: ReturnType<typeof createDb>, season: readonly Ligue1SeasonMatch[]): Promise<void> {
  await upsertSimulationParams(db, LIGUE1_SEASON_KEY, season);
}

export interface PredictionLogEntry {
  matchId: string;
  season: string;
  matchday: number;
  homeTeam: string;
  awayTeam: string;
  kickoff: Date;
  paramsHash: string;
  hyperHash: string;
  /** Commit Git du code qui a produit la prédiction. */
  codeCommit: string;
  dataThrough: string | null;
  grid: number[][];
  pHome: number;
  pDraw: number;
  pAway: number;
  probabilityInterval: PredictionInterval;
  lambdaHome: number;
  lambdaAway: number;
}

export interface PredictionLogRow extends PredictionLogEntry {
  id: number;
  writtenAt: Date;
}

/**
 * Ajoute des prédictions au journal prospectif. Insertion seule : une prédiction déjà écrite
 * (même match, mêmes paramètres, même coup d'envoi) est ignorée, rien n'est jamais écrasé.
 * Les matchs déjà commencés sont écartés ici et, de toute façon, refusés par la base.
 */
export async function appendPredictionLog(
  db: ReturnType<typeof createDb>,
  entries: readonly PredictionLogEntry[],
  now: Date = new Date(),
): Promise<{ written: number; refused: PredictionLogEntry[] }> {
  const refused = entries.filter((e) => e.kickoff.getTime() <= now.getTime());
  const open = entries.filter((e) => e.kickoff.getTime() > now.getTime());
  if (open.length === 0) return { written: 0, refused };
  const inserted = await db.insert(predictionLog).values(open).onConflictDoNothing().returning({ id: predictionLog.id });
  return { written: inserted.length, refused };
}

/** Lignes déjà consignées pour un jeu de paramètres donné, parmi les matchs indiqués (contrôle de complétude). */
export async function getPredictionLogFor(
  db: ReturnType<typeof createDb>,
  paramsHash: string,
  matchIds: readonly string[],
): Promise<{ matchId: string; kickoff: Date }[]> {
  if (matchIds.length === 0) return [];
  return db
    .select({ matchId: predictionLog.matchId, kickoff: predictionLog.kickoff })
    .from(predictionLog)
    .where(and(eq(predictionLog.paramsHash, paramsHash), inArray(predictionLog.matchId, [...matchIds])));
}

/** Lecture du journal d'une saison, dans l'ordre d'écriture. */
export async function getPredictionLog(db: ReturnType<typeof createDb>, season: string): Promise<PredictionLogRow[]> {
  return db.select().from(predictionLog).where(eq(predictionLog.season, season)).orderBy(asc(predictionLog.writtenAt), asc(predictionLog.id));
}

export interface PreMatchPrediction extends Pick<PredictionLogRow, "homeTeam" | "grid" | "pHome" | "pDraw" | "pAway" | "writtenAt"> {
  /** Identifiant du match dans `matches`, pas celui de la source. */
  matchId: number;
}

/**
 * Dernière prédiction consignée strictement avant le coup d'envoi, pour chaque match indiqué.
 * Un match sans ligne au journal (Europe, Coupe, prédiction jamais écrite) est absent du résultat.
 * Le coup d'envoi est celui de `matches`, à jour en cas de report ou de match avancé.
 */
export async function getPreMatchPredictions(
  db: ReturnType<typeof createDb>,
  matchIds: readonly number[],
): Promise<PreMatchPrediction[]> {
  if (matchIds.length === 0) return [];
  return db
    .selectDistinctOn([matches.id], {
      matchId: matches.id,
      homeTeam: predictionLog.homeTeam,
      grid: predictionLog.grid,
      pHome: predictionLog.pHome,
      pDraw: predictionLog.pDraw,
      pAway: predictionLog.pAway,
      writtenAt: predictionLog.writtenAt,
    })
    .from(matches)
    .innerJoin(
      predictionLog,
      and(
        // Le journal garde l'identifiant football-data.org nu, `matches` le préfixe par sa source.
        eq(matches.externalId, sql`'football-data:' || ${predictionLog.matchId}`),
        lt(predictionLog.writtenAt, matches.date),
      ),
    )
    .where(inArray(matches.id, [...matchIds]))
    .orderBy(matches.id, desc(predictionLog.writtenAt), desc(predictionLog.id));
}

export type SeasonProjectionRow = typeof seasonProjections.$inferSelect;
/** L'heure d'écriture n'en fait pas partie : la base l'impose. */
export type SeasonProjectionEntry = Omit<SeasonProjectionRow, "id" | "writtenAt">;

export async function appendSeasonProjection(db: ReturnType<typeof createDb>, entry: SeasonProjectionEntry): Promise<void> {
  await db.insert(seasonProjections).values(entry);
}

/**
 * Dernière projection publiée d'une saison, et dernière publiée au cours d'une journée antérieure
 * (null si aucune : la variation n'existe pas encore).
 */
export async function getSeasonProjections(
  db: ReturnType<typeof createDb>,
  season: string,
): Promise<{ latest: SeasonProjectionRow | null; previous: SeasonProjectionRow | null }> {
  const [latest] = await db
    .select()
    .from(seasonProjections)
    .where(eq(seasonProjections.season, season))
    .orderBy(desc(seasonProjections.id))
    .limit(1);
  if (!latest) return { latest: null, previous: null };
  const [previous] = await db
    .select()
    .from(seasonProjections)
    .where(and(eq(seasonProjections.season, season), lt(seasonProjections.matchday, latest.matchday)))
    .orderBy(desc(seasonProjections.id))
    .limit(1);
  return { latest, previous: previous ?? null };
}
