import type { LocationScope } from '@/infra/database/index.ts'
import type { Actor } from '@/shared/auth/actor.ts'

import { NotificationKindEnum } from './notifications.contract.ts'
import type {
	NotificationDto,
	NotificationsDto,
	NotificationsQueryDto,
} from './notifications.contract.ts'
import type { INotificationsRepo, LocationCount } from './notifications.repo.ts'

const KIND_ORDER = new Map(NotificationKindEnum.options.map((kind, index) => [kind, index]))

/** The actor's scope for `permission`, narrowed to `locationId` when one is named. */
function scopeFor(actor: Actor, permission: string, locationId: number | undefined): LocationScope {
	const allowed = actor.allowedLocations(permission)
	if (locationId === undefined) return allowed
	return allowed === null || allowed.includes(locationId) ? [locationId] : []
}

function itemsOf(kind: NotificationKindEnum, rows: LocationCount[]): NotificationDto[] {
	return rows.filter((r) => r.count > 0).map((r) => ({ kind, ...r }))
}

/**
 * Notifications are derived from existing records (ADR-0020). Each kind is gated
 * by the permission that acts on it, per location, so the route uses `auth.me`
 * and a caller only sees counts at locations where they can resolve them.
 */
export class NotificationsService {
	constructor(private readonly repo: INotificationsRepo) {}

	async handleGet(query: NotificationsQueryDto, actor: Actor): Promise<NotificationsDto> {
		const scope = (permission: string) => scopeFor(actor, permission, query.locationId)
		const [stock, transfers, receivings, opnames, shifts, flagged] = await Promise.all([
			this.repo.countStock(scope('stock.read')),
			this.repo.countIncomingTransfers(scope('transfer.receive')),
			this.repo.countDraftReceivings(scope('receiving.confirm')),
			this.repo.countDraftOpnames(scope('opname.complete')),
			this.repo.countStaleShifts(scope('shift.close-other')),
			this.repo.countFlaggedOrders(scope('order.review')),
		])
		const items = [
			...stock.flatMap(({ negative, out, low, ...site }) => [
				...itemsOf('negative_stock', [{ ...site, count: negative }]),
				...itemsOf('out_of_stock', [{ ...site, count: out }]),
				...itemsOf('low_stock', [{ ...site, count: low }]),
			]),
			...itemsOf('transfer_incoming', transfers),
			...itemsOf('draft_receiving', receivings),
			...itemsOf('draft_opname', opnames),
			...itemsOf('stale_shift', shifts),
			...itemsOf('flagged_order', flagged),
		]
		items.sort(
			(a, b) =>
				(KIND_ORDER.get(a.kind) ?? 0) - (KIND_ORDER.get(b.kind) ?? 0) ||
				a.locationName.localeCompare(b.locationName),
		)
		return { items }
	}
}
