import { endpoint } from '@/config/endpoint.ts'

import { defineMutation, defineQuery } from '@/lib/api/index.ts'
import { createSuccessResponseSchema, zc } from '@/lib/validation/index.ts'

import {
	CompanyNotificationsDto,
	CompanyNotificationsQueryDto,
	CompanyOverviewDto,
	CompanySettingsDto,
	CompanySettingsUpdateDto,
	CompanyTrendsDto,
	CompanyTrendsQueryDto,
} from './dto/index.ts'

const keys = {
	detail: () => [endpoint.company.settings] as const,
	overview: () => [endpoint.company.overview] as const,
	trends: (query: CompanyTrendsQueryDto) => [endpoint.company.trends, query] as const,
	notifications: (query: CompanyNotificationsQueryDto) =>
		[endpoint.company.notifications, query] as const,
}

// Company settings is a singleton (seeded). The server exposes GET/PUT
// /company/settings — there is no create route.
export const companyDetail = defineQuery({
	method: 'get',
	url: endpoint.company.settings,
	result: createSuccessResponseSchema(CompanySettingsDto),
	queryKey: () => [...keys.detail()],
})

export const companyOverview = defineQuery({
	method: 'get',
	url: endpoint.company.overview,
	result: createSuccessResponseSchema(CompanyOverviewDto),
	queryKey: () => [...keys.overview()],
})

/** Daily orders and revenue for the last 7 business days; `locationId` omitted = all permitted. */
export const companyTrends = defineQuery({
	method: 'get',
	url: endpoint.company.trends,
	query: CompanyTrendsQueryDto,
	result: createSuccessResponseSchema(CompanyTrendsDto),
	queryKey: (query) => [...keys.trends(query)],
})

/** Derived counts of waiting work (ADR-0020); polls like other operational data. */
export const companyNotifications = defineQuery({
	method: 'get',
	url: endpoint.company.notifications,
	query: CompanyNotificationsQueryDto,
	result: createSuccessResponseSchema(CompanyNotificationsDto),
	queryKey: (query) => [...keys.notifications(query)],
	tier: 'volatile',
})

export const companyUpdate = defineMutation({
	method: 'put',
	url: endpoint.company.settings,
	body: CompanySettingsUpdateDto,
	result: createSuccessResponseSchema(zc.RecordId),
	invalidates: [keys.detail()],
})
