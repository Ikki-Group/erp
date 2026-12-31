ALTER TABLE "orders" ADD COLUMN "tax_rate" numeric(5, 2);--> statement-breakpoint
-- Tablet orders already sold keep the current company rate, the best record left.
UPDATE "orders" SET "tax_rate" = COALESCE((SELECT "tax_rate" FROM "company_settings" LIMIT 1), 0)
WHERE "device_id" IS NOT NULL;
