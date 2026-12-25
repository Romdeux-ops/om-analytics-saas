/**
 * Contrôles de la synchro des matchs : dates, compétitions, Coupe, reports, pronos.
 * Usage : `bun run matches:check-sync`.
 *
 * Base embarquée (PGlite, en mémoire) sur laquelle sont rejouées les vraies migrations Supabase,
 * règles d'accès comprises. Aucune base réelle n'est touchée, aucune API n'est appelée.
 */
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { getMatchById, getMatchesByExternalIds, getNextOmMatch, type SnapshotFixture } from "@om/db";
import { createTestDb } from "@om/db/testing";
import { kickoffOf, scorePredictions, syncMatchesFromFixtures } from "../src/sync-matches";

let failures = 0;
function check(label: string, ok: boolean, detail = "") {
  if (!ok) failures += 1;
  console.log(`${ok ? "✓" : "✗"} ${label}${detail ? ` — ${detail}` : ""}`);
}

// Ce que Supabase fournit d'office et que les migrations supposent présent.
const SUPABASE_STUB = `
  CREATE ROLE service_role;
  CREATE SCHEMA auth;
  CREATE TABLE auth.users (id UUID PRIMARY KEY, email TEXT, raw_user_meta_data JSONB);
  CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS
    $$ SELECT NULLIF(current_setting('test.uid', true), '')::uuid $$;
  GRANT USAGE ON SCHEMA auth, public TO anon, authenticated, service_role;
  CREATE PUBLICATION supabase_realtime;
`;
const NEW_MIGRATION = "20261214190000_matches_competition.sql";
const dir = join(import.meta.dir, "../../../supabase/migrations");
const read = (file: string) => readFileSync(join(dir, file), "utf8");
const before = readdirSync(dir).filter((f) => f.endsWith(".sql") && f < NEW_MIGRATION).sort();

const pg = await createTestDb([SUPABASE_STUB, ...before.map(read)]);
const { db } = pg;

// --- État d'avant la migration : dates figées, aucune compétition -----------------------------
await pg.exec(`
  INSERT INTO clubs (name) VALUES ('Olympique de Marseille'), ('LOSC Lille'), ('Celtic FC'), ('OGC Nice'), ('Stade Brestois');
  INSERT INTO matches (home_team_id, away_team_id, date, played, home_score, away_score)
  SELECT h.id, a.id, v.date::timestamptz, v.played, v.hs, v.aws
  FROM (VALUES
    ('Olympique de Marseille', 'OGC Nice', '2026-12-05T12:00+01:00', true, 1, 0),
    ('Stade Brestois', 'Olympique de Marseille', '2027-01-02T12:00+01:00', false, 0, 0),
    ('Olympique de Marseille', 'LOSC Lille', '2027-01-16T12:00+01:00', false, 0, 0),
    ('Celtic FC', 'Olympique de Marseille', '2027-01-21T21:00+01:00', false, 0, 0)
  ) AS v(home, away, date, played, hs, aws)
  JOIN clubs h ON h.name = v.home JOIN clubs a ON a.name = v.away;
`);
await pg.exec(read(NEW_MIGRATION));

interface Row {
  id: number; competition: string; external_id: string | null; date: Date; time_tbd: boolean; postponed: boolean;
  played: boolean; home_score: number; away_score: number; home: string; away: string;
}
const rows = () =>
  pg.query<Row>(`SELECT m.*, h.name AS home, a.name AS away FROM matches m
    JOIN clubs h ON h.id = m.home_team_id JOIN clubs a ON a.id = m.away_team_id ORDER BY m.date, m.id`);
const find = async (home: string, away: string) => (await rows()).filter((r) => r.home.includes(home) && r.away.includes(away));

check(
  "migration : compétition déduite pour les matchs existants",
  (await rows()).map((r) => r.competition).join() === "ligue1,ligue1,ligue1,europa",
);

// --- Première synchro ------------------------------------------------------------------------
const fixture = (f: Partial<SnapshotFixture> & Pick<SnapshotFixture, "homeTeam" | "awayTeam" | "date">): SnapshotFixture => ({
  competition: "ligue1", matchday: 1, timeTbd: false, played: false, ...f,
});
const nice = fixture({ externalId: "football-data:13", homeTeam: "Marseille", awayTeam: "Nice", date: "2026-12-06T20:45:00+01:00", played: true, homeScore: 1, awayScore: 0 });
const brest = fixture({ externalId: "football-data:15", homeTeam: "Brest", awayTeam: "Marseille", date: "2027-01-02T17:00:00+01:00" });
const lille = fixture({ externalId: "football-data:16", homeTeam: "Marseille", awayTeam: "Lille", date: "2027-01-15T20:45:00+01:00" });
const league = [nice, brest, lille];
const celtic = fixture({ competition: "europa", externalId: "espn:7", homeTeam: "Celtic", awayTeam: "Marseille", date: "2027-01-21T21:00:00+01:00" });
const castanet = fixture({ competition: "coupe", externalId: "espn:401937566", round: "32es de finale", homeTeam: "Castanet", awayTeam: "Marseille", date: "2026-12-20T14:45:00+01:00" });

const first = await syncMatchesFromFixtures(db, league);
check("dates corrigées sans créer de doublon", first.created === 0 && first.updated === 3 && (await rows()).length === 4, JSON.stringify({ created: first.created, updated: first.updated }));
const [lilleRow] = await find("Marseille", "Lille");
check("OM – Lille : 16/01 12 h → 15/01 20 h 45", lilleRow.date.getTime() === new Date(lille.date).getTime() && lilleRow.external_id === lille.externalId);
check("match joué : date corrigée, score conservé", (await find("Marseille", "Nice"))[0].date.getTime() === new Date(nice.date).getTime() && (await find("Marseille", "Nice"))[0].home_score === 1);
const again = await syncMatchesFromFixtures(db, league);
check("idempotent : rien à réécrire au second passage", again.created === 0 && again.updated === 0);

await syncMatchesFromFixtures(db, [celtic]);
await syncMatchesFromFixtures(db, [castanet]);
const [cup] = await find("Castanet", "Marseille");
check("match de Coupe et club amateur créés", cup?.competition === "coupe" && cup.date.getTime() === new Date(castanet.date).getTime());
const next = await getNextOmMatch(db);
check("simulation : la Coupe ne prend pas la place du prochain match simulable", next?.home_team_name === "Stade Brestois", next?.home_team_name);
check("lecture par identifiant : compétition exposée", (await getMatchById(db, cup.id))?.competition === "coupe");
const byExternal = await getMatchesByExternalIds(db, [castanet.externalId!, celtic.externalId!, "espn:inconnu"]);
check(
  "lecture par identifiants chez la source (contrôle quotidien)",
  byExternal.map((m) => `${m.external_id} ${m.home_team_name}`).join() === "espn:401937566 Castanet,espn:7 Celtic FC",
  byExternal.map((m) => m.external_id).join(),
);

// --- Même affiche dans deux compétitions, ou deux fois en Europe ------------------------------
const cupLille = fixture({ competition: "coupe", externalId: "espn:900", homeTeam: "Marseille", awayTeam: "Lille", date: "2027-02-10T21:00:00+01:00" });
await syncMatchesFromFixtures(db, [castanet, cupLille]);
const both = await find("Marseille", "Lille");
check("OM – Lille en Coupe ne se confond pas avec la Ligue 1", both.length === 2 && both.map((r) => r.competition).join() === "ligue1,coupe");
const celticKo = { ...celtic, externalId: "espn:8", round: "8es de finale", date: "2027-03-11T21:00:00+01:00" };
await syncMatchesFromFixtures(db, [celtic, celticKo]);
check("même affiche en phase de ligue puis en 8es : deux matchs", (await find("Celtic", "Marseille")).length === 2);
const renamed = await syncMatchesFromFixtures(db, [castanet, { ...cupLille, externalId: "espn:901" }]);
check("identifiant changé par la source : même ligne", renamed.created === 0 && (await find("Marseille", "Lille"))[1].external_id === "espn:901");
check("tirage à venir (TBD) : rien n'est créé", (await syncMatchesFromFixtures(db, [castanet, fixture({ competition: "coupe", externalId: "espn:902", homeTeam: "TBD", awayTeam: "Marseille", date: "2027-03-02T21:00:00+01:00" })])).created === 0);

// --- Horaires provisoires ---------------------------------------------------------------------
check("horaire à fixer : midi, pas 1 h du matin", kickoffOf({ date: "2027-02-13T01:00:00+01:00", timeTbd: true }).toISOString() === "2027-02-13T11:00:00.000Z");
check("horaire à fixer, heure d'été", kickoffOf({ date: "2027-04-10T02:00:00+02:00", timeTbd: true }).toISOString() === "2027-04-10T10:00:00.000Z");
check("horaire à fixer, jour du changement d'heure", kickoffOf({ date: "2027-03-28T01:00:00+01:00", timeTbd: true }).toISOString() === "2027-03-28T10:00:00.000Z");

// --- Pronos : fermeture, report, correction ----------------------------------------------------
const uid = (n: number) => `00000000-0000-0000-0000-${String(n).padStart(12, "0")}`;
await pg.exec(`INSERT INTO auth.users (id, email) VALUES ('${uid(1)}', 'a@test'), ('${uid(2)}', 'b@test');`);
/** Écrit un prono comme un supporter connecté ; renvoie false si la base le refuse. */
async function predict(user: number, matchId: number, home: number, away: number): Promise<boolean> {
  await pg.exec(`SET test.uid = '${uid(user)}'; SET ROLE authenticated;`);
  try {
    await pg.exec(`INSERT INTO predictions (match_id, user_id, home_score, away_score) VALUES (${matchId}, '${uid(user)}', ${home}, ${away})
      ON CONFLICT (match_id, user_id) DO UPDATE SET home_score = excluded.home_score, away_score = excluded.away_score;`);
    return true;
  } catch {
    return false;
  } finally {
    await pg.exec("RESET ROLE; RESET test.uid;");
  }
}
const ratingOpen = async (id: number) => (await pg.query<{ ok: boolean }>(`SELECT rating_window_open(${id}) AS ok`))[0].ok;
const pick = async (id: number) =>
  (await pg.query<{ home_score: number; away_score: number; points: number | null }>(`SELECT home_score, away_score, points FROM predictions WHERE match_id = ${id} ORDER BY id`));
const inHours = (h: number) => new Date(Date.now() + h * 3_600_000).toISOString();

const [brestRow] = await find("Brest", "Marseille");
await syncMatchesFromFixtures(db, [nice, { ...brest, date: inHours(1) }, lille]);
check("prono accepté avant le coup d'envoi", await predict(1, brestRow.id, 0, 2));
await syncMatchesFromFixtures(db, [nice, { ...brest, date: inHours(-3) }, lille]);
check("prono refusé après le coup d'envoi", !(await predict(2, brestRow.id, 1, 1)));
check("notes ouvertes deux heures après", await ratingOpen(brestRow.id));
await syncMatchesFromFixtures(db, [nice, { ...brest, date: inHours(-3), postponed: true }, lille]);
check("report sans nouvelle date : notes fermées", !(await ratingOpen(brestRow.id)));
check("report : le prono posé est conservé", (await pick(brestRow.id))[0]?.away_score === 2);
check("report : pronos rouverts", await predict(2, brestRow.id, 1, 1));
check("report : le match suivant devient simulable", (await getNextOmMatch(db))?.away_team_name === "LOSC Lille");
await syncMatchesFromFixtures(db, [nice, { ...brest, date: inHours(240) }, lille]);
check("nouvelle date connue : report levé", (await find("Brest", "Marseille"))[0].postponed === false);

const final = await syncMatchesFromFixtures(db, [nice, { ...brest, date: inHours(-4), played: true, homeScore: 0, awayScore: 2 }, lille]);
await scorePredictions(db, final.matches);
check("pronos corrigés sur le bon match", JSON.stringify((await pick(brestRow.id)).map((p) => p.points)) === "[3,0]");
await syncMatchesFromFixtures(db, [nice, { ...brest, date: inHours(-4) }, lille]);
check("un match joué ne redevient pas « à jouer »", (await find("Brest", "Marseille"))[0].played === true);

// --- Terrain inversé en Coupe ------------------------------------------------------------------
// Date relative : la vraie est passée, et un prono n'est accepté qu'avant le coup d'envoi.
const upcomingCup = { ...castanet, date: inHours(24) };
await syncMatchesFromFixtures(db, [upcomingCup]);
check("terrain inversé : prono posé avant l'inversion", await predict(1, cup.id, 0, 4));
await syncMatchesFromFixtures(db, [{ ...upcomingCup, homeTeam: "Marseille", awayTeam: "Castanet" }]);
const flipped = (await pick(cup.id))[0];
check("terrain inversé : même match, prono retourné avec ses équipes", (await find("Marseille", "Castanet"))[0]?.id === cup.id && flipped.home_score === 4 && flipped.away_score === 0);

console.log(failures === 0 ? "\nTous les contrôles passent." : `\n${failures} contrôle(s) en échec.`);
process.exit(failures === 0 ? 0 : 1);
