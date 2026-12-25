/**
 * Contrôles des droits de l'API (visiteurs et comptes connectés) sur toutes les tables publiques.
 * Usage : `bun run db:check-access`. Toutes les migrations sont rejouées sur une base embarquée (PGlite), avec les
 * droits que Supabase accorde d'office aux nouvelles tables.
 *
 * Une nouvelle table doit activer RLS et rester fermée, ou déclarer sa lecture dans `PUBLIC_READ` et ses écritures dans
 * `WRITES`.
 */
import { getSimulationParams, upsertMatchCustomization, upsertSimulationParams } from "@om/db";
import { createSupabaseTestDb, readMigrations } from "@om/db/testing";

let failures = 0;
function check(label: string, ok: boolean, detail = "") {
  if (!ok) failures += 1;
  console.log(`${ok ? "✓" : "✗"} ${label}${detail ? ` — ${detail}` : ""}`);
}

/** Écritures d'un compte connecté, telles que le site les fait. RLS en réserve certaines aux administrateurs. */
const WRITES: Record<string, string[]> = {
  rooms: ["DELETE", "INSERT", "UPDATE"],
  messages: ["DELETE", "INSERT (content, parent_id, room_id, user_id)", "UPDATE (is_pinned)"],
  message_reactions: ["DELETE", "INSERT", "UPDATE"],
  message_likes: ["DELETE", "INSERT"],
  polls: ["DELETE", "INSERT", "UPDATE"],
  poll_options: ["INSERT"],
  votes: ["INSERT"],
  debates: ["INSERT", "UPDATE"],
  debate_posts: ["INSERT"],
  predictions: ["INSERT", "UPDATE"],
  player_ratings: ["DELETE", "INSERT", "UPDATE"],
  motm_votes: ["DELETE", "INSERT", "UPDATE"],
};
/** Tables lisibles par l'API. Les autres sont fermées : le site les lit avec le rôle propriétaire (`match_sheets`). */
const PUBLIC_READ = [
  "clubs", "players", "matches", "football_snapshots", "news_items", "simulation_params", "prediction_log",
  "season_projections", "match_customizations", "profiles", ...Object.keys(WRITES),
];
const PUBLIC_ROLES = ["anon", "authenticated"] as const;
type Role = (typeof PUBLIC_ROLES)[number];

/** Première des migrations qui retirent les droits accordés d'office. */
const MIGRATION = "20261225190000_simulation_params_read_only.sql";
const pg = await createSupabaseTestDb(MIGRATION);

/** Droits accordés à un rôle sur une table, ceux par colonne compris. */
const privileges = async (table: string, role: string) =>
  (
    await pg.query<{ privilege: string }>(
      `SELECT a.privilege_type AS privilege FROM pg_class c, aclexplode(c.relacl) a
       WHERE c.oid = 'public.${table}'::regclass AND a.grantee = '${role}'::regrole
       UNION ALL
       SELECT a.privilege_type || ' (' || string_agg(t.attname, ', ' ORDER BY t.attname) || ')'
       FROM pg_attribute t, aclexplode(t.attacl) a
       WHERE t.attrelid = 'public.${table}'::regclass AND a.grantee = '${role}'::regrole
       GROUP BY a.privilege_type
       ORDER BY 1`,
    )
  ).map((r) => r.privilege);

const uid = (n: number) => `00000000-0000-0000-0000-${String(n).padStart(12, "0")}`;
const [FAN, ADMIN] = [uid(1), uid(2)];
/** Exécute une requête comme l'API, sous un rôle et un compte ; renvoie les lignes, ou le message de refus. */
async function call(role: Role, sql: string, user = ""): Promise<{ rows: Record<string, unknown>[]; error: string | null }> {
  await pg.exec(`SET test.uid = '${user}'; SET ROLE ${role}`);
  try {
    return { rows: await pg.query(sql), error: null };
  } catch (error) {
    return { rows: [], error: (error as Error).message };
  } finally {
    await pg.exec("RESET ROLE; RESET test.uid");
  }
}
async function accepted(label: string, user: string, sql: string) {
  const { rows, error } = await call("authenticated", `${sql} RETURNING *`, user);
  check(label, error === null && rows.length > 0, error ?? `${rows.length} ligne(s)`);
}
/** Refusé par un droit manquant (« permission denied ») ou par une règle RLS (erreur, ou aucune ligne touchée). */
async function refused(label: string, role: Role, user: string, sql: string) {
  const { rows, error } = await call(role, `${sql} RETURNING *`, user);
  check(label, rows.length === 0 && (error === null || /permission denied|row-level security/.test(error)), error ?? `${rows.length} ligne(s)`);
}

// --- Avant : données d'essai et défauts d'origine ---------------------------------------------------
await pg.exec(`
  INSERT INTO auth.users (id, email) VALUES ('${FAN}', 'fan@test'), ('${ADMIN}', 'admin@test');
  UPDATE profiles SET role = 'admin' WHERE id = '${ADMIN}';
  INSERT INTO clubs (name) VALUES ('Olympique de Marseille'), ('Stade Brestois');
  INSERT INTO matches (home_team_id, away_team_id, competition, date) VALUES
    (2, 1, 'ligue1', now() + interval '1 day'), (1, 2, 'ligue1', now() - interval '3 hours');
  INSERT INTO rooms (name, slug) VALUES ('Virage', 'virage-test');
`);
const [{ id: ROOM }] = await pg.query<{ id: number }>("SELECT id FROM rooms WHERE slug = 'virage-test'");
await upsertSimulationParams(pg.db, "ligue1", { version: 1 });
const PINNED = `INSERT INTO messages (room_id, user_id, content, is_pinned) VALUES (${ROOM}, '${FAN}', 'À la une', true)`;
check("défaut reproduit : un visiteur a le droit TRUNCATE", (await privileges("messages", "anon")).includes("TRUNCATE"));
check("défaut reproduit : un supporter épingle son propre message", (await call("authenticated", PINNED, FAN)).error === null);
await pg.exec("DELETE FROM messages");

for (const sql of readMigrations({ from: MIGRATION })) await pg.exec(sql);

// --- Droits accordés, sur toutes les tables ------------------------------------------------------------
const tables = await pg.query<{ name: string; rls: boolean }>(
  "SELECT relname AS name, relrowsecurity AS rls FROM pg_class WHERE relnamespace = 'public'::regnamespace AND relkind IN ('r', 'p') ORDER BY 1",
);
check("toutes les tables déclarées existent", PUBLIC_READ.every((name) => tables.some((t) => t.name === name)));
for (const { name, rls } of tables) {
  check(`${name} : RLS activé`, rls);
  for (const role of PUBLIC_ROLES) {
    const granted = await privileges(name, role);
    const expected = [
      ...(PUBLIC_READ.includes(name) ? ["SELECT"] : []),
      ...(role === "authenticated" ? (WRITES[name] ?? []) : []),
    ].sort();
    check(`${name} : droits de ${role}`, granted.join() === expected.join(), granted.join(", ") || "aucun");
    const reading = await call(role, `SELECT * FROM ${name}`, FAN);
    check(`${name} : ${PUBLIC_READ.includes(name) ? "lisible" : "illisible"} par ${role}`, (reading.error === null) === PUBLIC_READ.includes(name), reading.error ?? "");
    const { error } = await call(role, `TRUNCATE ${name} CASCADE`, FAN);
    check(`${name} : TRUNCATE refusé à ${role}`, error?.includes("permission denied") === true, error ?? "accepté");
  }
}

// --- Classements et moyennes ---------------------------------------------------------------------------
for (const role of PUBLIC_ROLES) {
  const errors: string[] = [];
  for (const fn of ["prediction_distribution(2)", "prediction_leaderboard('2026-07-01')", "player_rating_summary(2)", "motm_summary(2)", "player_season_ratings('2026-07-01')"]) {
    const { error } = await call(role, `SELECT * FROM ${fn}`);
    if (error) errors.push(error);
  }
  check(`${role} lit les classements et les moyennes`, errors.length === 0, errors.join(" ; "));
}

// --- Supporter connecté : mêmes écritures que le site --------------------------------------------------
const score = (home: number, away: number) =>
  `INSERT INTO predictions (match_id, user_id, home_score, away_score) VALUES (1, '${FAN}', ${home}, ${away})
   ON CONFLICT (match_id, user_id) DO UPDATE SET match_id = excluded.match_id, user_id = excluded.user_id, home_score = excluded.home_score, away_score = excluded.away_score`;
const rating = (value: number) =>
  `INSERT INTO player_ratings (match_id, user_id, player_key, player_name, rating) VALUES (2, '${FAN}', 'p1', 'Joueur', ${value})
   ON CONFLICT (match_id, user_id, player_key) DO UPDATE SET rating = excluded.rating, updated_at = now()`;
const motm = (key: string) =>
  `INSERT INTO motm_votes (match_id, user_id, player_key, player_name) VALUES (2, '${FAN}', '${key}', 'Joueur')
   ON CONFLICT (match_id, user_id) DO UPDATE SET player_key = excluded.player_key, updated_at = now()`;
await accepted("prono posé", FAN, score(0, 2));
await accepted("prono modifié", FAN, score(1, 2));
await accepted("note posée", FAN, rating(7));
await accepted("note modifiée", FAN, rating(7.5));
await accepted("note retirée", FAN, "DELETE FROM player_ratings");
await accepted("homme du match choisi", FAN, motm("p1"));
await accepted("homme du match changé", FAN, motm("p2"));
await accepted("homme du match retiré", FAN, "DELETE FROM motm_votes");

const message = (content: string, parent: string) =>
  `INSERT INTO messages (room_id, user_id, content, parent_id) VALUES (${ROOM}, '${FAN}', '${content}', ${parent})`;
await accepted("message publié", FAN, message("Allez l''OM", "NULL"));
const [{ id: MESSAGE }] = await pg.query<{ id: number }>("SELECT id FROM messages");
await accepted("réponse publiée", FAN, message("Oui", String(MESSAGE)));
await accepted("réaction posée", FAN, `INSERT INTO message_reactions (message_id, user_id, emoji) VALUES (${MESSAGE}, '${FAN}', '🔥')`);
await accepted("réaction changée", FAN, "UPDATE message_reactions SET emoji = '👏'");
await accepted("réaction retirée", FAN, "DELETE FROM message_reactions");
await accepted("j'aime posé", FAN, `INSERT INTO message_likes (message_id, user_id) VALUES (${MESSAGE}, '${FAN}')`);
await accepted("j'aime retiré", FAN, "DELETE FROM message_likes");

// --- Administrateur : salons, sondages, débats, modération ---------------------------------------------
await accepted("admin : salon créé", ADMIN, "INSERT INTO rooms (name, slug, description, is_active) VALUES ('Tribune', 'tribune-test', NULL, true)");
await accepted("admin : salon modifié", ADMIN, "UPDATE rooms SET is_active = false WHERE slug = 'tribune-test'");
await accepted("admin : salon supprimé", ADMIN, "DELETE FROM rooms WHERE slug = 'tribune-test'");
await accepted("admin : sondage créé", ADMIN, `INSERT INTO polls (room_id, question, is_active, closes_at) VALUES (${ROOM}, 'Qui marque ?', true, NULL)`);
const [{ id: POLL }] = await pg.query<{ id: number }>("SELECT id FROM polls");
await accepted("admin : choix du sondage ajoutés", ADMIN, `INSERT INTO poll_options (poll_id, label, vote_count) VALUES (${POLL}, 'Gouiri', 0)`);
await accepted("supporter : vote au sondage", FAN, `INSERT INTO votes (poll_id, option_id, user_id) SELECT poll_id, id, '${FAN}' FROM poll_options`);
check("le vote est compté", (await pg.query<{ n: number }>("SELECT vote_count AS n FROM poll_options"))[0].n === 1);
await accepted("admin : sondage clos", ADMIN, "UPDATE polls SET is_active = false, closes_at = now()");
await accepted("admin : sondage supprimé, votes compris", ADMIN, "DELETE FROM polls");
await accepted("admin : débat ouvert", ADMIN, `INSERT INTO debates (room_id, question, is_active) VALUES (${ROOM}, 'Quel onze ?', true)`);
await accepted("supporter : réponse au débat", FAN, `INSERT INTO debate_posts (debate_id, user_id, content, parent_id) SELECT id, '${FAN}', 'Le même', NULL FROM debates`);
await accepted("admin : débat clos", ADMIN, "UPDATE debates SET is_active = false");
await accepted("admin : message épinglé", ADMIN, `UPDATE messages SET is_pinned = true WHERE id = ${MESSAGE}`);
await refused("admin : ne réécrit pas le message d'un autre", "authenticated", ADMIN, "UPDATE messages SET content = 'Modifié'");
await accepted("admin : message supprimé, réponses comprises", ADMIN, `DELETE FROM messages WHERE id = ${MESSAGE}`);

// --- Ce qui doit rester interdit ------------------------------------------------------------------------
await refused("supporter : n'épingle plus son propre message", "authenticated", FAN, PINNED);
await refused("supporter : ne crée pas de salon", "authenticated", FAN, "INSERT INTO rooms (name, slug) VALUES ('Pirate', 'pirate')");
await refused("supporter : ne se nomme pas administrateur", "authenticated", FAN, "UPDATE profiles SET role = 'admin'");
await refused("supporter : ne gonfle pas un sondage", "authenticated", FAN, "UPDATE poll_options SET vote_count = 99");
await refused("visiteur : ne publie pas de message", "anon", "", message("Bonjour", "NULL"));
await refused("visiteur : ne pose pas de prono", "anon", "", score(0, 0));

// --- Rôle propriétaire et prochaines tables ----------------------------------------------------------------
await upsertSimulationParams(pg.db, "ligue1", { version: 2 });
check("la synchro écrit et relit toujours", JSON.stringify(await getSimulationParams(pg.db, "ligue1")) === '{"version":2}');
await upsertMatchCustomization(pg.db, 1, { customEditorial: { headline: "Test" } });
check("le staff corrige toujours une fiche de match", (await pg.query("SELECT 1 FROM match_customizations")).length === 1);
await pg.exec(`INSERT INTO auth.users (id, email) VALUES ('${uid(3)}', 'nouveau@test')`);
check("un profil est toujours créé à l'inscription", (await pg.query(`SELECT 1 FROM profiles WHERE id = '${uid(3)}'`)).length === 1);

await pg.exec("CREATE TABLE future_table (id SERIAL PRIMARY KEY)");
for (const role of PUBLIC_ROLES) {
  const granted = [...(await privileges("future_table", role)), ...(await privileges("future_table_id_seq", role))];
  check(`prochaine table : aucun droit d'office pour ${role}`, granted.length === 0, granted.join(", ") || "aucun");
}
check("prochaine table : service_role garde les siens", (await privileges("future_table", "service_role")).includes("INSERT"));

console.log(failures === 0 ? "\nTous les contrôles passent." : `\n${failures} contrôle(s) en échec.`);
process.exit(failures === 0 ? 0 : 1);
