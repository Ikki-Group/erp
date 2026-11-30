CREATE TYPE "public"."movement_reference_type" AS ENUM('order', 'opname', 'receiving', 'production_order', 'transfer_request');--> statement-breakpoint
CREATE TYPE "public"."movement_type" AS ENUM('purchase_receipt', 'transfer_in', 'transfer_out', 'production_in', 'production_out', 'sales', 'adjustment_in', 'adjustment_out', 'return_in');--> statement-breakpoint
-- Hand-added: the partial index predicate references the enum type, so drop it around the type swap.
DROP INDEX "stock_opnames_location_active_uniq";--> statement-breakpoint
ALTER TABLE "stock_opnames" ALTER COLUMN "status" SET DATA TYPE text;--> statement-breakpoint
ALTER TABLE "stock_opnames" ALTER COLUMN "status" SET DEFAULT 'draft'::text;--> statement-breakpoint
DROP TYPE "public"."opname_status";--> statement-breakpoint
CREATE TYPE "public"."opname_status" AS ENUM('draft', 'completed');--> statement-breakpoint
ALTER TABLE "stock_opnames" ALTER COLUMN "status" SET DEFAULT 'draft'::"public"."opname_status";--> statement-breakpoint
ALTER TABLE "stock_opnames" ALTER COLUMN "status" SET DATA TYPE "public"."opname_status" USING "status"::"public"."opname_status";--> statement-breakpoint
CREATE UNIQUE INDEX "stock_opnames_location_active_uniq" ON "stock_opnames" USING btree ("location_id") WHERE "stock_opnames"."status" = 'draft';--> statement-breakpoint
-- Hand-added: old seed rows used a type no code writes; order deductions are 'sales'.
UPDATE "stock_movements" SET "type" = 'sales' WHERE "type" = 'order_deduction';--> statement-breakpoint
ALTER TABLE "stock_movements" ALTER COLUMN "type" SET DATA TYPE "public"."movement_type" USING "type"::"public"."movement_type";--> statement-breakpoint
ALTER TABLE "stock_movements" ALTER COLUMN "reference_type" SET DATA TYPE "public"."movement_reference_type" USING "reference_type"::"public"."movement_reference_type";--> statement-breakpoint
ALTER TABLE "orders" DROP COLUMN "billing_mode";--> statement-breakpoint
ALTER TABLE "orders" DROP COLUMN "customer_id";--> statement-breakpoint
ALTER TABLE "vouchers" ADD CONSTRAINT "vouchers_usage_within_limit_chk" CHECK ("vouchers"."usage_limit" IS NULL OR "vouchers"."usage_count" <= "vouchers"."usage_limit");