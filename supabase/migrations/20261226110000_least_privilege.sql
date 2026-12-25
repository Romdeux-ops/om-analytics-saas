-- Droits des visiteurs (anon) et des comptes connectés (authenticated) réduits à ce que le site utilise.
--
-- Supabase accorde d'office tous les droits sur une nouvelle table. RLS filtre ensuite les lignes, mais ne s'applique
-- pas à TRUNCATE. Suite de 20261225190000 et 20261225200000, qui traitent les tables sans écriture publique.
-- Les écritures d'un administrateur passent par le rôle authenticated : RLS (`is_admin()`) les lui réserve.
-- La synchro, les déclencheurs SECURITY DEFINER et les suppressions en cascade ne sont pas concernés.

REVOKE ALL ON TABLE
  public.profiles, public.rooms, public.messages, public.message_reactions, public.message_likes,
  public.polls, public.poll_options, public.votes, public.debates, public.debate_posts,
  public.predictions, public.player_ratings, public.motm_votes, public.match_customizations
  FROM anon, authenticated;

GRANT SELECT ON TABLE
  public.profiles, public.rooms, public.messages, public.message_reactions, public.message_likes,
  public.polls, public.poll_options, public.votes, public.debates, public.debate_posts,
  public.predictions, public.player_ratings, public.motm_votes, public.match_customizations
  TO anon, authenticated;

-- Fan Zone. Par colonne pour les messages : sinon, un supporter peut publier un message déjà épinglé, et un
-- administrateur réécrire celui d'un autre.
GRANT INSERT (room_id, user_id, content, parent_id), UPDATE (is_pinned), DELETE ON TABLE public.messages TO authenticated;
GRANT INSERT, UPDATE, DELETE ON TABLE public.message_reactions TO authenticated;
GRANT INSERT, DELETE ON TABLE public.message_likes TO authenticated;
GRANT INSERT ON TABLE public.votes, public.debate_posts TO authenticated;
GRANT INSERT, UPDATE, DELETE ON TABLE public.rooms, public.polls TO authenticated;
GRANT INSERT ON TABLE public.poll_options TO authenticated;
GRANT INSERT, UPDATE ON TABLE public.debates TO authenticated;

-- Pronos, notes, homme du match.
GRANT INSERT, UPDATE ON TABLE public.predictions TO authenticated;
GRANT INSERT, UPDATE, DELETE ON TABLE public.player_ratings, public.motm_votes TO authenticated;

-- Compteurs d'identifiants : seulement ceux des tables où un compte connecté ajoute des lignes.
REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM anon, authenticated;
GRANT USAGE ON SEQUENCE
  public.rooms_id_seq, public.messages_id_seq, public.message_reactions_id_seq, public.polls_id_seq,
  public.poll_options_id_seq, public.votes_id_seq, public.debates_id_seq, public.debate_posts_id_seq,
  public.predictions_id_seq, public.player_ratings_id_seq
  TO authenticated;

-- Prochaines tables : plus aucun droit d'office. Chaque migration accorde elle-même ce que le site utilise.
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public REVOKE ALL ON TABLES FROM anon, authenticated;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public REVOKE ALL ON SEQUENCES FROM anon, authenticated;
