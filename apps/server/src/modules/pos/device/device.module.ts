import type { DbContext } from '@/infra/database/index.ts'
import type { AuditPort } from '@/shared/audit/audit.port.ts'
import type { UnitOfWork } from '@/shared/uow/uow.port.ts'

import type { LocationApi } from '@/modules/location/index.ts'

import { DeviceRepo } from './device.repo.ts'
import { createDeviceRoute } from './device.route.ts'
import { DeviceService } from './device.service.ts'

// ─── Dependencies ───

export interface DeviceModuleDeps {
	locationService: LocationApi['service']
	uow: UnitOfWork
	audit: AuditPort
}

// ─── Module Factory ───

export function createDeviceModule(db: DbContext, deps: DeviceModuleDeps) {
	const repo = new DeviceRepo(db)
	const service = new DeviceService({ repo, ...deps })
	const route = createDeviceRoute(service)
	return { route, service }
}
