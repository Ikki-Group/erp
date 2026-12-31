ALTER TABLE "orders" ADD COLUMN "flags" text[] DEFAULT '{}'::text[] NOT NULL;--> statement-breakpoint
ALTER TABLE "orders" ADD COLUMN "flags_reviewed_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "orders" ADD COLUMN "flags_reviewed_by" integer;--> statement-breakpoint
ALTER TABLE "orders" ADD CONSTRAINT "orders_flags_reviewed_by_users_id_fk" FOREIGN KEY ("flags_reviewed_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "orders_flags_unreviewed_idx" ON "orders" USING btree ("location_id","ordered_at") WHERE cardinality("orders"."flags") > 0 AND "orders"."flags_reviewed_at" IS NULL;