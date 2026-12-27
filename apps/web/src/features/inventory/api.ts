import { endpoint } from '@/config/endpoint.ts'

import { createQueryKeys, defineMutation, defineQuery } from '@/lib/api/index.ts'
import {
	createPaginatedResponseSchema,
	createSuccessResponseSchema,
	zc,
} from '@/lib/validation/index.ts'

import {
	StockBalanceDto,
	StockBalanceFilterDto,
	StockMovementDto,
	StockMovementFilterDto,
	StockSummaryDto,
	StockSummaryQueryDto,
	TransferCreateDto,
	TransferDetailDto,
	TransferListItemDto,
	TransferFilterDto,
	TransferReceiveDto,
	TransferShipDto,
	OpnameCompleteDto,
	OpnameCreateDto,
	OpnameDetailDto,
	OpnameDto,
	OpnameFilterDto,
	OpnameUpdateCountsDto,
	ReceivingConfirmDto,
	ReceivingCreateDto,
	ReceivingDetailDto,
	ReceivingListItemDto,
	ReceivingFilterDto,
} from './dto/index.ts'

// ─── Stock Query Keys ───

export const stockKeys = createQueryKeys('inventory', 'stock')
export const movementKeys = createQueryKeys('inventory', 'movement')

// ─── Balance List ───

export const stockBalanceList = defineQuery({
	method: 'get',
	url: endpoint.inventory.stock.list,
	query: StockBalanceFilterDto,
	result: createPaginatedResponseSchema(StockBalanceDto),
	queryKey: (query) => stockKeys.list(query),
})

// ─── Summary ───

export const stockSummary = defineQuery({
	method: 'get',
	url: endpoint.inventory.stock.summary,
	query: StockSummaryQueryDto,
	result: createSuccessResponseSchema(StockSummaryDto),
	// Under `stockKeys.lists()` so every stock-changing mutation refreshes it with the list.
	queryKey: (query) => stockKeys.custom('list', 'summary', query),
})

// ─── Movement List ───

export const stockMovementList = defineQuery({
	method: 'get',
	url: endpoint.inventory.stock.movements,
	query: StockMovementFilterDto,
	result: createPaginatedResponseSchema(StockMovementDto),
	queryKey: (query) => movementKeys.list(query),
})

// ─── Transfer Keys ───

const transferUrls = endpoint.inventory.transfer

const transferKeys = {
	lists: () => [transferUrls.list] as const,
	list: (query?: unknown) => [transferUrls.list, query ?? null] as const,
	details: () => [transferUrls.detail] as const,
	detail: (query?: unknown) => [transferUrls.detail, query ?? null] as const,
}

// ─── Transfer List ───

const transferList = defineQuery({
	method: 'get',
	url: transferUrls.list,
	query: TransferFilterDto,
	result: createPaginatedResponseSchema(TransferListItemDto),
	queryKey: (query) => transferKeys.list(query),
})

// ─── Transfer Detail ───

const transferDetail = defineQuery({
	method: 'get',
	url: transferUrls.detail,
	query: zc.RecordId,
	result: createSuccessResponseSchema(TransferDetailDto),
	queryKey: (query) => transferKeys.detail(query),
})

// ─── Transfer Create ───

const transferCreate = defineMutation({
	method: 'post',
	url: transferUrls.create,
	body: TransferCreateDto,
	result: createSuccessResponseSchema(zc.RecordId),
	invalidates: [transferKeys.lists()],
})

// ─── Transfer Ship ───

const transferInvalidationKeys = [
	transferKeys.lists(),
	transferKeys.details(),
	stockKeys.lists(),
	movementKeys.lists(),
	[endpoint.audit.byEntity],
	[endpoint.audit.list],
]

const transferShip = defineMutation({
	method: 'post',
	url: transferUrls.ship,
	body: TransferShipDto,
	result: createSuccessResponseSchema(zc.RecordId),
	invalidates: transferInvalidationKeys,
})

// ─── Transfer Receive ───

const transferReceive = defineMutation({
	method: 'post',
	url: transferUrls.receive,
	body: TransferReceiveDto,
	result: createSuccessResponseSchema(zc.RecordId),
	invalidates: transferInvalidationKeys,
})

// ─── Export ───

export const transferResource = {
	keys: transferKeys,
	/** Reconcile readers when a fresh read confirms a previously uncertain write succeeded. */
	invalidationKeys: transferInvalidationKeys,
	list: transferList,
	detail: transferDetail,
	create: transferCreate,
	ship: transferShip,
	receive: transferReceive,
}

// ─── Opname Keys ───

const opnameUrls = endpoint.inventory.opname

const opnameKeys = {
	lists: () => [opnameUrls.list] as const,
	list: (query?: unknown) => [opnameUrls.list, query ?? null] as const,
	details: () => [opnameUrls.detail] as const,
	detail: (query?: unknown) => [opnameUrls.detail, query ?? null] as const,
}

// ─── Opname List ───

const opnameList = defineQuery({
	method: 'get',
	url: opnameUrls.list,
	query: OpnameFilterDto,
	result: createPaginatedResponseSchema(OpnameDto),
	queryKey: (query) => opnameKeys.list(query),
})

// ─── Opname Detail ───

const opnameDetail = defineQuery({
	method: 'get',
	url: opnameUrls.detail,
	query: zc.RecordId,
	result: createSuccessResponseSchema(OpnameDetailDto),
	queryKey: (query) => opnameKeys.detail(query),
})

// ─── Opname Create ───

const opnameCreate = defineMutation({
	method: 'post',
	url: opnameUrls.create,
	body: OpnameCreateDto,
	result: createSuccessResponseSchema(zc.RecordId),
	invalidates: [opnameKeys.lists()],
})

// ─── Opname Update Counts ───

const opnameUpdateCounts = defineMutation({
	method: 'put',
	url: opnameUrls.counts,
	body: OpnameUpdateCountsDto,
	result: createSuccessResponseSchema(zc.RecordId),
	invalidates: [
		opnameKeys.lists(),
		opnameKeys.details(),
		[endpoint.audit.byEntity],
		[endpoint.audit.list],
	],
})

// ─── Opname Complete ───

const opnameInvalidationKeys = [
	opnameKeys.lists(),
	opnameKeys.details(),
	stockKeys.lists(),
	movementKeys.lists(),
	[endpoint.audit.byEntity],
	[endpoint.audit.list],
]

const opnameComplete = defineMutation({
	method: 'post',
	url: opnameUrls.complete,
	body: OpnameCompleteDto,
	result: createSuccessResponseSchema(zc.RecordId),
	invalidates: opnameInvalidationKeys,
})

// ─── Export ───

export const opnameResource = {
	keys: opnameKeys,
	invalidationKeys: opnameInvalidationKeys,
	list: opnameList,
	detail: opnameDetail,
	create: opnameCreate,
	updateCounts: opnameUpdateCounts,
	complete: opnameComplete,
}

// ─── Receiving Keys ───

const receivingUrls = endpoint.inventory.receiving

const receivingKeys = {
	lists: () => [receivingUrls.list] as const,
	list: (query?: unknown) => [receivingUrls.list, query ?? null] as const,
	details: () => [receivingUrls.detail] as const,
	detail: (query?: unknown) => [receivingUrls.detail, query ?? null] as const,
}

// ─── Receiving List ───

const receivingList = defineQuery({
	method: 'get',
	url: receivingUrls.list,
	query: ReceivingFilterDto,
	result: createPaginatedResponseSchema(ReceivingListItemDto),
	queryKey: (query) => receivingKeys.list(query),
})

// ─── Receiving Detail ───

const receivingDetail = defineQuery({
	method: 'get',
	url: receivingUrls.detail,
	query: zc.RecordId,
	result: createSuccessResponseSchema(ReceivingDetailDto),
	queryKey: (query) => receivingKeys.detail(query),
})

// ─── Receiving Create ───

const receivingCreate = defineMutation({
	method: 'post',
	url: receivingUrls.create,
	body: ReceivingCreateDto,
	result: createSuccessResponseSchema(zc.RecordId),
	invalidates: [receivingKeys.lists(), stockKeys.lists()],
})

// ─── Receiving Confirm ───

const receivingInvalidationKeys = [
	receivingKeys.lists(),
	receivingKeys.details(),
	stockKeys.lists(),
	movementKeys.lists(),
	[endpoint.audit.byEntity],
	[endpoint.audit.list],
]

const receivingConfirm = defineMutation({
	method: 'post',
	url: receivingUrls.confirm,
	body: ReceivingConfirmDto,
	result: createSuccessResponseSchema(zc.RecordId),
	invalidates: receivingInvalidationKeys,
})

// ─── Export ───

export const receivingResource = {
	keys: receivingKeys,
	/** Reconcile readers when a fresh read confirms a previously uncertain write succeeded. */
	invalidationKeys: receivingInvalidationKeys,
	list: receivingList,
	detail: receivingDetail,
	create: receivingCreate,
	confirm: receivingConfirm,
}
