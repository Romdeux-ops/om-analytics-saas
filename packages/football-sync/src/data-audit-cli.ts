/**
 * Contrôle quotidien des données : base et instantanés synchronisés.
 *   bun run data:audit                     → rapport affiché
 *   bun run data:audit --out rapport.md    → rapport aussi écrit dans ce fichier
 *
 * Lecture seule : rien n'est écrit en base. Code de sortie 1 si une source n'a pas répondu.
 * Dans GitHub Actions, le nombre d'écarts est publié en sortie d'étape (`discrepancies`).
 */
import { appendFileSync, writeFileSync } from "node:fs";
import { createDb, getFootballSnapshots, getMatchesByExternalIds } from "@om/db";
import { compareDbWithSnapshot, formatAuditReport, type Discrepancy } from "./data-audit";

const outIndex = process.argv.indexOf("--out");
const outPath = outIndex >= 0 ? process.argv[outIndex + 1] : undefined;
if (outIndex >= 0 && !outPath) {
  console.error("--out attend un chemin de fichier.");
  process.exit(1);
}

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

const snapshots = await load("instantanés (base)", () => getFootballSnapshots(db));
if (snapshots) {
  const fixtures = snapshots.flatMap((s) => s.fixtures);
  const rows = await load("matchs (base)", () => getMatchesByExternalIds(db, fixtures.flatMap((f) => f.externalId ?? [])));
  if (rows) {
    discrepancies.push(...compareDbWithSnapshot(rows, fixtures));
    const competitions = snapshots.map((s) => s.competition).join(", ");
    checked.push(`table matches : ${rows.length} lignes retrouvées pour ${fixtures.length} matchs des instantanés (${competitions})`);
  }
  if (!snapshots.some((s) => s.competition === "ligue1")) failures.push("instantané Ligue 1 : absent de la base");
}

const report = formatAuditReport({ generatedAt: new Date(), discrepancies, checked, failures });
console.log(report);
if (outPath) writeFileSync(outPath, report);
if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `discrepancies=${discrepancies.length}\n`);

process.exit(failures.length > 0 ? 1 : 0);
