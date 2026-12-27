import { getTableColumns } from 'drizzle-orm'

import { locations } from '@/db/schema/core.ts'
import { receivingLines, receivings } from '@/db/schema/inventory.ts'
import { materials } from '@/db/schema/material.ts'
import { suppliers } from '@/db/schema/supplier.ts'
import { uoms } from '@/db/schema/uom.ts'

import {
	allOf,
	eq,
	eqIf,
	gte,
	inScope,
	lte,
	sql,
	takeFirst,
	toLimitOffset,
	buildPaginationMeta,
} from '@/infra/database/index.ts'
import type { DbContext, LocationScope } from '@/infra/database/index.ts'
import type { WithPaginationResult } from '@/shared/types/pagination.ts'
import type { EntityRef } from '@/shared/types/utils.ts'

import type {
	ReceivingDetailDto,
	ReceivingDto,
	ReceivingFilterDto,
	ReceivingLineDto,
	ReceivingListItemDto,
	ReceivingStatusEnum,
} from './receiving.contract.ts'

// ─── Types ───

type ReceivingRow = typeof receivings.$inferSelect
type ReceivingInsert = typeof receivings.$inferInsert
type ReceivingLineRow = typeof receivingLines.$inferSelect & {
	materialName: string
	materialCode: string
	uomCode: string
}
type ReceivingLineInsert = typeof receivingLines.$inferInsert

function toReceivingDto(row: ReceivingRow): ReceivingDto {
	return {
		id: row.id,
		receivingNo: row.receivingNo,
		locationId: row.locationId,
		supplierId: row.supplierId,
		status: row.status,
		notes: row.notes,
		receivedBy: row.receivedBy,
		createdAt: row.createdAt,
		updatedAt: row.updatedAt,
		createdBy: row.createdBy,
		updatedBy: row.updatedBy,
	}
}

function toReceivingLineDto(row: ReceivingLineRow): ReceivingLineDto {
	return {
		id: row.id,
		receivingId: row.receivingId,
		materialId: row.materialId,
		quantity: row.quantity,
		unitCost: row.unitCost,
		uomId: row.uomId,
		materialName: row.materialName,
		materialCode: row.materialCode,
		uomCode: row.uomCode,
	}
}

const listItemColumns = {
	...getTableColumns(receivings),
	locationName: locations.name,
	supplierName: suppliers.name,
}

function toReceivingListItemDto(
	row: ReceivingRow & { locationName: string; supplierName: string },
): ReceivingListItemDto {
	return {
		...toReceivingDto(row),
		locationName: row.locationName,
		supplierName: row.supplierName,
	}
}

// ─── Interface ───

export interface IReceivingRepo {
	readonly db: DbContext
	findById(id: number, db?: DbContext): Promise<ReceivingDto | undefined>
	findDetailById(id: number, db?: DbContext): Promise<ReceivingDetailDto | undefined>
	findPage(
		filter: ReceivingFilterDto,
		scope: LocationScope,
		db?: DbContext,
	): Promise<WithPaginationResult<ReceivingListItemDto>>
	insert(data: ReceivingInsert, db?: DbContext): Promise<EntityRef | undefined>
	update(id: number, data: Partial<ReceivingInsert>, db?: DbContext): Promise<EntityRef | undefined>
	updateStatus(
		id: number,
		status: ReceivingStatusEnum,
		updatedBy: number,
		db?: DbContext,
	): Promise<EntityRef | undefined>
	insertLines(lines: ReceivingLineInsert[], db?: DbContext): Promise<void>
	replaceLines(receivingId: number, lines: ReceivingLineInsert[], db?: DbContext): Promise<void>
	findLinesByReceivingId(receivingId: number, db?: DbContext): Promise<ReceivingLineDto[]>
}

// ─── Implementation ───

export class ReceivingRepo implements IReceivingRepo {
	constructor(readonly db: DbContext) {}

	async findById(id: number, db: DbContext = this.db): Promise<ReceivingDto | undefined> {
		const row = await db
			.select()
			.from(receivings)
			.where(eq(receivings.id, id))
			.limit(1)
			.then(takeFirst)
		return row ? toReceivingDto(row) : undefined
	}

	async findDetailById(
		id: number,
		db: DbContext = this.db,
	): Promise<ReceivingDetailDto | undefined> {
		const row = await db
			.select(listItemColumns)
			.from(receivings)
			.innerJoin(locations, eq(locations.id, receivings.locationId))
			.innerJoin(suppliers, eq(suppliers.id, receivings.supplierId))
			.where(eq(receivings.id, id))
			.limit(1)
			.then(takeFirst)
		if (!row) return undefined
		const receiving = toReceivingListItemDto(row)

		const lines = await this.findLinesByReceivingId(id, db)
		return { ...receiving, lines }
	}

	async findPage(
		filter: ReceivingFilterDto,
		scope: LocationScope,
		db: DbContext = this.db,
	): Promise<WithPaginationResult<ReceivingListItemDto>> {
		const where = this.#buildWhere(filter, scope)
		const { limit, offset } = toLimitOffset(filter)

		const rows = await db
			.select({
				...listItemColumns,
				rowCount: sql<number>`count(*) over()`.as('row_count'),
			})
			.from(receivings)
			.innerJoin(locations, eq(locations.id, receivings.locationId))
			.innerJoin(suppliers, eq(suppliers.id, receivings.supplierId))
			.where(where)
			.orderBy(sql`${receivings.createdAt} desc`)
			.limit(limit)
			.offset(offset)

		const total = rows[0]?.rowCount ?? 0
		return {
			data: rows.map((row) => toReceivingListItemDto(row)),
			meta: buildPaginationMeta(filter.page, filter.limit, total),
		}
	}

	async insert(data: ReceivingInsert, db: DbContext = this.db): Promise<EntityRef | undefined> {
		const [result] = await db.insert(receivings).values(data).returning({ id: receivings.id })
		return result
	}

	async update(
		id: number,
		data: Partial<ReceivingInsert>,
		db: DbContext = this.db,
	): Promise<EntityRef | undefined> {
		const [result] = await db
			.update(receivings)
			.set(data)
			.where(eq(receivings.id, id))
			.returning({ id: receivings.id })
		return result
	}

	async updateStatus(
		id: number,
		status: ReceivingStatusEnum,
		updatedBy: number,
		db: DbContext = this.db,
	): Promise<EntityRef | undefined> {
		const [result] = await db
			.update(receivings)
			.set({ status, updatedBy, updatedAt: new Date() })
			.where(eq(receivings.id, id))
			.returning({ id: receivings.id })
		return result
	}

	async insertLines(lines: ReceivingLineInsert[], db: DbContext = this.db): Promise<void> {
		if (lines.length === 0) return
		await db.insert(receivingLines).values(lines)
	}

	async replaceLines(
		receivingId: number,
		lines: ReceivingLineInsert[],
		db: DbContext = this.db,
	): Promise<void> {
		await db.delete(receivingLines).where(eq(receivingLines.receivingId, receivingId))
		if (lines.length > 0) {
			await db.insert(receivingLines).values(lines)
		}
	}

	async findLinesByReceivingId(
		receivingId: number,
		db: DbContext = this.db,
	): Promise<ReceivingLineDto[]> {
		const rows = await db
			.select({
				...getTableColumns(receivingLines),
				materialName: materials.name,
				materialCode: materials.code,
				uomCode: uoms.code,
			})
			.from(receivingLines)
			.innerJoin(materials, eq(materials.id, receivingLines.materialId))
			.innerJoin(uoms, eq(uoms.id, receivingLines.uomId))
			.where(eq(receivingLines.receivingId, receivingId))
			.orderBy(receivingLines.id)
		return rows.map(toReceivingLineDto)
	}

	// ─── Private ───

	#buildWhere(filter: ReceivingFilterDto, scope: LocationScope) {
		return allOf(
			inScope(scope, receivings.locationId),
			eqIf(receivings.locationId, filter.locationId),
			eqIf(receivings.supplierId, filter.supplierId),
			eqIf(receivings.status, filter.status),
			filter.dateFrom ? gte(receivings.createdAt, filter.dateFrom) : undefined,
			filter.dateTo ? lte(receivings.createdAt, filter.dateTo) : undefined,
		)
	}
}
