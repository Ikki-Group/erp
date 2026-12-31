ALTER TABLE "orders" ADD COLUMN "voucher_terms" jsonb;--> statement-breakpoint
-- Tablet orders already sold with a voucher keep its current terms, the best record left.
UPDATE "orders" o SET "voucher_terms" = jsonb_build_object(
	'type', v."type",
	'value', v."value"::text,
	'maxDiscount', v."max_discount"::text,
	'minPurchase', v."min_purchase"::text,
	'invalid', 'voucher_invalid' = ANY(o."flags")
) FROM "vouchers" v
WHERE o."voucher_id" = v."id" AND o."device_id" IS NOT NULL;
