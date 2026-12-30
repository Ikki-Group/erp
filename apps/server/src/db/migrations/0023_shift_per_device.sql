DROP INDEX "cashier_shifts_user_location_open_uniq";--> statement-breakpoint
ALTER TABLE "cashier_shifts" ADD COLUMN "device_id" integer;--> statement-breakpoint
ALTER TABLE "cashier_shifts" ADD COLUMN "client_id" uuid;--> statement-breakpoint
ALTER TABLE "orders" ADD COLUMN "client_id" uuid;--> statement-breakpoint
ALTER TABLE "cashier_shifts" ADD CONSTRAINT "cashier_shifts_device_id_pos_devices_id_fk" FOREIGN KEY ("device_id") REFERENCES "public"."pos_devices"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "cashier_shifts_user_location_web_open_uniq" ON "cashier_shifts" USING btree ("user_id","location_id") WHERE "cashier_shifts"."closed_at" IS NULL AND "cashier_shifts"."device_id" IS NULL;--> statement-breakpoint
CREATE UNIQUE INDEX "cashier_shifts_user_location_device_open_uniq" ON "cashier_shifts" USING btree ("user_id","location_id","device_id") WHERE "cashier_shifts"."closed_at" IS NULL AND "cashier_shifts"."device_id" IS NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX "cashier_shifts_client_id_uniq" ON "cashier_shifts" USING btree ("client_id");--> statement-breakpoint
CREATE UNIQUE INDEX "orders_client_id_uniq" ON "orders" USING btree ("client_id");