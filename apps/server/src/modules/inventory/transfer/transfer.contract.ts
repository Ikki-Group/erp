import { z } from 'zod'

import { zc, zp, zq } from '@/shared/schema/index.ts'

// ─── Enums ───

export const TransferStatusEnum = z.enum(['requested', 'in_transit', 'received', 'cancelled'])
export type TransferStatusEnum = z.infer<typeof TransferStatusEnum>

// ─── Response: Transfer ───

export const TransferDto = z.object({
	id: zp.id,
	transferNo: zp.str,
	fromLocationId: zp.id,
	toLocationId: zp.id,
	status: TransferStatusEnum,
	notes: zp.str.nullable(),
	requestedBy: zp.num.nullable(),
	...zc.AuditBasic.shape,
})
export type TransferDto = z.infer<typeof TransferDto>
/** List and detail header: the transfer plus both location names. */
export const TransferListItemDto = z.object({
	...TransferDto.shape,
	fromLocationName: zp.str,
	toLocationName: zp.str,
})
export type TransferListItemDto = z.infer<typeof TransferListItemDto>

// ─── Response: Transfer Line ───

export const TransferLineDto = z.object({
	id: zp.id,
	transferId: zp.id,
	materialId: zp.id,
	requestedQty: zp.str,
	shippedQty: zp.str.nullable(),
	shippedCostPrice: zp.str.nullable(),
	receivedQty: zp.str.nullable(),
	uomId: zp.id,
	materialName: zp.str,
	materialCode: zp.str,
	uomCode: zp.str,
})
export type TransferLineDto = z.infer<typeof TransferLineDto>

// ─── Response: Transfer Detail (with lines) ───

export const TransferDetailDto = z.object({
	...TransferListItemDto.shape,
	lines: z.array(TransferLineDto),
})
export type TransferDetailDto = z.infer<typeof TransferDetailDto>

// ─── Input: Create ───

const TransferLineInputDto = z.object({
	materialId: z.number().int().positive(),
	qty: z.string().regex(/^\d+(\.\d+)?$/u, 'Must be a positive number'),
	uomId: z.number().int().positive(),
})

export const TransferCreateDto = z.object({
	fromLocationId: z.number().int().positive(),
	toLocationId: z.number().int().positive(),
	notes: zc.strTrimNullable.optional(),
	lines: z.array(TransferLineInputDto).min(1),
})
export type TransferCreateDto = z.infer<typeof TransferCreateDto>

// ─── Input: Ship ───

export const TransferShipDto = z.object({
	transferId: z.number().int().positive(),
})
export type TransferShipDto = z.infer<typeof TransferShipDto>

// ─── Input: Receive ───

const TransferReceiveLineDto = z.object({
	materialId: z.number().int().positive(),
	receivedQty: z.string().regex(/^\d+(\.\d+)?$/u, 'Must be a positive number'),
})

export const TransferReceiveDto = z.object({
	transferId: z.number().int().positive(),
	lines: z.array(TransferReceiveLineDto).min(1),
})
export type TransferReceiveDto = z.infer<typeof TransferReceiveDto>

// ─── Filter: List ───

export const TransferFilterDto = z.object({
	...zq.pagination.shape,
	locationId: z.coerce.number().int().positive().optional(),
	status: TransferStatusEnum.optional(),
	dateFrom: z.coerce.date().optional(),
	dateTo: z.coerce.date().optional(),
})
export type TransferFilterDto = z.infer<typeof TransferFilterDto>

// ─── Query: Detail ───

export const TransferDetailQueryDto = z.object({
	id: z.coerce.number().int().positive(),
})
export type TransferDetailQueryDto = z.infer<typeof TransferDetailQueryDto>
