/**
 * Contrôle quotidien des données : base, instantanés synchronisés et ESPN.
 *   bun run data:audit                     → rapport affiché
 *   bun run data:audit --out rapport.md    → rapport aussi écrit dans ce fichier
 *
 * Lecture seule : rien n'est écrit en base. Code de sortie 1 si une source n'a pas répondu.
 * Dans GitHub Actions, le nombre d'écarts est publié en sortie d'étape (`discrepancies`).
 */
import { appendFileSync, writeFileSync } from "node:fs";
import { createDb, currentSeasonYear, getFootballSnapshots, getMatchesByExternalIds, getSquad } from "@om/db";
import {
  compareDbWithSnapshot,
  compareSnapshotWithEspn,
  compareSquad,
  compareStandings,
  formatAuditReport,
  splitKnownDiscrepancies,
  type Discrepancy,
} from "./data-audit";
import { parisMinute } from "./dates";
import { applyPointAdjustments, pointAdjustmentsAt } from "@om/db/point-adjustments";
import { fetchEspnFixtures, fetchEspnStandings } from "./espn";
import { fetchEspnRoster } from "./espn-roster";
import { KNOWN_DISCREPANCIES } from "./known-discrepancies";
import { ESPN_TEAM_IDS } from "./teams";

const outIndex = process.argv.indexOf("--out");
const outPath = outIndex >= 0 ? process.argv[outIndex + 1] : undefined;
if (outIndex >= 0 && !outPath) {
  console.error("--out attend un chemin de fichier.");
  process.exit(1);
}

const seasonYear = currentSeasonYear();
const db = createDb();
const discrepancies: Discrepancy[] = [];
const checked: string[] = [];
const failures: string[] = [];

/** Charge une source ; en cas d'échec, la note et renvoie null pour sauter les comparaisons qui en dépendent. */
async function load<T>(label: string, run: () => Promise<T>): Promise<T | null> {
  try {
    return await run();
  } catch (error) {
    failures.push(`${label} : ${error instanceof Error ? error.message : String(error)}`);
    return null;
  }
}

/** ESPN renvoie une liste vide quand la saison demandée n'est pas encore ouverte : ce n'est pas « zéro écart ». */
const nonEmpty = <T>(items: T[]): T[] => {
  if (items.length === 0) throw new Error(`réponse vide pour la saison ${seasonYear}`);
  return items;
};

const om = ESPN_TEAM_IDS.Marseille;
const [snapshots, espnFixtures, espnStandings, roster, squad] = await Promise.all([
  load("instantanés (base)", () => getFootballSnapshots(db)),
  load("calendrier Ligue 1 de l'OM (ESPN)", () => fetchEspnFixtures("ligue1", seasonYear).then(nonEmpty)),
  load("classement Ligue 1 (ESPN)", () => fetchEspnStandings("ligue1", seasonYear, () => undefined).then(nonEmpty)),
  load("effectif de l'OM (ESPN)", () => fetchEspnRoster(om.id, om.league, seasonYear)),
  load("effectif de l'OM (base)", () => getSquad(db)),
]);

if (snapshots) {
  const fixtures = snapshots.flatMap((s) => s.fixtures);
  const rows = await load("matchs (base)", () => getMatchesByExternalIds(db, fixtures.flatMap((f) => f.externalId ?? [])));
  if (rows) {
    discrepancies.push(...compareDbWithSnapshot(rows, fixtures));
    const competitions = snapshots.map((s) => s.competition).join(", ");
    checked.push(`table matches : ${rows.length} lignes retrouvées pour ${fixtures.length} matchs des instantanés (${competitions})`);
  }

  const ligue1 = snapshots.find((s) => s.competition === "ligue1");
  if (!ligue1) failures.push("instantané Ligue 1 : absent de la base");
  else {
    const synced = `${ligue1.source}, synchronisé le ${parisMinute(ligue1.syncedAt)}`;
    if (espnFixtures) {
      discrepancies.push(...compareSnapshotWithEspn(ligue1.fixtures, espnFixtures));
      checked.push(`calendrier Ligue 1 de l'OM : ${ligue1.fixtures.length} matchs (${synced}), ${espnFixtures.length} chez ESPN`);
    }
    if (espnStandings) {
      // Même correction que la synchro : un retrait de points connu n'est pas un écart.
      const official = applyPointAdjustments(espnStandings, pointAdjustmentsAt(seasonYear, new Date()));
      discrepancies.push(...compareStandings(ligue1.standings, official));
      checked.push(`classement Ligue 1 : ${ligue1.standings.length} clubs (${synced}), ${espnStandings.length} chez ESPN`);
    }
  }
}

if (roster && squad) {
  discrepancies.push(...compareSquad(squad, roster));
  checked.push(`effectif de l'OM : ${squad.length} joueurs en base, ${roster.length} chez ESPN`);
}

const { open, acknowledged } = splitKnownDiscrepancies(discrepancies, KNOWN_DISCREPANCIES);
const report = formatAuditReport({ generatedAt: new Date(), discrepancies: open, acknowledged, checked, failures });
console.log(report);
if (outPath) writeFileSync(outPath, report);
if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `discrepancies=${open.length}\n`);

process.exit(failures.length > 0 ? 1 : 0);
