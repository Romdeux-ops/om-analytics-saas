export { createDb, type Db } from "./client";
export * from "./schema";
export { eq, and, asc, desc, inArray, or, sql } from "drizzle-orm";
export { currentSeasonYear, formatSeason, seasonCode } from "./season";
export {
  getMatchById,
  getMatchesByIds,
  getMatchesByExternalIds,
  getMatchesKickingOffBetween,
  getFirstUnplayedMatch,
  getUpcomingMatches,
  getNextOmMatch,
  simulateMatch,
  getMatchCustomization,
  upsertMatchCustomization,
  type MatchView,
  type MatchCustomizationData,
} from "./queries/matches";
export {
  getSquad,
  getCoach,
  getSquadPageData,
  type PlayerView,
  type SquadPageData,
} from "./queries/players";
export {
  getFootballSnapshots,
  upsertFootballSnapshot,
  getSimulationParams,
  upsertSimulationParams,
  getLigue1Season,
  upsertLigue1Season,
  type Ligue1SeasonMatch,
  appendPredictionLog,
  getPredictionLog,
  getPredictionLogFor,
  getPreMatchPredictions,
  appendSeasonProjection,
  getSeasonProjections,
  type SeasonProjectionEntry,
  type SeasonProjectionRow,
  type PredictionLogEntry,
  type PredictionLogRow,
  type PreMatchPrediction,
  type FootballSnapshot,
} from "./queries/football";
export {
  getLatestNewsItems,
  getNewsItemsByKind,
  getNewsItemsSince,
  upsertNewsItems,
  replaceAutoNewsItems,
  deleteUnlistedPressArticles,
  deleteExcludedPressArticles,
  pruneStalePressArticles,
  type NewsItemRecord,
} from "./queries/news";
export { archiveSheets, getMatchSheets, type MatchSheetEntry, type MatchSheetRow } from "./queries/match-sheets";
export { scoreMatchPredictions } from "./queries/predictions";
export {
  PREDICTION_POINTS,
  predictionPoints,
  scoreOutcome,
  type MatchOutcome,
  type Scoreline,
} from "./prediction-points";
export {
  isQualityPressSource,
  isExcludedPressTitle,
  pickDistinctPress,
  titlesAreSimilar,
  PRESS_MENU_KEEP,
} from "./news-quality";
