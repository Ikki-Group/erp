-- Data migration: grant item.availability to the system roles that the seed grants it to.
UPDATE "roles" SET "permissions" = "permissions" || '["item.availability"]'::jsonb, "updated_at" = now() WHERE "is_system" = true AND "code" IN ('owner', 'manager', 'cashier') AND jsonb_typeof("permissions") = 'array' AND NOT ("permissions" ? 'item.availability');
