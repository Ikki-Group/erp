import { sql } from 'drizzle-orm'
import {
	pgTable,
	pgEnum,
	varchar,
	numeric,
	integer,
	timestamp,
	check,
	index,
	uniqueIndex,
} from 'drizzle-orm/pg-core'

import { bigPk, pk, auditBasicColumns } from './_helpers.ts'
import { locations } from './core.ts'
import { users } from './iam.ts'
import { materials } from './material.ts'
import { suppliers } from './supplier.ts'
import { uoms } from './uom.ts'

// ─── Enums ───

export const movementDirectionEnum = pgEnum('movement_direction', ['in', 'out'])
export const transferStatusEnum = pgEnum('transfer_status', [
	'requested',
	'in_transit',
	'received',
	'cancelled',
])
export const opnameStatusEnum = pgEnum('opname_status', ['draft', 'completed'])
export const movementTypeEnum = pgEnum('movement_type', [
	'purchase_receipt',
	'transfer_in',
	'transfer_out',
	'production_in',
	'production_out',
	'sales',
	'adjustment_in',
	'adjustment_out',
	'return_in',
])
export const movementReferenceTypeEnum = pgEnum('movement_reference_type', [
	'order',
	'opname',
	'receiving',
	'production_order',
	'transfer_request',
])
export const receivingStatusEnum = pgEnum('receiving_status', ['draft', 'confirmed'])

// ─── Stock Balances ───

export const stockBalances = pgTable(
	'stock_balances',
	{
		...pk,
		materialId: integer('material_id')
			.notNull()
			.references(() => materials.id, { onDelete: 'restrict' }),
		locationId: integer('location_id')
			.notNull()
			.references(() => locations.id, { onDelete: 'restrict' }),
		quantity: numeric('quantity', { precision: 18, scale: 6 }).notNull().default('0'),
		costPrice: numeric('cost_price', { precision: 18, scale: 4 }).notNull().default('0'),
	},
	(t) => [
		uniqueIndex('stock_balances_material_location_uniq').on(t.materialId, t.locationId),
		check('stock_balances_cost_price_nonneg_chk', sql`${t.costPrice} >= 0`),
		index('stock_balances_location_id_idx').on(t.locationId),
	],
)

// ─── Stock Movements ───

export const stockMovements = pgTable(
	'stock_movements',
	{
		...bigPk,
		materialId: integer('material_id')
			.notNull()
			.references(() => materials.id, { onDelete: 'restrict' }),
		locationId: integer('location_id')
			.notNull()
			.references(() => locations.id, { onDelete: 'restrict' }),
		type: movementTypeEnum('type').notNull(),
		direction: movementDirectionEnum('direction').notNull(),
		quantity: numeric('quantity', { precision: 18, scale: 6 }).notNull(),
		costPrice: numeric('cost_price', { precision: 18, scale: 4 }).notNull(),
		referenceType: movementReferenceTypeEnum('reference_type'),
		referenceId: integer('reference_id'),
		notes: varchar('notes', { length: 1000 }),
		createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
		createdBy: integer('created_by').references(() => users.id, { onDelete: 'set null' }),
	},
	(t) => [
		check('stock_movements_quantity_nonneg_chk', sql`${t.quantity} >= 0`),
		check('stock_movements_cost_price_nonneg_chk', sql`${t.costPrice} >= 0`),
		// Movement list filter + keyset order `(created_at desc, id desc)`.
		index('stock_movements_material_location_created_id_idx').on(
			t.materialId,
			t.locationId,
			t.createdAt,
			t.id,
		),
		index('stock_movements_location_id_idx').on(t.locationId),
		index('stock_movements_created_by_idx').on(t.createdBy),
	],
)

// ─── Transfer Requests ───

export const transferRequests = pgTable(
	'transfer_requests',
	{
		...pk,
		transferNo: varchar('transfer_no', { length: 100 }).notNull(),
		fromLocationId: integer('from_location_id')
			.notNull()
			.references(() => locations.id, { onDelete: 'restrict' }),
		toLocationId: integer('to_location_id')
			.notNull()
			.references(() => locations.id, { onDelete: 'restrict' }),
		status: transferStatusEnum('status').notNull().default('requested'),
		notes: varchar('notes', { length: 1000 }),
		requestedBy: integer('requested_by').references(() => users.id, { onDelete: 'set null' }),
		...auditBasicColumns,
	},
	(t) => [
		uniqueIndex('transfer_requests_transfer_no_uniq').on(t.transferNo),
		check('transfer_requests_diff_location_chk', sql`${t.fromLocationId} != ${t.toLocationId}`),
		index('transfer_requests_from_location_id_idx').on(t.fromLocationId),
		index('transfer_requests_to_location_id_idx').on(t.toLocationId),
		index('transfer_requests_requested_by_idx').on(t.requestedBy),
	],
)

// ─── Transfer Lines ───

export const transferLines = pgTable(
	'transfer_lines',
	{
		...pk,
		transferId: integer('transfer_id')
			.notNull()
			.references(() => transferRequests.id, { onDelete: 'cascade' }),
		materialId: integer('material_id')
			.notNull()
			.references(() => materials.id, { onDelete: 'restrict' }),
		requestedQty: numeric('requested_qty', { precision: 18, scale: 6 }).notNull(),
		shippedQty: numeric('shipped_qty', { precision: 18, scale: 6 }),
		shippedCostPrice: numeric('shipped_cost_price', { precision: 18, scale: 4 }),
		receivedQty: numeric('received_qty', { precision: 18, scale: 6 }),
		uomId: integer('uom_id')
			.notNull()
			.references(() => uoms.id, { onDelete: 'restrict' }),
	},
	(t) => [
		check('transfer_lines_requested_qty_positive_chk', sql`${t.requestedQty} > 0`),
		check('transfer_lines_shipped_qty_nonneg_chk', sql`${t.shippedQty} >= 0`),
		check('transfer_lines_shipped_cost_price_nonneg_chk', sql`${t.shippedCostPrice} >= 0`),
		check('transfer_lines_received_qty_nonneg_chk', sql`${t.receivedQty} >= 0`),
		index('transfer_lines_transfer_id_idx').on(t.transferId),
		index('transfer_lines_material_id_idx').on(t.materialId),
		index('transfer_lines_uom_id_idx').on(t.uomId),
	],
)

// ─── Stock Opnames ───

export const stockOpnames = pgTable(
	'stock_opnames',
	{
		...pk,
		opnameNo: varchar('opname_no', { length: 100 }).notNull(),
		locationId: integer('location_id')
			.notNull()
			.references(() => locations.id, { onDelete: 'restrict' }),
		status: opnameStatusEnum('status').notNull().default('draft'),
		startedAt: timestamp('started_at', { withTimezone: true }),
		completedAt: timestamp('completed_at', { withTimezone: true }),
		conductedBy: integer('conducted_by').references(() => users.id, { onDelete: 'set null' }),
		...auditBasicColumns,
	},
	(t) => [
		uniqueIndex('stock_opnames_opname_no_uniq').on(t.opnameNo),
		uniqueIndex('stock_opnames_location_active_uniq')
			.on(t.locationId)
			.where(sql`${t.status} = 'draft'`),
		index('stock_opnames_location_id_idx').on(t.locationId),
		index('stock_opnames_conducted_by_idx').on(t.conductedBy),
	],
)

// ─── Stock Opname Lines ───

export const stockOpnameLines = pgTable(
	'stock_opname_lines',
	{
		...pk,
		opnameId: integer('opname_id')
			.notNull()
			.references(() => stockOpnames.id, { onDelete: 'cascade' }),
		materialId: integer('material_id')
			.notNull()
			.references(() => materials.id, { onDelete: 'restrict' }),
		systemQty: numeric('system_qty', { precision: 18, scale: 6 }).notNull(),
		actualQty: numeric('actual_qty', { precision: 18, scale: 6 }).notNull(),
		reason: varchar('reason', { length: 500 }),
	},
	(t) => [
		index('stock_opname_lines_opname_id_idx').on(t.opnameId),
		index('stock_opname_lines_material_id_idx').on(t.materialId),
	],
)

// ─── Receivings ───

export const receivings = pgTable(
	'receivings',
	{
		...pk,
		receivingNo: varchar('receiving_no', { length: 100 }).notNull(),
		locationId: integer('location_id')
			.notNull()
			.references(() => locations.id, { onDelete: 'restrict' }),
		supplierId: integer('supplier_id')
			.notNull()
			.references(() => suppliers.id, { onDelete: 'restrict' }),
		status: receivingStatusEnum('status').notNull().default('draft'),
		notes: varchar('notes', { length: 1000 }),
		receivedBy: integer('received_by').references(() => users.id, { onDelete: 'set null' }),
		...auditBasicColumns,
	},
	(t) => [
		uniqueIndex('receivings_receiving_no_uniq').on(t.receivingNo),
		index('receivings_location_id_idx').on(t.locationId),
		index('receivings_supplier_id_idx').on(t.supplierId),
		index('receivings_received_by_idx').on(t.receivedBy),
	],
)

// ─── Receiving Lines ───

export const receivingLines = pgTable(
	'receiving_lines',
	{
		...pk,
		receivingId: integer('receiving_id')
			.notNull()
			.references(() => receivings.id, { onDelete: 'cascade' }),
		materialId: integer('material_id')
			.notNull()
			.references(() => materials.id, { onDelete: 'restrict' }),
		quantity: numeric('quantity', { precision: 18, scale: 6 }).notNull(),
		unitCost: numeric('unit_cost', { precision: 18, scale: 4 }).notNull(),
		uomId: integer('uom_id')
			.notNull()
			.references(() => uoms.id, { onDelete: 'restrict' }),
	},
	(t) => [
		check('receiving_lines_quantity_positive_chk', sql`${t.quantity} > 0`),
		check('receiving_lines_unit_cost_nonneg_chk', sql`${t.unitCost} >= 0`),
		index('receiving_lines_receiving_id_idx').on(t.receivingId),
		index('receiving_lines_material_id_idx').on(t.materialId),
		index('receiving_lines_uom_id_idx').on(t.uomId),
	],
)
