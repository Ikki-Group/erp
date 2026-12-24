import type { CacheClient } from '@/infra/cache/index.ts'
import type { DbContext } from '@/infra/database/index.ts'
import type { AuditPort } from '@/shared/audit/audit.port.ts'
import type { NumberingPort } from '@/shared/numbering/numbering.port.ts'
import type { UnitOfWork } from '@/shared/uow/uow.port.ts'

import type { CompanyApi } from '@/modules/company/index.ts'
import type { InventoryApi } from '@/modules/inventory/index.ts'
import type { LocationApi } from '@/modules/location/index.ts'
import type { MaterialApi } from '@/modules/material/index.ts'
import type { MenuApi } from '@/modules/menu/index.ts'
import type { PaymentMethodApi } from '@/modules/payment-method/index.ts'
import type { RecipeApi } from '@/modules/recipe/index.ts'
import type { UomApi } from '@/modules/uom/index.ts'

import type { ShiftService } from '../shift/shift.service.ts'
import type { TableService } from '../table/table.service.ts'
import type { VoucherService } from '../voucher/voucher.service.ts'
import { StockDeductor } from './order.deduction.ts'
import { OrderRepo } from './order.repo.ts'
import { createOrderRoute } from './order.route.ts'
import { OrderService } from './order.service.ts'

// ─── Dependencies ───

export interface OrderModuleDeps {
	uow: UnitOfWork
	audit: AuditPort
	numbering: NumberingPort
	shiftService: ShiftService
	tableService: TableService
	voucherService: VoucherService
	paymentMethodService: PaymentMethodApi['service']
	companyApi: CompanyApi
	menuItemDetail: MenuApi['itemDetail']
	locationService: LocationApi['service']
	recipeService: RecipeApi['service']
	inventoryApi: InventoryApi['stock']
	uomService: UomApi['service']
	materialService: MaterialApi['service']
}

// ─── Module Factory ───

export function createOrderModule(db: DbContext, cacheClient: CacheClient, deps: OrderModuleDeps) {
	const repo = new OrderRepo(db)
	const stockDeductor = new StockDeductor({
		recipeService: deps.recipeService,
		inventoryApi: deps.inventoryApi,
		uomService: deps.uomService,
		materialService: deps.materialService,
	})
	const service = new OrderService(repo, cacheClient, { ...deps, stockDeductor })
	const route = createOrderRoute(service)
	return { route, service }
}
