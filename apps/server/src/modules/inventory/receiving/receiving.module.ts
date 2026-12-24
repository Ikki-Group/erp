import type { CacheClient } from '@/infra/cache/index.ts'
import type { DbContext } from '@/infra/database/index.ts'
import type { AuditPort } from '@/shared/audit/audit.port.ts'
import type { NumberingPort } from '@/shared/numbering/numbering.port.ts'
import type { UnitOfWork } from '@/shared/uow/uow.port.ts'

import type { StockService } from '@/modules/inventory/stock/stock.service.ts'
import type { LocationApi } from '@/modules/location/index.ts'
import type { MaterialApi } from '@/modules/material/index.ts'
import type { SupplierApi } from '@/modules/supplier/index.ts'
import type { UomApi } from '@/modules/uom/index.ts'

import { ReceivingRepo } from './receiving.repo.ts'
import { createReceivingRoute } from './receiving.route.ts'
import { ReceivingService } from './receiving.service.ts'

// ─── Dependencies ───

export interface ReceivingModuleDeps {
	uow: UnitOfWork
	audit: AuditPort
	numbering: NumberingPort
	stockService: StockService
	assignmentService: MaterialApi['assignmentService']
	locationService: LocationApi['service']
	materialService: MaterialApi['service']
	supplierService: SupplierApi['service']
	uomService: UomApi['service']
}

// ─── Module Factory ───

export function createReceivingModule(
	db: DbContext,
	cacheClient: CacheClient,
	deps: ReceivingModuleDeps,
) {
	const repo = new ReceivingRepo(db)
	const service = new ReceivingService(repo, cacheClient, {
		uow: deps.uow,
		audit: deps.audit,
		numbering: deps.numbering,
		stockService: deps.stockService,
		assignmentService: deps.assignmentService,
		locationService: deps.locationService,
		materialService: deps.materialService,
		supplierService: deps.supplierService,
		uomService: deps.uomService,
	})
	const route = createReceivingRoute(service)
	return { route, service }
}
