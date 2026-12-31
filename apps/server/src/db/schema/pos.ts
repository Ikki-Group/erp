import { sql } from 'drizzle-orm'
import {
	pgTable,
	pgEnum,
	varchar,
	numeric,
	integer,
	jsonb,
	timestamp,
	index,
	uniqueIndex,
	boolean,
	check,
	customType,
	text,
	uuid,
} from 'drizzle-orm/pg-core'

import { bigPk, pk, auditBasicColumns } from './_helpers.ts'
import { locations } from './core.ts'
import { users } from './iam.ts'
import { menuItems } from './menu.ts'

// ─── Enums ───

export const paymentMethodTypeEnum = pgEnum('payment_method_type', ['cash', 'digital'])
export const tableStatusEnum = pgEnum('table_status', ['available', 'occupied', 'reserved'])
export const shiftStatusEnum = pgEnum('shift_status', ['open', 'closed'])
export const orderTypeEnum = pgEnum('order_type', ['dine_in', 'takeaway'])
export const orderStatusEnum = pgEnum('order_status', ['open', 'completed', 'voided'])
export const orderSourceEnum = pgEnum('order_source', ['internal', 'moka', 'manual'])
export const orderLineStatusEnum = pgEnum('order_line_status', ['active', 'voided'])
export const voucherTypeEnum = pgEnum('voucher_type', ['percentage', 'fixed'])
/** A manual discount on an order or a line (ADR-0013 §7). */
export const discountTypeEnum = pgEnum('discount_type', ['percent', 'fixed'])

// ─── Payment Methods ───

export const paymentMethods = pgTable(
	'payment_methods',
	{
		...pk,
		code: varchar('code', { length: 50 }).notNull(),
		name: varchar('name', { length: 255 }).notNull(),
		type: paymentMethodTypeEnum('type').notNull(),
		isActive: boolean('is_active').notNull().default(true),
		...auditBasicColumns,
	},
	(t) => [uniqueIndex('payment_methods_code_uniq').on(t.code)],
)

// ─── Payment Method Locations ───

export const paymentMethodLocations = pgTable(
	'payment_method_locations',
	{
		...pk,
		paymentMethodId: integer('payment_method_id')
			.notNull()
			.references(() => paymentMethods.id, { onDelete: 'cascade' }),
		locationId: integer('location_id')
			.notNull()
			.references(() => locations.id, { onDelete: 'cascade' }),
		isEnabled: boolean('is_enabled').notNull().default(true),
	},
	(t) => [
		uniqueIndex('payment_method_locations_method_location_uniq').on(
			t.paymentMethodId,
			t.locationId,
		),
		index('payment_method_locations_location_id_idx').on(t.locationId),
	],
)

// ─── Tables ───

export const tables = pgTable(
	'tables',
	{
		...pk,
		locationId: integer('location_id')
			.notNull()
			.references(() => locations.id, { onDelete: 'cascade' }),
		number: varchar('number', { length: 50 }).notNull(),
		capacity: integer('capacity').notNull().default(4),
		status: tableStatusEnum('status').notNull().default('available'),
		isActive: boolean('is_active').notNull().default(true),
	},
	(t) => [uniqueIndex('tables_location_number_uniq').on(t.locationId, t.number)],
)

// ─── Cashier Shifts ───

export const cashierShifts = pgTable(
	'cashier_shifts',
	{
		...pk,
		locationId: integer('location_id')
			.notNull()
			.references(() => locations.id, { onDelete: 'cascade' }),
		userId: integer('user_id')
			.notNull()
			.references(() => users.id, { onDelete: 'restrict' }),
		status: shiftStatusEnum('status').notNull().default('open'),
		openedAt: timestamp('opened_at', { withTimezone: true }).notNull().defaultNow(),
		closedAt: timestamp('closed_at', { withTimezone: true }),
		openingCash: numeric('opening_cash', { precision: 18, scale: 0 }).notNull().default('0'),
		closingCash: numeric('closing_cash', { precision: 18, scale: 0 }),
		expectedCash: numeric('expected_cash', { precision: 18, scale: 0 }),
		notes: varchar('notes', { length: 1000 }),
		/** The tablet the shift runs on; null for a web shift (ADR-0023 §8). */
		deviceId: integer('device_id').references(() => posDevices.id, { onDelete: 'restrict' }),
		/** The tablet's UUIDv7 for the shift; pushes are idempotent on it. */
		clientId: uuid('client_id'),
	},
	(t) => [
		// One open shift per cashier per Store on the web, and one per device (ADR-0023 §8).
		uniqueIndex('cashier_shifts_user_location_web_open_uniq')
			.on(t.userId, t.locationId)
			.where(sql`${t.closedAt} IS NULL AND ${t.deviceId} IS NULL`),
		uniqueIndex('cashier_shifts_user_location_device_open_uniq')
			.on(t.userId, t.locationId, t.deviceId)
			.where(sql`${t.closedAt} IS NULL AND ${t.deviceId} IS NOT NULL`),
		uniqueIndex('cashier_shifts_client_id_uniq').on(t.clientId),
		index('cashier_shifts_location_id_idx').on(t.locationId),
		index('cashier_shifts_user_id_idx').on(t.userId),
	],
)

// ─── Orders ───

export const orders = pgTable(
	'orders',
	{
		...pk,
		orderNo: varchar('order_no', { length: 100 }).notNull(),
		locationId: integer('location_id')
			.notNull()
			.references(() => locations.id, { onDelete: 'restrict' }),
		tableId: integer('table_id').references(() => tables.id, { onDelete: 'set null' }),
		shiftId: integer('shift_id')
			.notNull()
			.references(() => cashierShifts.id, { onDelete: 'restrict' }),
		type: orderTypeEnum('type').notNull(),
		status: orderStatusEnum('status').notNull().default('open'),
		subtotal: numeric('subtotal', { precision: 18, scale: 0 }).notNull().default('0'),
		discountAmount: numeric('discount_amount', { precision: 18, scale: 0 }).notNull().default('0'),
		taxAmount: numeric('tax_amount', { precision: 18, scale: 0 }).notNull().default('0'),
		total: numeric('total', { precision: 18, scale: 0 }).notNull().default('0'),
		voucherId: integer('voucher_id').references(() => vouchers.id, { onDelete: 'set null' }),
		voucherCode: varchar('voucher_code', { length: 50 }),
		/**
		 * The voucher terms a tablet order was sold with (`OrderVoucherTerms`), kept when applied
		 * so a later revision recomputes the discount from them, not from an edited voucher.
		 */
		voucherTerms: jsonb('voucher_terms'),
		/** The company tax rate a tablet order was sold at; later revisions keep it (ADR-0023 §6). */
		taxRate: numeric('tax_rate', { precision: 5, scale: 2 }),
		/** Manual order discount, off the subtotal left after the voucher; `discount_amount` holds both. */
		discountType: discountTypeEnum('discount_type'),
		/** Percent (2 dp) or whole amount; null without a manual discount. */
		discountValue: numeric('discount_value', { precision: 18, scale: 2 }),
		source: orderSourceEnum('source').notNull().default('internal'),
		externalRef: varchar('external_ref', { length: 255 }),
		notes: varchar('notes', { length: 1000 }),
		orderedAt: timestamp('ordered_at', { withTimezone: true }).notNull().defaultNow(),
		completedAt: timestamp('completed_at', { withTimezone: true }),
		/** The tablet's UUIDv7 for a pushed order (ADR-0023 §4); null for web orders. */
		clientId: uuid('client_id'),
		/** The tablet that sold it; its receipt number is `order_no` (ADR-0023 §5). Null for web orders. */
		deviceId: integer('device_id').references(() => posDevices.id, { onDelete: 'restrict' }),
		/** The tablet's snapshot revision last stored; a push at or below it is a duplicate. */
		clientRevision: integer('client_revision'),
		/** The tablet's own totals, kept for audit; the server's are the order's totals (ADR-0022 §3). */
		deviceTotals: jsonb('device_totals'),
		/** Clashes the server accepted a pushed order despite (`OrderFlagEnum`, ADR-0023 §6). */
		flags: text('flags')
			.array()
			.notNull()
			.default(sql`'{}'::text[]`),
		flagsReviewedAt: timestamp('flags_reviewed_at', { withTimezone: true }),
		flagsReviewedBy: integer('flags_reviewed_by').references(() => users.id, {
			onDelete: 'set null',
		}),
		...auditBasicColumns,
	},
	(t) => [
		uniqueIndex('orders_order_no_uniq').on(t.orderNo),
		// Flagged orders waiting for review: the notification count and the `flagged` list filter.
		index('orders_flags_unreviewed_idx')
			.on(t.locationId, t.orderedAt)
			.where(sql`cardinality(${t.flags}) > 0 AND ${t.flagsReviewedAt} IS NULL`),
		uniqueIndex('orders_client_id_uniq').on(t.clientId),
		index('orders_device_id_idx').on(t.deviceId),
		uniqueIndex('orders_external_ref_uniq')
			.on(t.externalRef)
			.where(sql`${t.externalRef} IS NOT NULL`),
		index('orders_location_status_ordered_idx').on(t.locationId, t.status, t.orderedAt),
		// Order list keyset order `(ordered_at desc, id desc)` when no status filter applies.
		index('orders_location_ordered_id_idx').on(t.locationId, t.orderedAt, t.id),
		index('orders_table_id_idx').on(t.tableId),
		uniqueIndex('orders_table_open_uniq')
			.on(t.tableId)
			.where(sql`${t.tableId} IS NOT NULL AND ${t.status} = 'open'`),
		index('orders_shift_id_idx').on(t.shiftId),
		index('orders_voucher_id_idx').on(t.voucherId),
	],
)

// ─── Order Lines ───

export const orderLines = pgTable(
	'order_lines',
	{
		...pk,
		orderId: integer('order_id')
			.notNull()
			.references(() => orders.id, { onDelete: 'cascade' }),
		menuItemId: integer('menu_item_id')
			.notNull()
			.references(() => menuItems.id, { onDelete: 'restrict' }),
		menuItemName: varchar('menu_item_name', { length: 255 }).notNull(),
		quantity: numeric('quantity', { precision: 18, scale: 6 }).notNull(),
		unitPrice: numeric('unit_price', { precision: 18, scale: 0 }).notNull(),
		modifiers: jsonb('modifiers'),
		modifierTotal: numeric('modifier_total', { precision: 18, scale: 0 }).notNull().default('0'),
		/** Manual line discount, off unit price × quantity (ADR-0013 §7). */
		discountType: discountTypeEnum('discount_type'),
		/** Percent (2 dp) or whole amount; null without a line discount. */
		discountValue: numeric('discount_value', { precision: 18, scale: 2 }),
		discountAmount: numeric('discount_amount', { precision: 18, scale: 0 }).notNull().default('0'),
		lineTotal: numeric('line_total', { precision: 18, scale: 0 }).notNull(),
		status: orderLineStatusEnum('status').notNull().default('active'),
		notes: varchar('notes', { length: 500 }),
		voidedBy: integer('voided_by').references(() => users.id, { onDelete: 'set null' }),
		voidedAt: timestamp('voided_at', { withTimezone: true }),
		/** Why the line was voided (ADR-0013 §4); null for an active line. */
		voidReason: varchar('void_reason', { length: 500 }),
	},
	(t) => [
		check('order_lines_quantity_positive_chk', sql`${t.quantity} > 0`),
		index('order_lines_order_id_idx').on(t.orderId),
		index('order_lines_menu_item_id_idx').on(t.menuItemId),
	],
)

// ─── Payments ───

export const payments = pgTable(
	'payments',
	{
		...pk,
		orderId: integer('order_id')
			.notNull()
			.references(() => orders.id, { onDelete: 'cascade' }),
		paymentMethodId: integer('payment_method_id')
			.notNull()
			.references(() => paymentMethods.id, { onDelete: 'restrict' }),
		amount: numeric('amount', { precision: 18, scale: 0 }).notNull(),
		reference: varchar('reference', { length: 255 }),
		createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
	},
	(t) => [
		check('payments_amount_positive_chk', sql`${t.amount} > 0`),
		index('payments_order_id_idx').on(t.orderId),
		index('payments_payment_method_id_idx').on(t.paymentMethodId),
	],
)

// ─── Vouchers ───

export const vouchers = pgTable(
	'vouchers',
	{
		...pk,
		code: varchar('code', { length: 50 }).notNull(),
		name: varchar('name', { length: 255 }).notNull(),
		type: voucherTypeEnum('type').notNull(),
		value: numeric('value', { precision: 18, scale: 2 }).notNull(),
		minPurchase: numeric('min_purchase', { precision: 18, scale: 0 }),
		maxDiscount: numeric('max_discount', { precision: 18, scale: 0 }),
		validFrom: timestamp('valid_from', { withTimezone: true }).notNull(),
		validUntil: timestamp('valid_until', { withTimezone: true }).notNull(),
		usageLimit: integer('usage_limit'),
		usageCount: integer('usage_count').notNull().default(0),
		isActive: boolean('is_active').notNull().default(true),
		...auditBasicColumns,
	},
	(t) => [
		uniqueIndex('vouchers_code_uniq').on(t.code),
		check('vouchers_value_positive_chk', sql`${t.value} > 0`),
		// No usage-within-limit check: a pushed order with an over-limit voucher still counts (ADR-0023 §6).
		check('vouchers_usage_count_nonneg_chk', sql`${t.usageCount} >= 0`),
		index('vouchers_is_active_idx').on(t.isActive),
	],
)

// ─── POS Devices ───

/**
 * A paired tablet, bound to one Store (ADR-0023 §1). Credential and pairing code are
 * stored as sha256 hex only; `credential_hash` is null until paired.
 */
export const posDevices = pgTable(
	'pos_devices',
	{
		...pk,
		locationId: integer('location_id')
			.notNull()
			.references(() => locations.id, { onDelete: 'restrict' }),
		code: varchar('code', { length: 10 }).notNull(),
		name: varchar('name', { length: 100 }).notNull(),
		credentialHash: varchar('credential_hash', { length: 64 }),
		pairingCodeHash: varchar('pairing_code_hash', { length: 64 }),
		pairingExpiresAt: timestamp('pairing_expires_at', { withTimezone: true }),
		pairedAt: timestamp('paired_at', { withTimezone: true }),
		lastSeenAt: timestamp('last_seen_at', { withTimezone: true }),
		lastSyncAt: timestamp('last_sync_at', { withTimezone: true }),
		revokedAt: timestamp('revoked_at', { withTimezone: true }),
		...auditBasicColumns,
	},
	(t) => [
		uniqueIndex('pos_devices_code_uniq').on(t.code),
		uniqueIndex('pos_devices_credential_hash_uniq').on(t.credentialHash),
		uniqueIndex('pos_devices_pairing_code_hash_uniq').on(t.pairingCodeHash),
		index('pos_devices_location_id_idx').on(t.locationId),
	],
)

// ─── Sync Tombstones ───

/** A Postgres 64-bit transaction id, read and written as its decimal string. */
const xid8 = customType<{ data: string; driverData: string }>({ dataType: () => 'xid8' })

/**
 * Deleted rows of the pull delta tables (ADR-0023 §3), written by the `sync_tombstone`
 * trigger (custom migration `sync_triggers`, which also adds `sync_xid` to those tables).
 * `entity` is the source table name; `location_id` null means company-wide (vouchers).
 */
export const syncTombstones = pgTable(
	'sync_tombstones',
	{
		...bigPk,
		entity: varchar('entity', { length: 63 }).notNull(),
		entityId: integer('entity_id').notNull(),
		locationId: integer('location_id'),
		syncXid: xid8('sync_xid')
			.notNull()
			.default(sql`pg_current_xact_id()`),
		deletedAt: timestamp('deleted_at', { withTimezone: true }).notNull().defaultNow(),
	},
	(t) => [index('sync_tombstones_location_sync_xid_idx').on(t.locationId, t.syncXid)],
)
