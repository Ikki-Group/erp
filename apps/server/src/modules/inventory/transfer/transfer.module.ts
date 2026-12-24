import type { CacheClient } from '@/infra/cache/index.ts'
import type { DbContext } from '@/infra/database/index.ts'
import type { AuditPort } from '@/shared/audit/audit.port.ts'
import type { NumberingPort } from '@/shared/numbering/numbering.port.ts'
import type { UnitOfWork } from '@/shared/uow/uow.port.ts'

import type { StockService } from '@/modules/inventory/stock/stock.service.ts'
import type { LocationApi } from '@/modules/location/index.ts'
import type { MaterialApi } from '@/modules/material/index.ts'

import { TransferRepo } from './transfer.repo.ts'
import { createTransferRoute } from './transfer.route.ts'
import { TransferService } from './transfer.service.ts'

// ─── Dependencies ───

export interface TransferModuleDeps {
	uow: UnitOfWork
	audit: AuditPort
	numbering: NumberingPort
	stockService: StockService
	assignmentService: MaterialApi['assignmentService']
	locationService: LocationApi['service']
}

// ─── Module Factory ───

export function createTransferModule(
	db: DbContext,
	cacheClient: CacheClient,
	deps: TransferModuleDeps,
) {
	const repo = new TransferRepo(db)
	const service = new TransferService(repo, cacheClient, {
		uow: deps.uow,
		audit: deps.audit,
		numbering: deps.numbering,
		stockService: deps.stockService,
		assignmentService: deps.assignmentService,
		locationService: deps.locationService,
	})
	const route = createTransferRoute(service)
	return { route, service }
}
