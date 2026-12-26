import { Elysia } from 'elysia'

import { rbac } from '@/server/plugins/rbac.plugin.ts'
import { zRes } from '@/shared/http/response.schema.ts'
import { res } from '@/shared/http/response.ts'
import { EntityRefDto } from '@/shared/schema/index.ts'

import { CompanySettingsDto, CompanySettingsUpdateDto } from './company.contract.ts'
import type { CompanyService } from './company.service.ts'
import { createNotificationsRoute } from './notifications/notifications.route.ts'
import type { NotificationsService } from './notifications/notifications.service.ts'
import { createOverviewRoute } from './overview/overview.route.ts'
import type { OverviewService } from './overview/overview.service.ts'
import { createTrendsRoute } from './trends/trends.route.ts'
import type { TrendsService } from './trends/trends.service.ts'

/** Read models mounted under `/company`, next to the settings routes. */
interface CompanyReadModels {
	overview: OverviewService
	trends: TrendsService
	notifications: NotificationsService
}

export function createCompanyRoute(service: CompanyService, readModels: CompanyReadModels) {
	return new Elysia({ prefix: '/company', tags: ['Company'] })
		.use(rbac.as('scoped'))
		.use(createOverviewRoute(readModels.overview))
		.use(createTrendsRoute(readModels.trends))
		.use(createNotificationsRoute(readModels.notifications))
		.get('/settings', async () => res.ok(await service.handleGetSettings()), {
			response: zRes.ok(CompanySettingsDto),
			permission: 'company.read',
			detail: { summary: 'Get company settings' },
		})
		.put('/settings', async ({ body, actor }) => res.ok(await service.handleUpdate(body, actor)), {
			body: CompanySettingsUpdateDto,
			response: zRes.ok(EntityRefDto),
			permission: 'company.update',
			detail: { summary: 'Update company settings' },
		})
}
