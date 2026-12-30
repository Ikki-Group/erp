import type { DbContext } from '@/infra/database/index.ts'
import type { UnitOfWork } from '@/shared/uow/uow.port.ts'

import type { OrderService } from '../order/order.service.ts'
import type { ShiftService } from '../shift/shift.service.ts'
import { createPushHandlers } from './sync.push.ts'
import { SyncRepo } from './sync.repo.ts'
import { createSyncRoute } from './sync.route.ts'
import { SyncService } from './sync.service.ts'

// ─── Dependencies ───

interface SyncModuleDeps {
	uow: UnitOfWork
	shiftService: ShiftService
	orderService: OrderService
}

// ─── Module Factory ───

export function createSyncModule(db: DbContext, deps: SyncModuleDeps) {
	const service = new SyncService({
		repo: new SyncRepo(db),
		uow: deps.uow,
		push: createPushHandlers({
			shiftService: deps.shiftService,
			orderService: deps.orderService,
		}),
	})
	return { route: createSyncRoute(service), service }
}
