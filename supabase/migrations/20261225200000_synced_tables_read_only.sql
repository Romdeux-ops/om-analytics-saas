-- Données sportives et actualités : lecture seule pour les visiteurs et les comptes connectés.
--
-- Même correction que pour `simulation_params` : Supabase accorde d'office tous les droits sur une nouvelle table.
-- Aucune règle RLS n'autorise l'écriture ici, mais RLS ne s'applique pas à TRUNCATE. La synchro et le site écrivent
-- par DATABASE_URL, avec le rôle propriétaire des tables : ils ne sont pas concernés.

REVOKE ALL ON TABLE public.clubs, public.players, public.matches, public.football_snapshots, public.news_items
  FROM anon, authenticated;
GRANT SELECT ON TABLE public.clubs, public.players, public.matches, public.football_snapshots, public.news_items
  TO anon, authenticated;
