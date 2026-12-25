/**
 * Contrôles des droits sur les tables que seule la synchro écrit : lecture pour tous, écriture pour elle seule.
 * Usage : `bun run db:check-access`. Toutes les migrations sont rejouées sur une base embarquée (PGlite), avec les
 * droits que Supabase accorde d'office aux nouvelles tables.
 */
import { getSimulationParams, upsertSimulationParams } from "@om/db";
import { createSupabaseTestDb, readMigrations } from "@om/db/testing";

let failures = 0;
function check(label: string, ok: boolean, detail = "") {
  if (!ok) failures += 1;
  console.log(`${ok ? "✓" : "✗"} ${label}${detail ? ` — ${detail}` : ""}`);
}

const MIGRATION = "20261225190000_simulation_params_read_only.sql";
const PUBLIC_ROLES = ["anon", "authenticated"] as const;
const READ_ONLY_TABLES = ["simulation_params", "prediction_log", "season_projections"];

const pg = await createSupabaseTestDb(MIGRATION);
const privileges = async (table: string, role: string) =>
  (
    await pg.query<{ privilege: string }>(
      `SELECT a.privilege_type AS privilege FROM pg_class c, aclexplode(c.relacl) a
       WHERE c.oid = 'public.${table}'::regclass AND a.grantee = '${role}'::regrole ORDER BY 1`,
    )
  )
    .map((r) => r.privilege)
    .join();
/** Exécute une requête sous un rôle de l'API ; renvoie le message de refus, ou null si elle passe. */
async function refusal(role: string, sql: string): Promise<string | null> {
  await pg.exec(`SET ROLE ${role}`);
  try {
    await pg.exec(sql);
    return null;
  } catch (error) {
    return (error as Error).message;
  } finally {
    await pg.exec("RESET ROLE");
  }
}

await upsertSimulationParams(pg.db, "ligue1", { version: 1 });
check("avant la migration : le défaut est bien reproduit", (await privileges("simulation_params", "anon")).includes("TRUNCATE"));
for (const sql of readMigrations({ from: MIGRATION })) await pg.exec(sql);

for (const table of READ_ONLY_TABLES) {
  for (const role of PUBLIC_ROLES) {
    const granted = await privileges(table, role);
    check(`${table} : ${role} n'a que la lecture`, granted === "SELECT", granted);
  }
}

for (const role of PUBLIC_ROLES) {
  check(`${role} lit simulation_params`, (await refusal(role, "DO $$ BEGIN ASSERT (SELECT count(*) FROM simulation_params) = 1; END $$")) === null);
  for (const sql of [
    "INSERT INTO simulation_params (key, params) VALUES ('x', '{}')",
    "UPDATE simulation_params SET params = '{}'",
    "DELETE FROM simulation_params",
    "TRUNCATE simulation_params",
  ]) {
    const message = await refusal(role, sql);
    check(`${role} : ${sql.split(" ")[0]} refusé`, message?.includes("permission denied") === true, message ?? "accepté");
  }
}

await upsertSimulationParams(pg.db, "ligue1", { version: 2 });
check(
  "la synchro (rôle propriétaire) écrit et relit toujours",
  JSON.stringify(await getSimulationParams(pg.db, "ligue1")) === '{"version":2}',
);

console.log(failures === 0 ? "\nTous les contrôles passent." : `\n${failures} contrôle(s) en échec.`);
process.exit(failures === 0 ? 0 : 1);
