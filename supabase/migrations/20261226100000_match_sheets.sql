-- Feuilles de match archivées : qui était titulaire, sur le banc, combien de temps chacun a joué, ses buts.
--
-- Sert à savoir, pour chaque match, quelle part des minutes et des buts PRÉCÉDENTS de l'équipe manquait sur la feuille.
-- Ces parts ne sont pas stockées : elles se recalculent depuis ces lignes (`absencesFrom`, packages/db/src/match-sheet.ts).
-- La feuille ne dit pas pourquoi un joueur manque : aucune colonne « blessé » ou « suspendu » ici.
-- Nouvelle table seulement : l'ancien code continue de fonctionner. À appliquer AVANT de fusionner le code.

CREATE TABLE match_sheets (
  -- Identifiant du match chez la source (« espn:… »).
  source_id TEXT NOT NULL,
  side TEXT NOT NULL CHECK (side IN ('home', 'away')),
  -- Code de la saison : « 2627 » = 2026-2027.
  season TEXT NOT NULL,
  kickoff TIMESTAMPTZ NOT NULL,
  team TEXT NOT NULL,
  opponent TEXT NOT NULL,
  formation TEXT NOT NULL,
  -- Titulaires et banc : [{"id", "name", "starter", "minutes", "goals"}, …].
  players JSONB NOT NULL CHECK (jsonb_typeof(players) = 'array' AND jsonb_array_length(players) >= 11),
  archived_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  -- Une feuille par équipe et par match : relancer l'archivage n'ajoute rien.
  PRIMARY KEY (source_id, side)
);

-- Aucun accès par l'API publique, même en lecture : le site et l'archivage passent par DATABASE_URL (rôle propriétaire).
-- RLS sans aucune règle : tout serait refusé même si un droit était rendu par erreur.
ALTER TABLE match_sheets ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.match_sheets FROM anon, authenticated;
