import { Elysia } from 'elysia'

import { authPlugin } from '@/server/plugins/auth.plugin.ts'
import { rbac } from '@/server/plugins/rbac.plugin.ts'
import { zRes } from '@/shared/http/response.schema.ts'
import { res } from '@/shared/http/response.ts'
import { EntityRefDto } from '@/shared/schema/index.ts'

import {
	TransferCreateDto,
	TransferDetailDto,
	TransferDetailQueryDto,
	TransferListItemDto,
	TransferFilterDto,
	TransferReceiveDto,
	TransferShipDto,
} from './transfer.contract.ts'
import type { TransferService } from './transfer.service.ts'

// ─── Route Factory ───

export function createTransferRoute(service: TransferService) {
	return new Elysia({ prefix: '/transfer', tags: ['Transfers'] })
		.use(authPlugin)
		.use(rbac)

		.get(
			'/list',
			async ({ query, actor }) => {
				const result = await service.handleList(query, actor)
				return res.paginated(result)
			},
			{
				query: TransferFilterDto,
				response: zRes.paginated(TransferListItemDto),
				permission: 'transfer.read',
				detail: { summary: 'List transfers' },
			},
		)
		.get(
			'/detail',
			async ({ query, actor }) => {
				const result = await service.handleDetail(query.id, actor)
				return res.ok(result)
			},
			{
				query: TransferDetailQueryDto,
				response: zRes.ok(TransferDetailDto),
				permission: 'transfer.read',
				detail: { summary: 'Get transfer detail' },
			},
		)
		.post(
			'/create',
			async ({ body, actor }) => {
				const result = await service.handleCreate(body, actor)
				return res.created(result)
			},
			{
				body: TransferCreateDto,
				auth: true,
				permission: 'transfer.create',
				detail: {
					summary: 'Create a transfer request',
					description:
						'Authorized at the source location; the destination may be any other location and authorizes the receive step. Materials must be assigned to both locations. Creates the transfer as `requested`; no stock moves yet.',
				},
				response: zRes.created(EntityRefDto),
			},
		)
		.post(
			'/ship',
			async ({ body, actor }) => {
				const result = await service.handleShip(body, actor)
				return res.ok(result)
			},
			{
				body: TransferShipDto,
				auth: true,
				permission: 'transfer.ship',
				detail: {
					summary: 'Ship a transfer',
					description:
						'Authorized at the source location. Requested only: deducts the requested quantity of every line from source stock (`transfer_out`) and sets the status to `in_transit`.',
				},
				response: zRes.ok(EntityRefDto),
			},
		)
		.post(
			'/receive',
			async ({ body, actor }) => {
				const result = await service.handleReceive(body, actor)
				return res.ok(result)
			},
			{
				body: TransferReceiveDto,
				auth: true,
				permission: 'transfer.receive',
				detail: {
					summary: 'Receive a transfer',
					description:
						'Authorized at the destination location. In-transit only. Line `receivedQty` values are deltas added to the quantity already received, and the total may not exceed the requested quantity. Each delta is posted as `transfer_in` at the shipped cost; the transfer becomes `received` once every line is fully received, otherwise stays `in_transit` (partial receipts allowed).',
				},
				response: zRes.ok(EntityRefDto),
			},
		)
}
