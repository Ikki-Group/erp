import { isNotNull, isNull } from 'drizzle-orm'

import { companySettings } from '@/db/schema/core.ts'
import { roles, userAssignments, users } from '@/db/schema/iam.ts'
import {
	menuCategories,
	menuItemModifiers,
	menuItems,
	modifierGroups,
	modifierOptions,
} from '@/db/schema/menu.ts'
import {
	cashierShifts,
	orders,
	paymentMethodLocations,
	paymentMethods,
	posDevices,
	syncTombstones,
	tables,
	vouchers,
} from '@/db/schema/pos.ts'

import { and, asc, eq, or, sql, takeFirst } from '@/infra/database/index.ts'
import type { DbContext } from '@/infra/database/index.ts'
import { OWNER_ROLE_CODE } from '@/shared/config/index.ts'

import type {
	SyncChangesDto,
	SyncEntityEnum,
	SyncOpenShiftDto,
	SyncPaymentMethodDto,
	SyncSettingsDto,
	SyncStaffDto,
	SyncTombstoneDto,
} from './sync.contract.ts'
import type { PgTable } from 'drizzle-orm/pg-core'

// ─── Types ───

/** The pull's snapshot bounds, decimal xid8 strings. */
export interface SyncSnapshot {
	xmin: string
	xmax: string
}

/** Source table of a tombstone → the delta set it belongs to. */
const ENTITY_BY_TABLE: Record<string, SyncEntityEnum> = {
	menu_categories: 'categories',
	menu_items: 'items',
	modifier_groups: 'modifierGroups',
	modifier_options: 'modifierOptions',
	menu_item_modifiers: 'itemModifiers',
	tables: 'tables',
	vouchers: 'vouchers',
}

/**
 * `sync_xid` (custom migration `sync_triggers`) is not in the Drizzle schema, so ordinary
 * selects never return it; only these filters read it. `since` undefined = full snapshot.
 */
function changedSince(table: PgTable, since: string | undefined) {
	return since === undefined ? undefined : sql`${table}.sync_xid >= ${since}::xid8`
}

/** A user's access at one Store: global assignments plus those at the Store. */
export interface CashierAccess {
	id: number
	name: string
	isOwner: boolean
	permissions: string[]
}

const accessColumns = {
	id: users.id,
	name: users.name,
	pinHash: users.pinHash,
	assignmentLocationId: userAssignments.locationId,
	roleCode: roles.code,
	rolePermissions: roles.permissions,
}

interface AccessRow {
	id: number
	name: string
	pinHash: string | null
	assignmentLocationId: number | null
	roleCode: string | null
	rolePermissions: unknown
}

/** Folds user × assignment rows into each user's owner flag and sorted permissions at the Store. */
function accessAt(
	rows: AccessRow[],
	locationId: number,
): (CashierAccess & { pinHash: string | null })[] {
	const byUser = new Map<
		number,
		{ access: CashierAccess & { pinHash: string | null }; set: Set<string> }
	>()
	for (const row of rows) {
		const member = byUser.get(row.id) ?? {
			access: { id: row.id, name: row.name, pinHash: row.pinHash, isOwner: false, permissions: [] },
			set: new Set<string>(),
		}
		if (row.roleCode === OWNER_ROLE_CODE) member.access.isOwner = true
		// A left join without assignments has a null role: no access.
		const applies =
			row.roleCode !== null &&
			(row.assignmentLocationId === null || row.assignmentLocationId === locationId)
		if (applies && Array.isArray(row.rolePermissions)) {
			for (const permission of row.rolePermissions) {
				if (typeof permission === 'string') member.set.add(permission)
			}
		}
		byUser.set(row.id, member)
	}
	return [...byUser.values()].map(({ access, set }) => ({
		...access,
		permissions: [...set].toSorted((a, b) => a.localeCompare(b)),
	}))
}

// ─── Interface ───

export interface ISyncRepo {
	snapshot(db: DbContext): Promise<SyncSnapshot>
	changes(locationId: number, since: string | undefined, db: DbContext): Promise<SyncChangesDto>
	/** Delta pulls only: a full pull returns no tombstones by design (the tablet replaces its copies). */
	tombstones(locationId: number, since: string, db: DbContext): Promise<SyncTombstoneDto[]>
	eligibleStaff(locationId: number, db: DbContext): Promise<SyncStaffDto[]>
	/** The active user's access at the Store; undefined when unknown or deactivated. */
	cashierAt(userId: number, locationId: number, db: DbContext): Promise<CashierAccess | undefined>
	/** Locks the device row (shared) for the entry's unit of work. */
	lockDevice(deviceId: number, db: DbContext): Promise<{ revokedAt: Date | null } | undefined>
	paymentMethods(locationId: number, db: DbContext): Promise<SyncPaymentMethodDto[]>
	/** Company tax rate and offline limits. */
	settings(db: DbContext): Promise<SyncSettingsDto>
	/** The highest receipt sequence stored for the device's orders, 0 if none. */
	lastReceiptSeq(deviceId: number, deviceCode: string, db: DbContext): Promise<number>
	/** The device's open shifts at its Store, oldest first. */
	openShifts(deviceId: number, locationId: number, db: DbContext): Promise<SyncOpenShiftDto[]>
	markSynced(deviceId: number, at: Date, db?: DbContext): Promise<void>
}

// ─── Implementation ───

export class SyncRepo implements ISyncRepo {
	constructor(private readonly db: DbContext) {}

	async snapshot(db: DbContext): Promise<SyncSnapshot> {
		const [row] = await db
			.execute<{ xmin: string; xmax: string }>(
				sql`select pg_snapshot_xmin(pg_current_snapshot())::text as xmin, pg_snapshot_xmax(pg_current_snapshot())::text as xmax`,
			)
			.then((result) => result.rows)
		if (!row) throw new Error('No snapshot')
		return row
	}

	async changes(
		locationId: number,
		since: string | undefined,
		db: DbContext,
	): Promise<SyncChangesDto> {
		// One after another: a transaction is one connection (node-postgres runs one query at a time).
		const categories = await db
			.select({
				id: menuCategories.id,
				name: menuCategories.name,
				parentId: menuCategories.parentId,
				sortOrder: menuCategories.sortOrder,
			})
			.from(menuCategories)
			.where(and(eq(menuCategories.locationId, locationId), changedSince(menuCategories, since)))
			.orderBy(asc(menuCategories.id))
		const items = await db
			.select({
				id: menuItems.id,
				categoryId: menuItems.categoryId,
				sku: menuItems.sku,
				name: menuItems.name,
				basePrice: menuItems.basePrice,
				status: menuItems.status,
				isSoldOut: menuItems.isSoldOut,
				imageUrl: menuItems.imageUrl,
			})
			.from(menuItems)
			.where(and(eq(menuItems.locationId, locationId), changedSince(menuItems, since)))
			.orderBy(asc(menuItems.id))
		const groups = await db
			.select({
				id: modifierGroups.id,
				name: modifierGroups.name,
				selectionType: modifierGroups.selectionType,
				isRequired: modifierGroups.isRequired,
				minSelect: modifierGroups.minSelect,
				maxSelect: modifierGroups.maxSelect,
			})
			.from(modifierGroups)
			.where(and(eq(modifierGroups.locationId, locationId), changedSince(modifierGroups, since)))
			.orderBy(asc(modifierGroups.id))
		const options = await db
			.select({
				id: modifierOptions.id,
				groupId: modifierOptions.groupId,
				name: modifierOptions.name,
				priceAdjustment: modifierOptions.priceAdjustment,
				isDefault: modifierOptions.isDefault,
				sortOrder: modifierOptions.sortOrder,
				isActive: modifierOptions.isActive,
			})
			.from(modifierOptions)
			.innerJoin(modifierGroups, eq(modifierGroups.id, modifierOptions.groupId))
			.where(and(eq(modifierGroups.locationId, locationId), changedSince(modifierOptions, since)))
			.orderBy(asc(modifierOptions.id))
		const links = await db
			.select({
				id: menuItemModifiers.id,
				menuItemId: menuItemModifiers.menuItemId,
				modifierGroupId: menuItemModifiers.modifierGroupId,
				sortOrder: menuItemModifiers.sortOrder,
			})
			.from(menuItemModifiers)
			.innerJoin(menuItems, eq(menuItems.id, menuItemModifiers.menuItemId))
			.where(and(eq(menuItems.locationId, locationId), changedSince(menuItemModifiers, since)))
			.orderBy(asc(menuItemModifiers.id))
		const storeTables = await db
			.select({
				id: tables.id,
				number: tables.number,
				capacity: tables.capacity,
				status: tables.status,
				isActive: tables.isActive,
			})
			.from(tables)
			.where(and(eq(tables.locationId, locationId), changedSince(tables, since)))
			.orderBy(asc(tables.id))
		// Vouchers are company-wide: every Store may redeem them.
		const voucherRows = await db
			.select({
				id: vouchers.id,
				code: vouchers.code,
				name: vouchers.name,
				type: vouchers.type,
				value: vouchers.value,
				minPurchase: vouchers.minPurchase,
				maxDiscount: vouchers.maxDiscount,
				validFrom: vouchers.validFrom,
				validUntil: vouchers.validUntil,
				usageLimit: vouchers.usageLimit,
				usageCount: vouchers.usageCount,
				isActive: vouchers.isActive,
			})
			.from(vouchers)
			.where(changedSince(vouchers, since))
			.orderBy(asc(vouchers.id))
		return {
			categories,
			items,
			modifierGroups: groups,
			modifierOptions: options,
			itemModifiers: links,
			tables: storeTables,
			vouchers: voucherRows,
		}
	}

	async tombstones(locationId: number, since: string, db: DbContext): Promise<SyncTombstoneDto[]> {
		const rows = await db
			.select({ entity: syncTombstones.entity, id: syncTombstones.entityId })
			.from(syncTombstones)
			.where(
				and(
					or(eq(syncTombstones.locationId, locationId), isNull(syncTombstones.locationId)),
					sql`${syncTombstones.syncXid} >= ${since}::xid8`,
				),
			)
			.orderBy(asc(syncTombstones.id))
		return rows.flatMap((row) => {
			const entity = ENTITY_BY_TABLE[row.entity]
			return entity ? [{ entity, id: row.id }] : []
		})
	}

	/**
	 * Active users with a PIN who hold `order.create` at the Store through a global or Store
	 * assignment, or own the company (ADR-0023 §2). Owner status counts any assignment, as in
	 * the session auth plugin.
	 */
	async eligibleStaff(locationId: number, db: DbContext): Promise<SyncStaffDto[]> {
		const rows = await db
			.select(accessColumns)
			.from(users)
			.innerJoin(userAssignments, eq(userAssignments.userId, users.id))
			.innerJoin(roles, eq(roles.id, userAssignments.roleId))
			.where(and(eq(users.isActive, true), isNotNull(users.pinHash)))
			.orderBy(asc(users.id))

		return accessAt(rows, locationId)
			.filter((member) => member.isOwner || member.permissions.includes('order.create'))
			.flatMap(({ pinHash, ...member }) => (pinHash ? [{ ...member, pinHash }] : []))
	}

	async cashierAt(
		userId: number,
		locationId: number,
		db: DbContext,
	): Promise<CashierAccess | undefined> {
		const rows = await db
			.select(accessColumns)
			.from(users)
			.leftJoin(userAssignments, eq(userAssignments.userId, users.id))
			.leftJoin(roles, eq(roles.id, userAssignments.roleId))
			.where(and(eq(users.id, userId), eq(users.isActive, true)))
		const [cashier] = accessAt(rows, locationId)
		return (
			cashier && {
				id: cashier.id,
				name: cashier.name,
				isOwner: cashier.isOwner,
				permissions: cashier.permissions,
			}
		)
	}

	async lockDevice(
		deviceId: number,
		db: DbContext,
	): Promise<{ revokedAt: Date | null } | undefined> {
		return db
			.select({ revokedAt: posDevices.revokedAt })
			.from(posDevices)
			.where(eq(posDevices.id, deviceId))
			.for('share')
			.then(takeFirst)
	}

	async paymentMethods(locationId: number, db: DbContext): Promise<SyncPaymentMethodDto[]> {
		return db
			.select({
				id: paymentMethods.id,
				code: paymentMethods.code,
				name: paymentMethods.name,
				type: paymentMethods.type,
			})
			.from(paymentMethods)
			.innerJoin(
				paymentMethodLocations,
				eq(paymentMethodLocations.paymentMethodId, paymentMethods.id),
			)
			.where(
				and(
					eq(paymentMethodLocations.locationId, locationId),
					eq(paymentMethodLocations.isEnabled, true),
					eq(paymentMethods.isActive, true),
				),
			)
			.orderBy(asc(paymentMethods.name), asc(paymentMethods.id))
	}

	async settings(db: DbContext): Promise<SyncSettingsDto> {
		const row = await db
			.select({
				taxRate: companySettings.taxRate,
				offlineWarnHours: companySettings.offlineWarnHours,
				offlineBlockHours: companySettings.offlineBlockHours,
			})
			.from(companySettings)
			.orderBy(asc(companySettings.id))
			.limit(1)
			.then(takeFirst)
		// No settings row yet: the column defaults.
		return {
			taxRate: row?.taxRate ?? '0',
			offlineWarnHours: row?.offlineWarnHours ?? 4,
			offlineBlockHours: row?.offlineBlockHours ?? 24,
		}
	}

	/** Receipt numbers are `<deviceCode>-<6-digit seq>` order numbers (ADR-0023 §5). */
	async lastReceiptSeq(deviceId: number, deviceCode: string, db: DbContext): Promise<number> {
		const row = await db
			.select({
				seq: sql<
					string | null
				>`max(substring(${orders.orderNo} from ${deviceCode.length + 2}::integer)::integer)`,
			})
			.from(orders)
			.where(
				and(eq(orders.deviceId, deviceId), sql`${orders.orderNo} ~ ${`^${deviceCode}-[0-9]{6}$`}`),
			)
			.then(takeFirst)
		return row?.seq ? Number.parseInt(row.seq, 10) : 0 // integer sequence, not Money/Qty
	}

	async openShifts(
		deviceId: number,
		locationId: number,
		db: DbContext,
	): Promise<SyncOpenShiftDto[]> {
		const rows = await db
			.select({
				clientId: cashierShifts.clientId,
				cashierId: cashierShifts.userId,
				openedAt: cashierShifts.openedAt,
				openingCash: cashierShifts.openingCash,
			})
			.from(cashierShifts)
			.where(
				and(
					eq(cashierShifts.deviceId, deviceId),
					eq(cashierShifts.locationId, locationId),
					isNull(cashierShifts.closedAt),
				),
			)
			.orderBy(asc(cashierShifts.openedAt), asc(cashierShifts.id))
		// Device shifts always carry the tablet's client id.
		return rows.flatMap(({ clientId, ...row }) => (clientId === null ? [] : [{ clientId, ...row }]))
	}

	async markSynced(deviceId: number, at: Date, db: DbContext = this.db): Promise<void> {
		await db.update(posDevices).set({ lastSyncAt: at }).where(eq(posDevices.id, deviceId))
	}
}
