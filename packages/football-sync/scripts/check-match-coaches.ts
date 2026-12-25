/**
 * Contrôles de l'entraîneur conservé pour chaque match : suivi avant le coup d'envoi, figé ensuite.
 * Usage : `bun run matches:check-coaches`. Vraies migrations sur une base embarquée (PGlite) ; dates relatives à
 * l'heure du lancement, car c'est l'horloge de la base qui décide du gel.
 */
import { getMatchById, type SnapshotFixture } from "@om/db";
import { createSupabaseTestDb, readMigrations } from "@om/db/testing";
import { recordMatchCoaches, syncClubCoaches, syncMatchesFromFixtures } from "../src/sync-matches";

let failures = 0;
function check(label: string, ok: boolean, detail = "") {
  if (!ok) failures += 1;
  console.log(`${ok ? "✓" : "✗"} ${label}${detail ? ` — ${detail}` : ""}`);
}

const MIGRATION = "20261225180000_match_coaches.sql";
const pg = await createSupabaseTestDb(MIGRATION);
const { db } = pg;
const inHours = (h: number) => new Date(Date.now() + h * 3_600_000).toISOString();
const matchIn = (hours: number, extra: Partial<SnapshotFixture> = {}): SnapshotFixture => ({
  competition: "ligue1", externalId: "test:1", matchday: 1, homeTeam: "Brest", awayTeam: "Marseille",
  date: inHours(hours), timeTbd: false, played: false, ...extra,
});

// --- Migration sur une base déjà remplie ---------------------------------------------------------
await pg.exec(`
  INSERT INTO clubs (name, coach) VALUES ('Olympique de Marseille', 'Coach OM'), ('OGC Nice', 'Coach Nice');
  INSERT INTO matches (home_team_id, away_team_id, competition, external_id, date, played, home_score)
  VALUES (1, 2, 'ligue1', 'test:past', now() - interval '20 days', true, 1);
`);
for (const sql of readMigrations({ from: MIGRATION })) await pg.exec(sql);

/** Noms renvoyés par la source : dix clubs au moins, sinon la synchro juge la réponse incomplète. */
const FILLERS = ["Lille", "Lens", "Rennes", "Toulouse", "Auxerre", "Troyes", "Angers", "Lorient", "Paris FC", "Le Mans"];
const setCoaches = (om: string | null, brest: string) =>
  syncClubCoaches(db, new Map<string, string | null>([...FILLERS.map((t) => [t, `Coach ${t}`] as const), ["Marseille", om], ["Brest", brest], ["Nice", "Coach Nice"]]));
/** Une synchro complète, dans l'ordre de `src/index.ts` ; renvoie « domicile / extérieur » tel que lu par le site. */
async function sync(fixture: SnapshotFixture, om: string | null, brest = "Coach Brest"): Promise<string> {
  const { matches } = await syncMatchesFromFixtures(db, [fixture]);
  await setCoaches(om, brest);
  await recordMatchCoaches(db);
  return coachesOf(matches[0].matchId);
}
async function coachesOf(id: number): Promise<string> {
  const match = await getMatchById(db, id);
  return `${match?.home_coach ?? "—"} / ${match?.away_coach ?? "—"}`;
}
async function expect(label: string, actual: Promise<string>, expected: string) {
  const value = await actual;
  check(label, value === expected, value);
}

// --- Vie d'un match ------------------------------------------------------------------------------
await expect("match à venir : les deux noms sont consignés", sync(matchIn(48), "OM 1"), "Coach Brest / OM 1");
check("rien de neuf : aucune ligne réécrite", (await recordMatchCoaches(db)) === 0);
await expect("changement d'entraîneur avant le match : suivi", sync(matchIn(1), "OM 2"), "Coach Brest / OM 2");
await expect("nom perdu par la source avant le match : vide plutôt que périmé", sync(matchIn(1), null), "Coach Brest / —");
await sync(matchIn(1), "OM 2");
await expect("coup d'envoi passé : figé, même si les deux clubs changent", sync(matchIn(-0.01), "OM 3", "Brest 2"), "Coach Brest / OM 2");
await expect("résultat publié : toujours figé", sync(matchIn(-3, { played: true, homeScore: 0, awayScore: 2 }), "OM 4", "Brest 3"), "Coach Brest / OM 2");
await expect("la page Effectif, elle, suit l'entraîneur du jour", pg.query<{ coach: string }>("SELECT coach FROM clubs WHERE id = 1").then(([c]) => c.coach), "OM 4");
await expect("match déjà joué avant la migration : reste sans nom", coachesOf(1), "— / —");

// --- Report ------------------------------------------------------------------------------------------
const second = { externalId: "test:2", homeTeam: "Marseille", awayTeam: "Brest" };
await sync(matchIn(1, second), "OM 1");
await expect("heure passée, report pas encore annoncé : figé", sync(matchIn(-1, second), "OM 2"), "OM 1 / Coach Brest");
await expect("report annoncé sans date : suivi de nouveau", sync(matchIn(-1, { ...second, postponed: true }), "OM 2"), "OM 2 / Coach Brest");
await expect("nouvelle date à venir : encore suivi", sync(matchIn(240, second), "OM 3"), "OM 3 / Coach Brest");
await expect("nouveau coup d'envoi passé : figé", sync(matchIn(-1, second), "OM 4"), "OM 3 / Coach Brest");
await expect(
  "match découvert après son coup d'envoi : aucun nom reconstitué",
  sync(matchIn(-1, { externalId: "test:3", homeTeam: "Nice" }), "OM 4"),
  "— / —",
);

// --- Équipes modifiées par la source après le coup d'envoi -------------------------------------------
await expect(
  "terrain inversé : chaque nom suit son équipe",
  sync(matchIn(-2, { ...second, homeTeam: "Brest", awayTeam: "Marseille" }), "OM 5"),
  "Coach Brest / OM 3",
);
await expect(
  "équipe remplacée : son entraîneur disparaît avec elle",
  sync(matchIn(-2, { ...second, homeTeam: "Nice", awayTeam: "Marseille" }), "OM 5"),
  "— / OM 3",
);

console.log(failures === 0 ? "\nTous les contrôles passent." : `\n${failures} contrôle(s) en échec.`);
process.exit(failures === 0 ? 0 : 1);
