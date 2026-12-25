/**
 * Archive les feuilles de match de Ligue 1 dans `match_sheets`.
 * Usage : `bun run sheets:archive`            matchs des dix derniers jours (workflow manuel)
 *         `bun run sheets:archive --season`   toute la saison en cours (une requête à ESPN par match manquant)
 *         `bun run sheets:report`             lecture seule : couverture et parts absentes de l'OM
 */
import { createDb, currentSeasonYear, getMatchSheets } from "@om/db";
import { fetchFinishedLigue1Matches, fetchMatchRosters } from "./espn";
import { absenceShares, archiveMatchSheets } from "./match-sheets";

const DAY_MS = 86_400_000;
/** Assez large pour rattraper une panne de quelques jours. */
const RECENT_DAYS = 10;
const OM = "Marseille";

const now = new Date();
const seasonStart = new Date(Date.UTC(currentSeasonYear(now), 7, 1));
const report = process.argv.includes("--report");
const wholeSeason = report || process.argv.includes("--season");

const db = createDb();
const matches = await fetchFinishedLigue1Matches(wholeSeason ? seasonStart : new Date(now.getTime() - RECENT_DAYS * DAY_MS), now);

if (report) {
  const sheets = await getMatchSheets(db, matches.map((m) => m.sourceId));
  const shares = absenceShares(matches, sheets);
  const percent = (share: number | null) => (share === null ? "—" : `${Math.round(share * 100)} %`);
  console.log(`${new Set(sheets.map((s) => s.sourceId)).size}/${matches.length} matchs archivés, ${shares.length} feuilles avec une part calculable`);
  for (const s of shares.filter((s) => s.team === OM)) {
    console.log(`${s.kickoff.toISOString().slice(0, 10)} contre ${s.opponent} : ${percent(s.minutesShare)} des minutes, ${percent(s.goalsShare)} des buts`);
  }
  process.exit(0);
}

const { expected, archived, failures } = await archiveMatchSheets(db, matches, fetchMatchRosters, now);
console.log(`✓ feuilles de match : ${archived} archivée(s), ${expected - failures.length}/${expected} présentes`);
for (const failure of failures) console.error(`✗ ${failure}`);
process.exit(failures.length > 0 ? 1 : 0);
