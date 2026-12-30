import { Elysia } from 'elysia'

import type { createDeviceModule } from './device/device.module.ts'
import type { createOrderModule } from './order/order.module.ts'
import type { createShiftModule } from './shift/shift.module.ts'
import type { createTableModule } from './table/table.module.ts'
import type { createVoucherModule } from './voucher/voucher.module.ts'

// ─── Aggregate Route ───

type VoucherModule = ReturnType<typeof createVoucherModule>
type ShiftModule = ReturnType<typeof createShiftModule>
type TableModule = ReturnType<typeof createTableModule>
type OrderModule = ReturnType<typeof createOrderModule>
type DeviceModule = ReturnType<typeof createDeviceModule>

export function createPosRoute(modules: {
	voucher: VoucherModule
	shift: ShiftModule
	table: TableModule
	order: OrderModule
	device: DeviceModule
}) {
	return new Elysia({ prefix: '/pos' })
		.use(modules.voucher.route)
		.use(modules.shift.route)
		.use(modules.table.route)
		.use(modules.order.route)
		.use(modules.device.route)
}
