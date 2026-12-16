-- Identité fiable des matchs : compétition, identifiant de la source et report éventuel.
--
-- Avant cette migration, un match n'était reconnu que par (domicile, extérieur) et sa date n'était
-- jamais resynchronisée : les pronos et les notes s'ouvraient et se fermaient au mauvais moment.
-- À appliquer AVANT de déployer le code qui lit ces colonnes. L'ancien code continue de fonctionner.

ALTER TABLE matches
  ADD COLUMN competition TEXT,
  ADD COLUMN external_id TEXT,
  ADD COLUMN time_tbd BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN postponed BOOLEAN NOT NULL DEFAULT false;

COMMENT ON COLUMN matches.external_id IS 'Identifiant du match chez la source, préfixé (« football-data:… », « espn:… »). Posé par la synchro.';
COMMENT ON COLUMN matches.time_tbd IS 'Jour connu, heure de coup d''envoi pas encore fixée.';
COMMENT ON COLUMN matches.postponed IS 'Match reporté sans nouvelle date : les pronos restent ouverts, les notes fermées.';

-- Lignes existantes : seules la Ligue 1 et la phase de ligue d'Europa League 2026-2027 sont en base.
UPDATE matches m
SET competition = CASE
  WHEN EXISTS (
    SELECT 1 FROM clubs c
    WHERE c.id IN (m.home_team_id, m.away_team_id)
      AND c.name IN (
        'Bayer Leverkusen', 'Olympiacos FC', 'Beşiktaş JK', 'Celtic FC',
        'Celta de Vigo', 'RSC Anderlecht', 'SK Sturm Graz', 'PFC Levski Sofia'
      )
  ) THEN 'europa'
  ELSE 'ligue1'
END;

ALTER TABLE matches
  ALTER COLUMN competition SET NOT NULL,
  ADD CONSTRAINT matches_competition_check CHECK (competition IN ('ligue1', 'europa', 'coupe'));

-- Plusieurs NULL restent permis : un match sans identifiant est rattaché à la première synchro.
CREATE UNIQUE INDEX matches_external_id_key ON matches(external_id);

-- ---------------------------------------------------------------------------
-- Fenêtres de prono et de notation : un match reporté n'a pas commencé.
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION match_has_kicked_off(p_match_id INTEGER)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE((SELECT NOT postponed AND date <= now() FROM public.matches WHERE id = p_match_id), false);
$$;

CREATE OR REPLACE FUNCTION rating_window_open(p_match_id INTEGER)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE(
    (
      SELECT NOT postponed AND now() >= date + interval '2 hours' AND now() < date + interval '72 hours'
      FROM public.matches
      WHERE id = p_match_id
    ),
    false
  );
$$;
