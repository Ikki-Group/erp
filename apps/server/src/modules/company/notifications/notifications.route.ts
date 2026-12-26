import { Elysia } from 'elysia'

import { rbac } from '@/server/plugins/rbac.plugin.ts'
import { zRes } from '@/shared/http/response.schema.ts'
import { res } from '@/shared/http/response.ts'

import { NotificationsDto, NotificationsQueryDto } from './notifications.contract.ts'
import type { NotificationsService } from './notifications.service.ts'

/** Mounted inside the `/company` route group. */
export function createNotificationsRoute(service: NotificationsService) {
	return new Elysia()
		.use(rbac.as('scoped'))
		.get(
			'/notifications',
			async ({ query, actor }) => res.ok(await service.handleGet(query, actor)),
			{
				query: NotificationsQueryDto,
				response: zRes.ok(NotificationsDto),
				// Any session; the service gates each kind by its own permission.
				permission: 'auth.me',
				detail: { summary: 'List derived notifications for the caller' },
			},
		)
}
