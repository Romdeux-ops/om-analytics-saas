/**
 * Base Postgres embarquée (PGlite, en mémoire) pour les scripts de contrôle.
 * Permet d'exécuter les vraies migrations SQL, déclencheurs compris, sans toucher une base réelle.
 * Ne jamais importer depuis le code de production.
 */
import { readdirSync, readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import type { Db } from "./client";
import * as schema from "./schema";

export interface TestDb {
  /** Même interface que la base de production pour les requêtes du paquet. */
  db: Db;
  /** Accès SQL brut, pour tenter ce que le paquet n'offre pas (UPDATE, DELETE…). */
  exec: (sql: string) => Promise<void>;
  query: <T>(sql: string) => Promise<T[]>;
}

export async function createTestDb(migrations: readonly string[]): Promise<TestDb> {
  const pg = new PGlite();
  // Rôles Supabase référencés par les migrations (GRANT / REVOKE).
  await pg.exec("CREATE ROLE anon; CREATE ROLE authenticated;");
  for (const sql of migrations) await pg.exec(sql);
  return {
    db: drizzle(pg, { schema }) as unknown as Db,
    exec: async (sql) => {
      await pg.exec(sql);
    },
    query: async <T>(sql: string) => (await pg.query<T>(sql)).rows,
  };
}

/**
 * Ce que Supabase fournit d'office et que les migrations supposent présent, droits par défaut compris :
 * toute nouvelle table est ouverte en écriture à `anon` et `authenticated` (constaté sur Supabase local).
 */
const SUPABASE_STUB = `
  CREATE ROLE service_role BYPASSRLS;
  CREATE SCHEMA auth;
  CREATE TABLE auth.users (id UUID PRIMARY KEY, email TEXT, raw_user_meta_data JSONB);
  CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS
    $$ SELECT NULLIF(current_setting('test.uid', true), '')::uuid $$;
  GRANT USAGE ON SCHEMA auth, public TO anon, authenticated, service_role;
  ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO anon, authenticated, service_role;
  ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON SEQUENCES TO anon, authenticated, service_role;
  CREATE PUBLICATION supabase_realtime;
`;
const MIGRATIONS_DIR = new URL("../../../supabase/migrations/", import.meta.url);

/** Contenu des migrations du dépôt, dans l'ordre, dont le nom est dans [from, before[. */
export function readMigrations({ from = "", before = "\uffff" }: { from?: string; before?: string } = {}): string[] {
  return readdirSync(MIGRATIONS_DIR)
    .filter((file) => file.endsWith(".sql") && file >= from && file < before)
    .sort()
    .map((file) => readFileSync(new URL(file, MIGRATIONS_DIR), "utf8"));
}

/** Base de test avec l'environnement Supabase et les vraies migrations : toutes, ou celles d'avant `before`. */
export function createSupabaseTestDb(before?: string): Promise<TestDb> {
  return createTestDb([SUPABASE_STUB, ...readMigrations({ before })]);
}
