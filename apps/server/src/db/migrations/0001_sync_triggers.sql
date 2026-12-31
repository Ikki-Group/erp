-- Pull change tracking (ADR-0023 §3). Every row of a pull delta table carries the id of the
-- transaction that last wrote it; deletes leave a tombstone. Triggers, so every writer is covered.
-- Trigger argument = how a row finds its Store: 'location' (own location_id), 'modifier_group'
-- and 'menu_item' (the parent's location_id), 'company' (company-wide, no Store).
ALTER TABLE "menu_categories" ADD COLUMN "sync_xid" xid8 DEFAULT pg_current_xact_id() NOT NULL;--> statement-breakpoint
ALTER TABLE "menu_items" ADD COLUMN "sync_xid" xid8 DEFAULT pg_current_xact_id() NOT NULL;--> statement-breakpoint
ALTER TABLE "modifier_groups" ADD COLUMN "sync_xid" xid8 DEFAULT pg_current_xact_id() NOT NULL;--> statement-breakpoint
ALTER TABLE "modifier_options" ADD COLUMN "sync_xid" xid8 DEFAULT pg_current_xact_id() NOT NULL;--> statement-breakpoint
ALTER TABLE "menu_item_modifiers" ADD COLUMN "sync_xid" xid8 DEFAULT pg_current_xact_id() NOT NULL;--> statement-breakpoint
ALTER TABLE "tables" ADD COLUMN "sync_xid" xid8 DEFAULT pg_current_xact_id() NOT NULL;--> statement-breakpoint
ALTER TABLE "vouchers" ADD COLUMN "sync_xid" xid8 DEFAULT pg_current_xact_id() NOT NULL;--> statement-breakpoint
CREATE INDEX "menu_categories_location_sync_xid_idx" ON "menu_categories" USING btree ("location_id","sync_xid");--> statement-breakpoint
CREATE INDEX "menu_items_location_sync_xid_idx" ON "menu_items" USING btree ("location_id","sync_xid");--> statement-breakpoint
CREATE INDEX "modifier_groups_location_sync_xid_idx" ON "modifier_groups" USING btree ("location_id","sync_xid");--> statement-breakpoint
CREATE INDEX "modifier_options_sync_xid_idx" ON "modifier_options" USING btree ("sync_xid");--> statement-breakpoint
CREATE INDEX "menu_item_modifiers_sync_xid_idx" ON "menu_item_modifiers" USING btree ("sync_xid");--> statement-breakpoint
CREATE INDEX "tables_location_sync_xid_idx" ON "tables" USING btree ("location_id","sync_xid");--> statement-breakpoint
CREATE INDEX "vouchers_sync_xid_idx" ON "vouchers" USING btree ("sync_xid");--> statement-breakpoint
CREATE FUNCTION "sync_touch"() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
	NEW.sync_xid := pg_current_xact_id();
	-- A row moved to another Store is gone for the old Store's devices.
	IF TG_OP = 'UPDATE' AND TG_ARGV[0] = 'location'
		AND to_jsonb(OLD) ->> 'location_id' IS DISTINCT FROM to_jsonb(NEW) ->> 'location_id' THEN
		INSERT INTO sync_tombstones (entity, entity_id, location_id)
		VALUES (TG_TABLE_NAME, (to_jsonb(OLD) ->> 'id')::integer, (to_jsonb(OLD) ->> 'location_id')::integer);
	END IF;
	RETURN NEW;
END
$$;--> statement-breakpoint
CREATE FUNCTION "sync_tombstone"() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
	old_row jsonb := to_jsonb(OLD);
	store_id integer;
BEGIN
	CASE TG_ARGV[0]
		WHEN 'company' THEN
			store_id := NULL;
		WHEN 'location' THEN
			store_id := (old_row ->> 'location_id')::integer;
		WHEN 'modifier_group' THEN
			SELECT location_id INTO store_id FROM modifier_groups WHERE id = (old_row ->> 'group_id')::integer;
		WHEN 'menu_item' THEN
			SELECT location_id INTO store_id FROM menu_items WHERE id = (old_row ->> 'menu_item_id')::integer;
	END CASE;
	-- A child deleted by its parent's cascade has no parent left to scope it. The parent's own
	-- tombstone covers it: the tablet deletes a parent's children with it.
	IF store_id IS NULL AND TG_ARGV[0] <> 'company' THEN
		RETURN NULL;
	END IF;
	INSERT INTO sync_tombstones (entity, entity_id, location_id)
	VALUES (TG_TABLE_NAME, (old_row ->> 'id')::integer, store_id);
	RETURN NULL;
END
$$;--> statement-breakpoint
CREATE TRIGGER "menu_categories_sync_touch" BEFORE INSERT OR UPDATE ON "menu_categories" FOR EACH ROW EXECUTE FUNCTION sync_touch('location');--> statement-breakpoint
CREATE TRIGGER "menu_categories_sync_tombstone" AFTER DELETE ON "menu_categories" FOR EACH ROW EXECUTE FUNCTION sync_tombstone('location');--> statement-breakpoint
CREATE TRIGGER "menu_items_sync_touch" BEFORE INSERT OR UPDATE ON "menu_items" FOR EACH ROW EXECUTE FUNCTION sync_touch('location');--> statement-breakpoint
CREATE TRIGGER "menu_items_sync_tombstone" AFTER DELETE ON "menu_items" FOR EACH ROW EXECUTE FUNCTION sync_tombstone('location');--> statement-breakpoint
CREATE TRIGGER "modifier_groups_sync_touch" BEFORE INSERT OR UPDATE ON "modifier_groups" FOR EACH ROW EXECUTE FUNCTION sync_touch('location');--> statement-breakpoint
CREATE TRIGGER "modifier_groups_sync_tombstone" AFTER DELETE ON "modifier_groups" FOR EACH ROW EXECUTE FUNCTION sync_tombstone('location');--> statement-breakpoint
CREATE TRIGGER "modifier_options_sync_touch" BEFORE INSERT OR UPDATE ON "modifier_options" FOR EACH ROW EXECUTE FUNCTION sync_touch('modifier_group');--> statement-breakpoint
CREATE TRIGGER "modifier_options_sync_tombstone" AFTER DELETE ON "modifier_options" FOR EACH ROW EXECUTE FUNCTION sync_tombstone('modifier_group');--> statement-breakpoint
CREATE TRIGGER "menu_item_modifiers_sync_touch" BEFORE INSERT OR UPDATE ON "menu_item_modifiers" FOR EACH ROW EXECUTE FUNCTION sync_touch('menu_item');--> statement-breakpoint
CREATE TRIGGER "menu_item_modifiers_sync_tombstone" AFTER DELETE ON "menu_item_modifiers" FOR EACH ROW EXECUTE FUNCTION sync_tombstone('menu_item');--> statement-breakpoint
CREATE TRIGGER "tables_sync_touch" BEFORE INSERT OR UPDATE ON "tables" FOR EACH ROW EXECUTE FUNCTION sync_touch('location');--> statement-breakpoint
CREATE TRIGGER "tables_sync_tombstone" AFTER DELETE ON "tables" FOR EACH ROW EXECUTE FUNCTION sync_tombstone('location');--> statement-breakpoint
CREATE TRIGGER "vouchers_sync_touch" BEFORE INSERT OR UPDATE ON "vouchers" FOR EACH ROW EXECUTE FUNCTION sync_touch('company');--> statement-breakpoint
CREATE TRIGGER "vouchers_sync_tombstone" AFTER DELETE ON "vouchers" FOR EACH ROW EXECUTE FUNCTION sync_tombstone('company');
