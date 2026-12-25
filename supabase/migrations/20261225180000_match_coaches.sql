-- Entraîneur de chaque équipe pour ce match. `clubs.coach` ne connaît que l'entraîneur du jour.
--
-- La synchro recopie ce nom tant que le match n'a pas commencé (`match_has_kicked_off`), puis n'y touche plus.
-- Les matchs déjà joués restent sans nom : rien n'est reconstitué.
-- À appliquer AVANT de fusionner le code qui lit ces colonnes. L'ancien code continue de fonctionner.

ALTER TABLE matches
  ADD COLUMN home_coach TEXT,
  ADD COLUMN away_coach TEXT;

COMMENT ON COLUMN matches.home_coach IS 'Entraîneur de l''équipe qui reçoit, figé au coup d''envoi. NULL : inconnu.';
COMMENT ON COLUMN matches.away_coach IS 'Entraîneur de l''équipe en déplacement, figé au coup d''envoi. NULL : inconnu.';
