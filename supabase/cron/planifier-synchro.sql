-- Déclenche la synchro football à l'heure, depuis Supabase (pg_cron + pg_net).
--
-- À exécuter à la main, une fois, dans l'éditeur SQL du projet EN LIGNE. Ce n'est pas une migration :
-- une base locale ou de test ne doit jamais lancer la synchro de production.
-- Mode d'emploi et création du jeton : docs/synchro-football.md.
--
-- Préalable : le jeton GitHub est dans Vault sous le nom « github_actions_token ».
-- Ne l'écris jamais dans ce fichier, le dépôt est public.
-- Relançable sans risque : un job du même nom est remplacé.

CREATE EXTENSION IF NOT EXISTS pg_cron;
CREATE EXTENSION IF NOT EXISTS pg_net WITH SCHEMA extensions;

-- Schéma non exposé par l'API : ni les visiteurs ni les comptes connectés ne peuvent lancer la synchro.
CREATE SCHEMA IF NOT EXISTS private;
REVOKE ALL ON SCHEMA private FROM PUBLIC;

CREATE OR REPLACE FUNCTION private.trigger_football_sync()
RETURNS BIGINT
LANGUAGE plpgsql
SET search_path = ''
AS $$
DECLARE
  token TEXT := (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'github_actions_token');
BEGIN
  IF token IS NULL THEN
    RAISE EXCEPTION 'Secret « github_actions_token » absent de Vault';
  END IF;

  RETURN net.http_post(
    url := 'https://api.github.com/repos/Romdeux-ops/om-analytics-saas/actions/workflows/sync-football.yml/dispatches',
    body := '{"ref": "main"}'::jsonb,
    headers := jsonb_build_object(
      'Authorization', 'Bearer ' || token,
      'Accept', 'application/vnd.github+json',
      'Content-Type', 'application/json',
      'User-Agent', 'supabase-cron'
    ),
    timeout_milliseconds := 10000
  );
END;
$$;

REVOKE ALL ON FUNCTION private.trigger_football_sync() FROM PUBLIC;

-- Horaires en UTC, comme ceux de .github/workflows/sync-football.yml (qui reste le filet de secours).
SELECT cron.schedule('football-sync-matchs', '*/30 12-23 * * *', 'SELECT private.trigger_football_sync()');
SELECT cron.schedule('football-sync-matin', '0 6-11 * * *', 'SELECT private.trigger_football_sync()');

-- L'historique des jobs n'est pas purgé tout seul.
SELECT cron.schedule(
  'cron-historique-purge',
  '0 3 * * 0',
  $$DELETE FROM cron.job_run_details WHERE end_time < now() - interval '14 days'$$
);
