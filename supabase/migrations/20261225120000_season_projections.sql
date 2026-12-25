-- « La course à l'Europe » : chaque projection de fin de saison de Ligue 1 publiée sur le site.
-- La variation affichée compare deux valeurs réellement publiées. Rien n'est donc modifié, supprimé ni
-- reconstitué après coup : l'heure d'écriture est imposée par la base.

CREATE TABLE season_projections (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  -- Code de la saison : « 2627 » = 2026-2027.
  season TEXT NOT NULL,
  -- Journée atteinte (plus grand nombre de matchs joués par un club).
  matchday INTEGER NOT NULL CHECK (matchday > 0),
  matches_played INTEGER NOT NULL CHECK (matches_played > 0),
  written_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
  -- Empreinte du classement dont la projection est tirée.
  standings_hash TEXT NOT NULL,
  -- Commit Git du code qui a fait le calcul.
  code_commit TEXT NOT NULL,
  -- Nombre de places visées (qualification directe en Ligue des champions).
  places INTEGER NOT NULL CHECK (places > 0),
  -- Probabilité de chaque club de finir dans ces places : {"Marseille": 0.66, …}.
  probabilities JSONB NOT NULL CHECK (jsonb_typeof(probabilities) = 'object')
);

CREATE INDEX season_projections_latest ON season_projections (season, id DESC);

CREATE FUNCTION season_projections_before_insert() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  NEW.written_at := clock_timestamp();
  RETURN NEW;
END;
$$;

CREATE TRIGGER season_projections_insert_guard BEFORE INSERT ON season_projections
  FOR EACH ROW EXECUTE FUNCTION season_projections_before_insert();

CREATE FUNCTION season_projections_immutable() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'season_projections est en écriture seule : % interdit', TG_OP
    USING ERRCODE = 'insufficient_privilege';
END;
$$;

CREATE TRIGGER season_projections_no_update BEFORE UPDATE ON season_projections
  FOR EACH ROW EXECUTE FUNCTION season_projections_immutable();
CREATE TRIGGER season_projections_no_delete BEFORE DELETE ON season_projections
  FOR EACH ROW EXECUTE FUNCTION season_projections_immutable();
CREATE TRIGGER season_projections_no_truncate BEFORE TRUNCATE ON season_projections
  FOR EACH STATEMENT EXECUTE FUNCTION season_projections_immutable();

ALTER TABLE season_projections ENABLE ROW LEVEL SECURITY;

CREATE POLICY "season_projections_public_read" ON season_projections FOR SELECT USING (true);

REVOKE ALL ON TABLE public.season_projections FROM anon, authenticated;
GRANT SELECT ON TABLE public.season_projections TO anon, authenticated;
