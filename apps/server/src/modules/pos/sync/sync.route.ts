import { Elysia } from 'elysia'

import { deviceAuth } from '@/server/plugins/device-auth.plugin.ts'
import { zRes } from '@/shared/http/response.schema.ts'
import { res } from '@/shared/http/response.ts'

import { SyncPullDto, SyncPullQueryDto } from './sync.contract.ts'
import type { SyncService } from './sync.service.ts'

// ─── Route Factory ───

export function createSyncRoute(service: SyncService) {
	return new Elysia({ prefix: '/sync', tags: ['POS Sync'] }).use(deviceAuth).get(
		'/pull',
		async ({ device, location, query }) => {
			const result = await service.handlePull({ device, location }, query)
			return res.ok(result)
		},
		{
			device: true,
			query: SyncPullQueryDto,
			response: zRes.ok(SyncPullDto),
			detail: {
				summary: 'Pull Store data',
				description:
					"Everything the device's Store needs offline. Without `cursor`: a full snapshot (`full: true`), replace local copies. With the previous pull's `cursor`: only rows changed since, plus `tombstones` for deleted rows; apply tombstones first, then upsert. `staff`, `paymentMethods` and `settings` are always sent whole. Records the device's last sync time.",
			},
		},
	)
}
