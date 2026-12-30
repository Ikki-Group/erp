import { Elysia } from 'elysia'

import { deviceAuth } from '@/server/plugins/device-auth.plugin.ts'
import { rateLimitPlugin } from '@/server/plugins/rate-limit.plugin.ts'
import { rbac } from '@/server/plugins/rbac.plugin.ts'
import { zRes } from '@/shared/http/response.schema.ts'
import { res } from '@/shared/http/response.ts'
import { EntityRefDto, z } from '@/shared/schema/index.ts'

import {
	DeviceCreateDto,
	DeviceDto,
	DeviceFilterDto,
	DeviceIdParamDto,
	DevicePairingCodeDto,
	DevicePairingDto,
	DevicePairingResultDto,
	PairedDeviceDto,
} from './device.contract.ts'
import type { DeviceService } from './device.service.ts'

// ─── Route Factory ───

export function createDeviceRoute(service: DeviceService) {
	return (
		new Elysia({ tags: ['POS Devices'] })
			.use(rateLimitPlugin({ name: 'pos-device-pairing' }))
			.use(deviceAuth)
			// ─── Tablet: public pairing exchange (rate-limited like login) ───
			.post(
				'/device-pairing',
				async ({ body }) => {
					const result = await service.handlePair(body)
					return res.ok(result)
				},
				{
					body: DevicePairingDto,
					rateLimit: true,
					response: zRes.ok(DevicePairingResultDto),
					detail: {
						summary: 'Pair a device',
						description:
							"Exchanges a one-time pairing code (case and hyphens ignored) for the device credential. Unknown or used code: 401 `DEVICE_PAIRING_CODE_INVALID`; expired: 401 `DEVICE_PAIRING_CODE_EXPIRED`. With `hasUnsyncedEntries` true and a `previousDeviceId` other than the code's device: 409 `DEVICE_PAIRING_OTHER_DEVICE`, and the code stays unused.",
					},
				},
			)
			// ─── Tablet: device-authenticated ───
			.get('/device/me', ({ device, location }) => res.ok(service.handleMe({ device, location })), {
				device: true,
				response: zRes.ok(PairedDeviceDto),
				detail: {
					summary: 'Get the calling device',
					description:
						'The paired device and its Store. 401 `DEVICE_UNAUTHORIZED` for an unknown or replaced credential, 403 `DEVICE_REVOKED` once revoked.',
				},
			})
			// ─── Web: owner device management ───
			.use(rbac)
			.get(
				'/devices',
				async ({ query }) => {
					const result = await service.handleList(query)
					return res.ok(result)
				},
				{
					query: DeviceFilterDto,
					permission: 'device.read',
					response: zRes.ok(z.array(DeviceDto)),
					detail: { summary: 'List devices at a store' },
				},
			)
			.post(
				'/devices',
				async ({ body, actor }) => {
					const result = await service.handleCreate(body, actor)
					return res.ok(result)
				},
				{
					body: DeviceCreateDto,
					permission: 'device.pair',
					response: zRes.ok(DevicePairingCodeDto),
					detail: {
						summary: 'Register a device',
						description:
							'Assigns the next free device code and returns a pairing code valid for 15 minutes. The code is shown only in this response.',
					},
				},
			)
			.post(
				'/devices/:id/pairing-code',
				async ({ params, actor }) => {
					const result = await service.handleIssuePairingCode(params.id, actor)
					return res.ok(result)
				},
				{
					params: DeviceIdParamDto,
					permission: 'device.pair',
					response: zRes.ok(DevicePairingCodeDto),
					detail: {
						summary: 'Issue a new pairing code',
						description:
							'Re-pair: the device keeps its code, its current credential stops working at once.',
					},
				},
			)
			.post(
				'/devices/:id/revoke',
				async ({ params, actor }) => {
					const result = await service.handleRevoke(params.id, actor)
					return res.ok(result)
				},
				{
					params: DeviceIdParamDto,
					permission: 'device.revoke',
					response: zRes.ok(EntityRefDto),
					detail: { summary: 'Revoke a device' },
				},
			)
	)
}
