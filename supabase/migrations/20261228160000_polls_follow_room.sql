-- Fan Zone : les sondages d'un salon supprimé sont supprimés avec lui, comme ses messages et ses débats.
--
-- Ils restaient en base sans salon, donc introuvables sur le site. Un sondage appartient désormais toujours à un salon.
-- Aucune ligne n'est supprimée ici : s'il existait un sondage sans salon, la migration échouerait sans rien changer.

ALTER TABLE polls
  ALTER COLUMN room_id SET NOT NULL,
  DROP CONSTRAINT polls_room_id_fkey,
  ADD CONSTRAINT polls_room_id_fkey FOREIGN KEY (room_id) REFERENCES rooms(id) ON DELETE CASCADE;
