import { getTableColumns } from 'drizzle-orm'
import { alias } from 'drizzle-orm/pg-core'

import { locations } from '@/db/schema/core.ts'
import { transferLines, transferRequests } from '@/db/schema/inventory.ts'
import { materials } from '@/db/schema/material.ts'
import { uoms } from '@/db/schema/uom.ts'

import {
	allOf,
	eq,
	eqIf,
	gte,
	lte,
	sql,
	takeFirst,
	toLimitOffset,
	buildPaginationMeta,
	inScope,
} from '@/infra/database/index.ts'
import type { DbContext, LocationScope } from '@/infra/database/index.ts'
import type { WithPaginationResult } from '@/shared/types/pagination.ts'
import type { EntityRef } from '@/shared/types/utils.ts'

import type {
	TransferDetailDto,
	TransferDto,
	TransferFilterDto,
	TransferLineDto,
	TransferListItemDto,
	TransferStatusEnum,
} from './transfer.contract.ts'

// ─── Types ───

type TransferRow = typeof transferRequests.$inferSelect
type TransferInsert = typeof transferRequests.$inferInsert
type TransferLineRow = typeof transferLines.$inferSelect & {
	materialName: string
	materialCode: string
	uomCode: string
}
type TransferLineInsert = typeof transferLines.$inferInsert

function toTransferDto(row: TransferRow): TransferDto {
	return {
		id: row.id,
		transferNo: row.transferNo,
		fromLocationId: row.fromLocationId,
		toLocationId: row.toLocationId,
		status: row.status,
		notes: row.notes,
		requestedBy: row.requestedBy,
		createdAt: row.createdAt,
		updatedAt: row.updatedAt,
		createdBy: row.createdBy,
		updatedBy: row.updatedBy,
	}
}

function toTransferLineDto(row: TransferLineRow): TransferLineDto {
	return {
		id: row.id,
		transferId: row.transferId,
		materialId: row.materialId,
		requestedQty: row.requestedQty,
		shippedQty: row.shippedQty,
		shippedCostPrice: row.shippedCostPrice,
		receivedQty: row.receivedQty,
		uomId: row.uomId,
		materialName: row.materialName,
		materialCode: row.materialCode,
		uomCode: row.uomCode,
	}
}

const fromLocation = alias(locations, 'from_location')
const toLocation = alias(locations, 'to_location')
const listItemColumns = {
	...getTableColumns(transferRequests),
	fromLocationName: fromLocation.name,
	toLocationName: toLocation.name,
}

function toTransferListItemDto(
	row: TransferRow & { fromLocationName: string; toLocationName: string },
): TransferListItemDto {
	return {
		...toTransferDto(row),
		fromLocationName: row.fromLocationName,
		toLocationName: row.toLocationName,
	}
}

// ─── Interface ───

export interface ITransferRepo {
	readonly db: DbContext
	findById(id: number, db?: DbContext): Promise<TransferDto | undefined>
	findDetailById(id: number, db?: DbContext): Promise<TransferDetailDto | undefined>
	findPage(
		filter: TransferFilterDto,
		scope: LocationScope,
		db?: DbContext,
	): Promise<WithPaginationResult<TransferListItemDto>>
	insert(data: TransferInsert, db?: DbContext): Promise<EntityRef | undefined>
	updateStatus(
		id: number,
		status: TransferStatusEnum,
		updatedBy: number,
		db?: DbContext,
	): Promise<EntityRef | undefined>
	insertLines(lines: TransferLineInsert[], db?: DbContext): Promise<void>
	findLinesByTransferId(transferId: number, db?: DbContext): Promise<TransferLineDto[]>
	updateLineShipped(lineId: number, shippedCostPrice: string, db?: DbContext): Promise<void>
	updateLineReceivedQty(lineId: number, receivedQty: string, db?: DbContext): Promise<void>
}

// ─── Implementation ───

export class TransferRepo implements ITransferRepo {
	constructor(readonly db: DbContext) {}

	async findById(id: number, db: DbContext = this.db): Promise<TransferDto | undefined> {
		const row = await db
			.select()
			.from(transferRequests)
			.where(eq(transferRequests.id, id))
			.limit(1)
			.then(takeFirst)
		return row ? toTransferDto(row) : undefined
	}

	async findDetailById(
		id: number,
		db: DbContext = this.db,
	): Promise<TransferDetailDto | undefined> {
		const row = await db
			.select(listItemColumns)
			.from(transferRequests)
			.innerJoin(fromLocation, eq(fromLocation.id, transferRequests.fromLocationId))
			.innerJoin(toLocation, eq(toLocation.id, transferRequests.toLocationId))
			.where(eq(transferRequests.id, id))
			.limit(1)
			.then(takeFirst)
		if (!row) return undefined
		const transfer = toTransferListItemDto(row)

		const lines = await this.findLinesByTransferId(id, db)
		return { ...transfer, lines }
	}

	async findPage(
		filter: TransferFilterDto,
		scope: LocationScope,
		db: DbContext = this.db,
	): Promise<WithPaginationResult<TransferListItemDto>> {
		const where = this.#buildWhere(filter, scope)
		const { limit, offset } = toLimitOffset(filter)

		const rows = await db
			.select({
				...listItemColumns,
				rowCount: sql<number>`count(*) over()`.as('row_count'),
			})
			.from(transferRequests)
			.innerJoin(fromLocation, eq(fromLocation.id, transferRequests.fromLocationId))
			.innerJoin(toLocation, eq(toLocation.id, transferRequests.toLocationId))
			.where(where)
			.orderBy(sql`${transferRequests.createdAt} desc`)
			.limit(limit)
			.offset(offset)

		const total = rows[0]?.rowCount ?? 0
		return {
			data: rows.map((row) => toTransferListItemDto(row)),
			meta: buildPaginationMeta(filter.page, filter.limit, total),
		}
	}

	async insert(data: TransferInsert, db: DbContext = this.db): Promise<EntityRef | undefined> {
		const [result] = await db
			.insert(transferRequests)
			.values(data)
			.returning({ id: transferRequests.id })
		return result
	}

	async updateStatus(
		id: number,
		status: TransferStatusEnum,
		updatedBy: number,
		db: DbContext = this.db,
	): Promise<EntityRef | undefined> {
		const [result] = await db
			.update(transferRequests)
			.set({ status, updatedBy, updatedAt: new Date() })
			.where(eq(transferRequests.id, id))
			.returning({ id: transferRequests.id })
		return result
	}

	async insertLines(lines: TransferLineInsert[], db: DbContext = this.db): Promise<void> {
		if (lines.length === 0) return
		await db.insert(transferLines).values(lines)
	}

	async findLinesByTransferId(
		transferId: number,
		db: DbContext = this.db,
	): Promise<TransferLineDto[]> {
		const rows = await db
			.select({
				...getTableColumns(transferLines),
				materialName: materials.name,
				materialCode: materials.code,
				uomCode: uoms.code,
			})
			.from(transferLines)
			.innerJoin(materials, eq(materials.id, transferLines.materialId))
			.innerJoin(uoms, eq(uoms.id, transferLines.uomId))
			.where(eq(transferLines.transferId, transferId))
			.orderBy(transferLines.id)
		return rows.map(toTransferLineDto)
	}

	async updateLineShipped(
		lineId: number,
		shippedCostPrice: string,
		db: DbContext = this.db,
	): Promise<void> {
		await db
			.update(transferLines)
			.set({ shippedQty: sql`${transferLines.requestedQty}`, shippedCostPrice })
			.where(eq(transferLines.id, lineId))
	}

	async updateLineReceivedQty(
		lineId: number,
		receivedQty: string,
		db: DbContext = this.db,
	): Promise<void> {
		await db.update(transferLines).set({ receivedQty }).where(eq(transferLines.id, lineId))
	}

	// ─── Private ───

	#buildWhere(filter: TransferFilterDto, scope: LocationScope) {
		return allOf(
			inScope(scope, transferRequests.fromLocationId, transferRequests.toLocationId),
			eqIf(transferRequests.status, filter.status),
			filter.locationId
				? sql`(${transferRequests.fromLocationId} = ${filter.locationId} OR ${transferRequests.toLocationId} = ${filter.locationId})`
				: undefined,
			filter.dateFrom ? gte(transferRequests.createdAt, filter.dateFrom) : undefined,
			filter.dateTo ? lte(transferRequests.createdAt, filter.dateTo) : undefined,
		)
	}
}
