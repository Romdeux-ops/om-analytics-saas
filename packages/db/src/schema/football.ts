import { bigint, date, doublePrecision, integer, jsonb, pgTable, primaryKey, text, timestamp } from "drizzle-orm/pg-core";

export type FootballCompetitionId = "ligue1" | "europa" | "coupe";

export interface SnapshotFixture {
  competition: FootballCompetitionId;
  /** Identifiant chez la source, préfixé. Absent des instantanés antérieurs à décembre 2026. */
  externalId?: string;
  matchday: number;
  /** Tour à élimination directe (« 32es de finale ») ; absent en championnat ou phase de ligue. */
  round?: string;
  /** Stade annoncé par la source, quand le lieu ne se déduit pas du club qui reçoit. */
  venue?: { name: string; city?: string };
  homeTeam: string;
  awayTeam: string;
  /** ISO 8601 avec offset Europe/Paris */
  date: string;
  timeTbd: boolean;
  /** Reporté (ou annulé) sans nouvelle date. */
  postponed?: boolean;
  played: boolean;
  homeScore?: number;
  awayScore?: number;
}

export type SnapshotStandingZone =
  | "champions-league"
  | "champions-league-qualifiers"
  | "europa-league"
  | "conference-league"
  | "relegation-playoff"
  | "relegation"
  | "playoffs-direct"
  | "playoffs-qualifiers";

export interface SnapshotStanding {
  rank: number;
  clubName: string;
  played: number;
  won: number;
  drawn: number;
  lost: number;
  goalsFor: number;
  goalsAgainst: number;
  points: number;
  zone?: SnapshotStandingZone;
}

/** Dernier état synchronisé (calendrier OM + classement) par compétition. */
export const footballSnapshots = pgTable("football_snapshots", {
  competition: text("competition").$type<FootballCompetitionId>().primaryKey(),
  fixtures: jsonb("fixtures").$type<SnapshotFixture[]>().notNull().default([]),
  standings: jsonb("standings").$type<SnapshotStanding[]>().notNull().default([]),
  source: text("source").notNull(),
  syncedAt: timestamp("synced_at", { withTimezone: true }).notNull().defaultNow(),
});

/**
 * Paramètres du modèle de prédiction (JSON produit hors ligne par `@om/match-model`).
 * Une ligne par clé (« ligue1 »). Le contenu est typé côté modèle, pas ici.
 */
export const simulationParams = pgTable("simulation_params", {
  key: text("key").primaryKey(),
  params: jsonb("params").$type<unknown>().notNull(),
  generatedAt: timestamp("generated_at", { withTimezone: true }).notNull().defaultNow(),
});

export interface PredictionInterval {
  home: [number, number];
  draw: [number, number];
  away: [number, number];
}

/**
 * Journal prospectif des prédictions de Ligue 1. Table en ECRITURE SEULE : des déclencheurs en base
 * refusent toute mise à jour, suppression ou vidage, ainsi que toute écriture après le coup d'envoi.
 * Il n'existe volontairement aucune fonction de modification dans ce paquet.
 */
export const predictionLog = pgTable("prediction_log", {
  id: bigint("id", { mode: "number" }).primaryKey().generatedAlwaysAsIdentity(),
  matchId: text("match_id").notNull(),
  season: text("season").notNull(),
  matchday: integer("matchday").notNull(),
  homeTeam: text("home_team").notNull(),
  awayTeam: text("away_team").notNull(),
  kickoff: timestamp("kickoff", { withTimezone: true }).notNull(),
  writtenAt: timestamp("written_at", { withTimezone: true }).notNull().defaultNow(),
  paramsHash: text("params_hash").notNull(),
  hyperHash: text("hyper_hash").notNull(),
  codeCommit: text("code_commit").notNull(),
  dataThrough: date("data_through"),
  grid: jsonb("grid").$type<number[][]>().notNull(),
  pHome: doublePrecision("p_home").notNull(),
  pDraw: doublePrecision("p_draw").notNull(),
  pAway: doublePrecision("p_away").notNull(),
  probabilityInterval: jsonb("probability_interval").$type<PredictionInterval>().notNull(),
  lambdaHome: doublePrecision("lambda_home").notNull(),
  lambdaAway: doublePrecision("lambda_away").notNull(),
});

/**
 * Projections de fin de saison publiées sur le site. Écriture seule, comme `prediction_log` : la variation
 * affichée compare deux valeurs réellement publiées.
 */
export const seasonProjections = pgTable("season_projections", {
  id: bigint("id", { mode: "number" }).primaryKey().generatedAlwaysAsIdentity(),
  season: text("season").notNull(),
  matchday: integer("matchday").notNull(),
  matchesPlayed: integer("matches_played").notNull(),
  writtenAt: timestamp("written_at", { withTimezone: true }).notNull().defaultNow(),
  standingsHash: text("standings_hash").notNull(),
  codeCommit: text("code_commit").notNull(),
  places: integer("places").notNull(),
  probabilities: jsonb("probabilities").$type<Record<string, number>>().notNull(),
});

/** Un joueur inscrit sur une feuille de match, banc compris. */
export interface SheetAppearance {
  /** Identifiant du joueur chez la source. */
  id: string;
  name: string;
  starter: boolean;
  /** Sur 90, hors temps additionnel. 0 : resté sur le banc. */
  minutes: number;
  /** Hors buts contre son camp. */
  goals: number;
}

/** Feuilles des matchs de Ligue 1 terminés, une ligne par équipe. Table privée : lue par le site, pas par l'API publique. */
export const matchSheets = pgTable(
  "match_sheets",
  {
    /** Identifiant du match chez la source, préfixé (« espn:… »). */
    sourceId: text("source_id").notNull(),
    side: text("side").$type<"home" | "away">().notNull(),
    season: text("season").notNull(),
    kickoff: timestamp("kickoff", { withTimezone: true }).notNull(),
    team: text("team").notNull(),
    opponent: text("opponent").notNull(),
    formation: text("formation").notNull(),
    players: jsonb("players").$type<SheetAppearance[]>().notNull(),
    archivedAt: timestamp("archived_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [primaryKey({ columns: [table.sourceId, table.side] })],
);
