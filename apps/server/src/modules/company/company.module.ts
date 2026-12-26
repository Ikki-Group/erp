import type { ModuleDescriptor } from '@/shared/module/registry.ts'

import { createCompanyRepo } from './company.repo.ts'
import { createCompanyRoute } from './company.route.ts'
import { CompanyService } from './company.service.ts'
import { createNotificationsRepo } from './notifications/notifications.repo.ts'
import { NotificationsService } from './notifications/notifications.service.ts'
import { createOverviewRepo } from './overview/overview.repo.ts'
import { OverviewService } from './overview/overview.service.ts'
import { createTrendsRepo } from './trends/trends.repo.ts'
import { TrendsService } from './trends/trends.service.ts'

export interface CompanyApi extends Record<string, unknown> {
	taxRate: {
		getPercent(): Promise<string>
	}
}

export const companyModule: ModuleDescriptor = {
	name: 'company',
	layer: 0,
	dependsOn: [],
	create(ctx) {
		const service = new CompanyService({
			repo: createCompanyRepo(ctx.db),
			uow: ctx.uow,
			cache: ctx.cache,
			audit: ctx.auditPort,
		})
		const api: CompanyApi = {
			taxRate: { getPercent: () => service.getTaxRatePercent() },
		}
		// Business day follows the server TZ (see .env.example); Jakarta is the product default.
		const timeZone = process.env.TZ ?? 'Asia/Jakarta'
		const readModels = {
			overview: new OverviewService(createOverviewRepo(ctx.db, timeZone)),
			trends: new TrendsService(createTrendsRepo(ctx.db, timeZone)),
			notifications: new NotificationsService(createNotificationsRepo(ctx.db, timeZone)),
		}
		return { route: createCompanyRoute(service, readModels), api }
	},
}
