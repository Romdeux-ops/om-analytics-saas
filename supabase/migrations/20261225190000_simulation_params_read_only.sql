-- `simulation_params` : lecture seule pour les visiteurs et les comptes connectés.
--
-- Supabase accorde d'office tous les droits sur une nouvelle table. RLS bloquait déjà INSERT, UPDATE et DELETE
-- (aucune règle d'écriture), mais ne s'applique pas à TRUNCATE. La synchro et le site passent par DATABASE_URL,
-- avec le rôle propriétaire de la table : ils ne sont pas concernés.

REVOKE ALL ON TABLE public.simulation_params FROM anon, authenticated;
GRANT SELECT ON TABLE public.simulation_params TO anon, authenticated;
