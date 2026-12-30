import type { DbContext } from '@/infra/database/index.ts'
import type { UnitOfWork } from '@/shared/uow/uow.port.ts'

import { SyncRepo } from './sync.repo.ts'
import { createSyncRoute } from './sync.route.ts'
import { SyncService } from './sync.service.ts'

// ─── Dependencies ───

interface SyncModuleDeps {
	uow: UnitOfWork
}

// ─── Module Factory ───

export function createSyncModule(db: DbContext, deps: SyncModuleDeps) {
	const service = new SyncService({ repo: new SyncRepo(db), uow: deps.uow })
	return { route: createSyncRoute(service), service }
}
