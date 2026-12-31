CREATE TYPE "public"."discount_type" AS ENUM('percent', 'fixed');--> statement-breakpoint
ALTER TABLE "vouchers" DROP CONSTRAINT "vouchers_usage_within_limit_chk";--> statement-breakpoint
ALTER TABLE "order_lines" ADD COLUMN "discount_type" "discount_type";--> statement-breakpoint
ALTER TABLE "order_lines" ADD COLUMN "discount_value" numeric(18, 2);--> statement-breakpoint
ALTER TABLE "order_lines" ADD COLUMN "void_reason" varchar(500);--> statement-breakpoint
ALTER TABLE "orders" ADD COLUMN "discount_type" "discount_type";--> statement-breakpoint
ALTER TABLE "orders" ADD COLUMN "discount_value" numeric(18, 2);