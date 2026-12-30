ALTER TABLE "orders" ADD COLUMN "device_id" integer;--> statement-breakpoint
ALTER TABLE "orders" ADD COLUMN "client_revision" integer;--> statement-breakpoint
ALTER TABLE "orders" ADD COLUMN "device_totals" jsonb;--> statement-breakpoint
ALTER TABLE "orders" ADD CONSTRAINT "orders_device_id_pos_devices_id_fk" FOREIGN KEY ("device_id") REFERENCES "public"."pos_devices"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "orders_device_id_idx" ON "orders" USING btree ("device_id");