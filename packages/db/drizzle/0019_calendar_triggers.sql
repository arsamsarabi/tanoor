-- Hand-written: triggers keep meal_plan_changes in step with every write of a meal, in its transaction.
CREATE FUNCTION meal_plan_touch(p_owner text, p_household uuid, p_entry uuid, p_name text, p_deleted boolean) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  -- One writer per calendar until commit, so change numbers commit in order and a client never misses one
  -- that commits after a higher one it already synced past. CalDAV writes take the same lock.
  -- During a cascade the calendar's person or household is already gone: skip.
  IF p_household IS NOT NULL THEN
    IF NOT EXISTS (SELECT 1 FROM households WHERE id = p_household) THEN RETURN; END IF;
    PERFORM pg_advisory_xact_lock(hashtext('meals:household:' || p_household::text));
    INSERT INTO meal_plan_changes (household_id, entry_id, name, deleted)
    VALUES (p_household, p_entry, COALESCE(p_name, p_entry::text), p_deleted)
    ON CONFLICT (household_id, entry_id) WHERE household_id IS NOT NULL
    DO UPDATE SET seq = nextval('meal_plan_changes_seq_seq'), deleted = excluded.deleted;
  ELSE
    IF NOT EXISTS (SELECT 1 FROM users WHERE id = p_owner) THEN RETURN; END IF;
    PERFORM pg_advisory_xact_lock(hashtext('meals:user:' || p_owner));
    INSERT INTO meal_plan_changes (owner_user_id, entry_id, name, deleted)
    VALUES (p_owner, p_entry, COALESCE(p_name, p_entry::text), p_deleted)
    ON CONFLICT (owner_user_id, entry_id) WHERE owner_user_id IS NOT NULL
    DO UPDATE SET seq = nextval('meal_plan_changes_seq_seq'), deleted = excluded.deleted;
  END IF;
END $$;--> statement-breakpoint
CREATE FUNCTION meal_plan_entry_changed() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  moved_name text;
BEGIN
  IF TG_OP = 'DELETE' THEN
    PERFORM meal_plan_touch(OLD.owner_user_id, OLD.household_id, OLD.id, NULL, true);
    RETURN NULL;
  END IF;
  -- A meal moved to another plan leaves one calendar and joins the other, keeping its name.
  IF TG_OP = 'UPDATE' AND (OLD.owner_user_id, OLD.household_id) IS DISTINCT FROM (NEW.owner_user_id, NEW.household_id) THEN
    SELECT name INTO moved_name FROM meal_plan_changes
    WHERE entry_id = OLD.id AND (owner_user_id = OLD.owner_user_id OR household_id = OLD.household_id);
    PERFORM meal_plan_touch(OLD.owner_user_id, OLD.household_id, OLD.id, NULL, true);
    -- What one calendar's apps added (reminders, their own properties) does not follow it to other readers.
    UPDATE meal_plan_caldav SET extra = NULL WHERE entry_id = NEW.id;
  END IF;
  PERFORM meal_plan_touch(NEW.owner_user_id, NEW.household_id, NEW.id, moved_name, false);
  RETURN NULL;
END $$;--> statement-breakpoint
CREATE TRIGGER meal_plan_entries_changes AFTER INSERT OR DELETE ON meal_plan_entries FOR EACH ROW EXECUTE FUNCTION meal_plan_entry_changed();--> statement-breakpoint
CREATE TRIGGER meal_plan_entries_update AFTER UPDATE ON meal_plan_entries FOR EACH ROW WHEN (OLD IS DISTINCT FROM NEW) EXECUTE FUNCTION meal_plan_entry_changed();--> statement-breakpoint
-- A recipe's visibility decides whether an event carries its link.
CREATE FUNCTION meal_plan_recipe_changed() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  PERFORM meal_plan_touch(e.owner_user_id, e.household_id, e.id, NULL, false)
  FROM meal_plan_entries e WHERE e.recipe_id = NEW.id ORDER BY e.household_id, e.owner_user_id, e.id;
  RETURN NULL;
END $$;--> statement-breakpoint
CREATE TRIGGER meal_plan_recipe_visibility AFTER UPDATE OF visibility, hidden_at ON recipes FOR EACH ROW
  WHEN ((OLD.visibility, OLD.hidden_at) IS DISTINCT FROM (NEW.visibility, NEW.hidden_at))
  EXECUTE FUNCTION meal_plan_recipe_changed();--> statement-breakpoint
-- Every meal planned before this gets its first ETag.
INSERT INTO meal_plan_changes (owner_user_id, household_id, entry_id, name)
SELECT owner_user_id, household_id, id, id::text FROM meal_plan_entries e ORDER BY e.date_created, e.id;
