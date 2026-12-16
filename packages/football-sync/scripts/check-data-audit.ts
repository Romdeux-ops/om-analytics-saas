/**
 * Contrôles du contrôle quotidien des données (comparaisons et rapport).
 * Usage : `bun run data:check-audit`.
 *
 * Données figées : aucune base n'est lue, aucune API n'est appelée. La requête `getMatchesByExternalIds`
 * est contrôlée avec la synchro, sur base embarquée (`matches:check-sync`).
 */
import type { MatchView, SnapshotFixture, SnapshotStanding } from "@om/db";
import {
  compareDbWithSnapshot,
  compareSnapshotWithEspn,
  compareSquad,
  compareStandings,
  formatAuditReport,
  splitKnownDiscrepancies,
  type Discrepancy,
  type KnownDiscrepancy,
} from "../src/data-audit";
import type { RosterPlayer } from "../src/espn-roster";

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

// --- Instantané ↔ ESPN ---------------------------------------------------------------------------
// ESPN : autres identifiants, noms longs ramenés aux noms canoniques par fetchEspnFixtures.
const espn = (f: SnapshotFixture, overrides: Partial<SnapshotFixture> = {}) => ({ ...f, externalId: `espn:${f.externalId}`, ...overrides });
check("instantané conforme à ESPN : aucun écart", compareSnapshotWithEspn([nice, brest, tbd], [espn(tbd), espn(nice), espn(brest)]).length === 0);
check(
  "horaire à fixer d'un côté : comparaison au jour",
  compareSnapshotWithEspn([tbd], [espn(tbd, { date: "2027-02-13T21:00:00+01:00", timeTbd: false })]).length === 0,
);
const espnDrift = compareSnapshotWithEspn(
  [nice, brest, tbd],
  [espn(nice, { homeScore: 2 }), espn(brest, { date: "2027-01-02T19:00:00+01:00" }), espn(tbd, { date: "2027-02-14T21:00:00+01:00" })],
);
check(
  "instantané ↔ ESPN : score, heure et jour",
  espnDrift.length === 3 &&
    espnDrift.some((d) => d.detail === "score 1-0 dans l'instantané, 2-0 chez ESPN") &&
    espnDrift.some((d) => d.detail === "date 2027-01-02 17:00 dans l'instantané, 2027-01-02 19:00 chez ESPN") &&
    espnDrift.some((d) => d.detail === "date 2027-02-13 dans l'instantané, 2027-02-14 chez ESPN"),
  details(espnDrift),
);
const played = compareSnapshotWithEspn([brest], [espn(brest, { played: true, homeScore: 0, awayScore: 1 })]);
check("joué chez ESPN seulement : signalé", played.length === 1 && played[0].detail === "joué chez ESPN (0-1), à jouer dans l'instantané", details(played));
const unpaired = compareSnapshotWithEspn([nice], [espn(brest)]);
check(
  "match absent d'un côté ou de l'autre : signalé",
  unpaired.length === 2 && unpaired[0].detail === "absent chez ESPN" && unpaired[1].detail.startsWith("absent de l'instantané"),
  details(unpaired),
);
// Même affiche deux fois (phase de ligue puis 8es) : chaque match trouve son jumeau le plus proche en date.
const league = fixture({ competition: "europa", externalId: "a", homeTeam: "Celtic", awayTeam: "Marseille", date: "2026-10-22T21:00:00+02:00" });
const knockout = { ...league, externalId: "b", date: "2027-03-11T21:00:00+01:00" };
check("même affiche deux fois : associée par date", compareSnapshotWithEspn([league, knockout], [espn(knockout), espn(league)]).length === 0);

// --- Classement ----------------------------------------------------------------------------------
const standing = (clubName: string, played: number, points: number): SnapshotStanding => ({
  rank: 1, clubName, played, won: 0, drawn: 0, lost: 0, goalsFor: 0, goalsAgainst: 0, points,
});
check(
  "classement conforme (noms ESPN longs) : aucun écart",
  compareStandings([standing("Paris-SG", 15, 35), standing("Marseille", 15, 30)], [standing("Paris Saint-Germain", 15, 35), standing("Olympique de Marseille", 15, 30)]).length === 0,
);
const table = compareStandings([standing("Paris-SG", 15, 35), standing("Lens", 15, 28)], [standing("Paris-SG", 16, 38), standing("Lille", 15, 27)]);
check(
  "classement : matchs joués et points, clubs absents",
  table.length === 3 &&
    table[0].detail === "15 matchs et 35 pts dans l'instantané, 16 matchs et 38 pts chez ESPN" &&
    table.some((d) => d.subject === "Lens" && d.detail === "absent du classement ESPN") &&
    table.some((d) => d.subject === "Lille" && d.detail === "absent du classement de l'instantané"),
  details(table),
);

// --- Effectif ------------------------------------------------------------------------------------
const athlete = (displayName: string, jersey: number | null, appearances: number) => ({ displayName, jersey, appearances }) as RosterPlayer;
const squadGaps = compareSquad(
  [
    { name: "Geronimo Rulli", jerseyNumber: 1 },
    { name: "Emerson Palmieri", jerseyNumber: 33 },
    { name: "Amine Gouiri", jerseyNumber: null },
    { name: "Joueur Parti", jerseyNumber: 7 },
  ],
  [athlete("Gerónimo Rulli", 1, 15), athlete("Emerson", 3, 10), athlete("Amine Gouiri", 9, 12), athlete("Nouvelle Recrue", 20, 2), athlete("Jeune Remplaçant", 40, 0)],
);
check(
  "effectif : numéro différent, recrue inconnue en base, joueur introuvable",
  squadGaps.length === 3 &&
    squadGaps.some((d) => d.subject === "Emerson Palmieri" && d.detail === "n° 33 en base, n° 3 chez ESPN") &&
    squadGaps.some((d) => d.subject === "Nouvelle Recrue" && d.detail.includes("absent de la base")) &&
    squadGaps.some((d) => d.subject === "Joueur Parti" && d.detail === "introuvable dans l'effectif ESPN"),
  details(squadGaps),
);

// --- Rapport -------------------------------------------------------------------------------------
const generatedAt = new Date("2026-12-16T06:23:00Z");
const clean = formatAuditReport({ generatedAt, discrepancies: [], acknowledged: [], checked: ["classement Ligue 1 : 18 clubs"], failures: [] });
check("rapport sans écart : le dit et liste ce qui a été comparé", clean.includes("Aucun écart.") && clean.includes("- classement Ligue 1 : 18 clubs") && clean.includes("2026-12-16 07:23"));
const many: Discrepancy[] = Array.from({ length: 60 }, (_, i) => ({ category: "squad", subject: `Joueur ${i}`, detail: "a | b" }));
const report = formatAuditReport({ generatedAt, discrepancies: [...table, ...many], acknowledged: [], checked: [], failures: ["classement Ligue 1 (ESPN) : HTTP 503"] });
check(
  "rapport : sources indisponibles, une section par catégorie, troncature, barres échappées",
  report.includes("**63 écart(s).**") &&
    report.includes("- classement Ligue 1 (ESPN) : HTTP 503") &&
    report.includes("### Classement Ligue 1 : instantané ↔ ESPN (3)") &&
    report.includes("### Effectif de l'OM : base ↔ ESPN (60)") &&
    report.includes("… et 10 autre(s).") &&
    !report.includes("Joueur 50 ") &&
    report.includes("a \\| b"),
);

// --- Écarts connus ---------------------------------------------------------------------------
const known: KnownDiscrepancy[] = [
  { category: "squad", subject: "Emerson Palmieri", detail: "n° 33 en base, n° 3 chez ESPN", reason: "vérifié", verifiedOn: "2026-12-16" },
];
const split = splitKnownDiscrepancies(squadGaps, known);
check(
  "écart connu : retiré des écarts signalés, les autres restent",
  split.acknowledged.length === 1 && split.open.length === 2 && !split.open.some((d) => d.subject === "Emerson Palmieri"),
  details(split.open),
);
const changed = splitKnownDiscrepancies(
  [{ category: "squad", subject: "Emerson Palmieri", detail: "n° 33 en base, n° 5 chez ESPN" }],
  known,
);
check("écart connu : signalé de nouveau si une valeur change", changed.open.length === 1 && changed.acknowledged.length === 0);
const withKnown = formatAuditReport({ generatedAt, discrepancies: [], acknowledged: split.acknowledged, checked: [], failures: [] });
check(
  "rapport : écarts connus rappelés sans être comptés",
  withKnown.includes("Aucun écart.") && withKnown.includes("### Écarts connus, non signalés (1)") && withKnown.includes("| Emerson Palmieri |"),
);

console.log(failures === 0 ? "\nTous les contrôles passent." : `\n${failures} contrôle(s) en échec.`);
process.exit(failures === 0 ? 0 : 1);
