/**
 * Contrôles du contrôle quotidien des données (comparaisons et rapport).
 * Usage : `bun run data:check-audit`.
 *
 * Données figées : aucune base n'est lue, aucune API n'est appelée. La requête `getMatchesByExternalIds`
 * est contrôlée avec la synchro, sur base embarquée (`matches:check-sync`).
 */
import type { MatchView, SnapshotFixture } from "@om/db";
import { compareDbWithSnapshot, formatAuditReport, type Discrepancy } from "../src/data-audit";

let failures = 0;
function check(label: string, ok: boolean, detail = "") {
  if (!ok) failures += 1;
  console.log(`${ok ? "✓" : "✗"} ${label}${detail ? ` — ${detail}` : ""}`);
}

const details = (gaps: readonly Discrepancy[]) => gaps.map((g) => `${g.subject} : ${g.detail}`).join(" ; ");

const fixture = (f: Partial<SnapshotFixture> & Pick<SnapshotFixture, "homeTeam" | "awayTeam" | "date">): SnapshotFixture => ({
  competition: "ligue1", matchday: 1, timeTbd: false, played: false, ...f,
});
/** Ligne de la table `matches` telle que la synchro l'écrit pour cette affiche. */
const rowOf = (f: SnapshotFixture, overrides: Partial<MatchView> = {}): MatchView => ({
  id: 1,
  competition: f.competition,
  external_id: f.externalId ?? null,
  home_team_name: f.homeTeam === "Marseille" ? "Olympique de Marseille" : f.homeTeam,
  away_team_name: f.awayTeam === "Marseille" ? "Olympique de Marseille" : f.awayTeam,
  date: new Date(f.date),
  time_tbd: f.timeTbd,
  postponed: false,
  match_log: [],
  played: f.played,
  home_score: f.homeScore ?? 0,
  away_score: f.awayScore ?? 0,
  ...overrides,
});

const nice = fixture({ externalId: "football-data:13", homeTeam: "Marseille", awayTeam: "Nice", date: "2026-12-06T20:45:00+01:00", played: true, homeScore: 1, awayScore: 0 });
const brest = fixture({ externalId: "football-data:15", homeTeam: "Brest", awayTeam: "Marseille", date: "2027-01-02T17:00:00+01:00" });
const tbd = fixture({ externalId: "football-data:16", homeTeam: "Marseille", awayTeam: "Lille", date: "2027-02-13T01:00:00+01:00", timeTbd: true });

// --- Base ↔ instantané ---------------------------------------------------------------------------
const midday = new Date("2027-02-13T12:00:00+01:00");
const inSync = [rowOf(nice), rowOf(brest), rowOf(tbd, { date: midday })];
check("base conforme : aucun écart (horaire à fixer → midi)", compareDbWithSnapshot(inSync, [nice, brest, tbd]).length === 0, details(compareDbWithSnapshot(inSync, [nice, brest, tbd])));

const drifted = compareDbWithSnapshot(
  [rowOf(nice, { home_score: 2 }), rowOf(brest, { date: new Date("2027-01-02T12:00:00+01:00"), postponed: true })],
  [nice, brest, tbd],
);
check(
  "base ↔ instantané : score, coup d'envoi, report et match absent",
  drifted.length === 4 &&
    drifted.some((d) => d.detail === "score 2-0 en base, 1-0 selon la source") &&
    drifted.some((d) => d.detail === "coup d'envoi 2027-01-02 12:00 en base, 2027-01-02 17:00 attendu") &&
    drifted.some((d) => d.detail === "reporté en base, pas selon la source") &&
    drifted.some((d) => d.detail === "absent de la base (football-data:16)"),
  details(drifted),
);
const simulated = compareDbWithSnapshot([rowOf(brest, { played: true, home_score: 0, away_score: 3 })], [brest]);
check("match joué en base mais pas selon la source : signalé", simulated.length === 1 && simulated[0].detail.includes("score simulé"), details(simulated));
const swapped = compareDbWithSnapshot([rowOf(brest, { home_team_name: "Olympique de Marseille", away_team_name: "Stade Brestois" })], [brest]);
check("affiche inversée en base : signalée", swapped.length === 1 && swapped[0].detail.startsWith("affiche en base"), details(swapped));
check(
  "affiche à déterminer (tirage) : ignorée",
  compareDbWithSnapshot([], [fixture({ competition: "coupe", externalId: "espn:9", homeTeam: "TBD", awayTeam: "Marseille", date: "2027-03-02T21:00:00+01:00" })]).length === 0,
);

// --- Rapport -------------------------------------------------------------------------------------
const generatedAt = new Date("2026-12-16T06:23:00Z");
const clean = formatAuditReport({ generatedAt, discrepancies: [], checked: ["table matches : 40 lignes"], failures: [] });
check("rapport sans écart : le dit et liste ce qui a été comparé", clean.includes("Aucun écart.") && clean.includes("- table matches : 40 lignes") && clean.includes("2026-12-16 07:23"));
const many: Discrepancy[] = Array.from({ length: 60 }, (_, i) => ({ category: "dbSnapshot", subject: `Match ${i}`, detail: "a | b" }));
const report = formatAuditReport({ generatedAt, discrepancies: many, checked: [], failures: ["instantanés (base) : connexion refusée"] });
check(
  "rapport : source indisponible, section, troncature, barres échappées",
  report.includes("**60 écart(s).**") &&
    report.includes("- instantanés (base) : connexion refusée") &&
    report.includes("### Matchs : base ↔ instantané synchronisé (60)") &&
    report.includes("… et 10 autre(s).") &&
    !report.includes("Match 50 ") &&
    report.includes("a \\| b"),
);

console.log(failures === 0 ? "\nTous les contrôles passent." : `\n${failures} contrôle(s) en échec.`);
process.exit(failures === 0 ? 0 : 1);
