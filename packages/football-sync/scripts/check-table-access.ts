/**
 * Contrôles des droits sur les tables que visiteurs et comptes connectés ne font que lire : la synchro et le site y
 * écrivent avec le rôle propriétaire.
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

/** Première des migrations qui retirent les droits accordés d'office. */
const MIGRATION = "20261225190000_simulation_params_read_only.sql";
const PUBLIC_ROLES = ["anon", "authenticated"] as const;
const READ_ONLY_TABLES = [
  "clubs", "players", "matches", "football_snapshots", "news_items", "simulation_params", "prediction_log", "season_projections",
];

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
check("avant la migration : le défaut est bien reproduit", (await privileges("simulation_params", "anon")).includes("TRUNCATE") && (await privileges("matches", "anon")).includes("TRUNCATE"));
for (const sql of readMigrations({ from: MIGRATION })) await pg.exec(sql);

for (const table of READ_ONLY_TABLES) {
  for (const role of PUBLIC_ROLES) {
    const granted = await privileges(table, role);
    check(`${table} : ${role} n'a que la lecture`, granted === "SELECT", granted);
    check(`${table} : ${role} peut lire`, (await refusal(role, `SELECT * FROM ${table}`)) === null);
    for (const sql of [`INSERT INTO ${table} DEFAULT VALUES`, `DELETE FROM ${table}`, `TRUNCATE ${table} CASCADE`]) {
      const message = await refusal(role, sql);
      check(`${table} : ${sql.split(" ")[0]} refusé à ${role}`, message?.includes("permission denied") === true, message ?? "accepté");
    }
  }
}

// Aucun droit, pas même la lecture : le site lit ces tables avec le rôle propriétaire.
for (const role of PUBLIC_ROLES) {
  const granted = await privileges("match_sheets", role);
  check(`match_sheets : ${role} n'a aucun droit`, granted === "", granted);
  const message = await refusal(role, "SELECT * FROM match_sheets");
  check(`match_sheets : lecture refusée à ${role}`, message?.includes("permission denied") === true, message ?? "acceptée");
}
const [sheets] = await pg.query<{ rls: boolean }>("SELECT relrowsecurity AS rls FROM pg_class WHERE oid = 'public.match_sheets'::regclass");
check("match_sheets : RLS active", sheets.rls);

await upsertSimulationParams(pg.db, "ligue1", { version: 2 });
check(
  "la synchro (rôle propriétaire) écrit et relit toujours",
  JSON.stringify(await getSimulationParams(pg.db, "ligue1")) === '{"version":2}',
);

console.log(failures === 0 ? "\nTous les contrôles passent." : `\n${failures} contrôle(s) en échec.`);
process.exit(failures === 0 ? 0 : 1);
