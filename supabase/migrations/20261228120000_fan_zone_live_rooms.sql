-- Fan Zone : les salons, sondages et débats passent en direct.
--
-- `changed_at` avance quand un salon, l'un de ses sondages ou l'un de ses débats est créé, modifié, clos ou supprimé.
-- Le navigateur reçoit ce signal et relit le salon avec ses propres droits. `polls` et `debates` ne sont pas diffusées :
-- une ligne close devient illisible pour un visiteur (RLS), qui n'apprendrait donc jamais la fermeture.
--
-- Aucun droit ni aucune règle RLS ne change. Un salon inactif reste inconnu des visiteurs, et seul un administrateur
-- peut écrire dans ces tables, donc déclencher le signal.

ALTER TABLE rooms ADD COLUMN changed_at TIMESTAMPTZ NOT NULL DEFAULT now();

CREATE FUNCTION touch_room()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  target INTEGER;
BEGIN
  IF TG_TABLE_NAME = 'poll_options' THEN
    SELECT room_id INTO target FROM polls WHERE id = NEW.poll_id;
  ELSE
    target := COALESCE(NEW.room_id, OLD.room_id);
  END IF;
  UPDATE rooms SET changed_at = clock_timestamp() WHERE id = target;
  RETURN NULL;
END;
$$;

-- Un sondage n'est complet qu'avec ses choix, ajoutés après lui : c'est leur ajout qui annonce sa création.
-- Les votes modifient `poll_options`, déjà diffusée : ils ne passent pas par ici.
CREATE TRIGGER poll_options_touch_room AFTER INSERT ON poll_options
  FOR EACH ROW EXECUTE FUNCTION touch_room();
CREATE TRIGGER polls_touch_room AFTER UPDATE OR DELETE ON polls
  FOR EACH ROW EXECUTE FUNCTION touch_room();
CREATE TRIGGER debates_touch_room AFTER INSERT OR UPDATE OR DELETE ON debates
  FOR EACH ROW EXECUTE FUNCTION touch_room();

ALTER PUBLICATION supabase_realtime ADD TABLE rooms;
