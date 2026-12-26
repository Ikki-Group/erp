import { Elysia } from 'elysia'

import { rbac } from '@/server/plugins/rbac.plugin.ts'
import { zRes } from '@/shared/http/response.schema.ts'
import { res } from '@/shared/http/response.ts'

import { TrendsDto, TrendsQueryDto } from './trends.contract.ts'
import type { TrendsService } from './trends.service.ts'

/** Mounted inside the `/company` route group. */
export function createTrendsRoute(service: TrendsService) {
	return new Elysia()
		.use(rbac.as('scoped'))
		.get('/trends', async ({ query, actor }) => res.ok(await service.handleGet(query, actor)), {
			query: TrendsQueryDto,
			response: zRes.ok(TrendsDto),
			// Any session; the service checks `order.read` per location.
			permission: 'auth.me',
			detail: { summary: 'Get daily sales trends with the previous period' },
		})
}
