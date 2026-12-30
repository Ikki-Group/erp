import { Elysia } from 'elysia'

import { deviceAuth } from '@/server/plugins/device-auth.plugin.ts'
import { zRes } from '@/shared/http/response.schema.ts'
import { res } from '@/shared/http/response.ts'

import { SyncPullDto, SyncPullQueryDto, SyncPushBodyDto, SyncPushDto } from './sync.contract.ts'
import type { SyncService } from './sync.service.ts'

// ─── Route Factory ───

export function createSyncRoute(service: SyncService) {
	return new Elysia({ prefix: '/sync', tags: ['POS Sync'] })
		.use(deviceAuth)
		.get(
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
		.post(
			'/push',
			async ({ device, location, body }) => {
				const result = await service.handlePush({ device, location }, body)
				return res.ok(result)
			},
			{
				device: true,
				body: SyncPushBodyDto,
				response: zRes.ok(SyncPushDto),
				detail: {
					summary: 'Push outbox entries',
					description:
						"Up to 50 outbox entries in `seq` order, each applied in its own transaction and idempotent by `clientId` (a repeat answers `duplicate` with the same `serverId`). The cashier is checked per entry at the device's Store. A refused entry (malformed payload, unknown cashier, missing permission, a rule such as `SHIFT_ORDERS_MISSING`, or `DEVICE_REVOKED` mid-batch) is returned as `stoppedAt`: earlier entries are committed, later ones were not tried. Payloads: `shift.open` `{ openingCash, openedAt }`; `shift.close` (clientId = the shift's) `{ closingCash, closedAt, notes?, orderClientIds }`. Amounts are whole decimal strings, times ISO 8601.",
				},
			},
		)
}
