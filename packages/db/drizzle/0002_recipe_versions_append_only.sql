-- History is append-only. The one allowed update is ON DELETE SET NULL clearing editor_user_id
-- when the editor's account is deleted.
CREATE FUNCTION recipe_versions_no_update() RETURNS trigger AS $$
BEGIN
	IF NEW.editor_user_id IS NULL AND (to_jsonb(NEW) - 'editor_user_id') = (to_jsonb(OLD) - 'editor_user_id') THEN
		RETURN NEW;
	END IF;
	RAISE EXCEPTION 'recipe_versions rows cannot be updated' USING ERRCODE = 'restrict_violation';
END;
$$ LANGUAGE plpgsql;
--> statement-breakpoint
CREATE TRIGGER recipe_versions_no_update BEFORE UPDATE ON recipe_versions
	FOR EACH ROW EXECUTE FUNCTION recipe_versions_no_update();
