import type { Actor } from '@/shared/auth/actor.ts'
import { BadRequestError } from '@/shared/errors/http-error.ts'

import { TRENDS_MAX_DAYS } from './trends.contract.ts'
import type { TrendsDto, TrendsQueryDto } from './trends.contract.ts'
import type { ITrendsRepo } from './trends.repo.ts'

const DAY_MS = 86_400_000

/** `YYYY-MM-DD` to a day number; the dates are calendar days, so UTC math is exact. */
function dayNumber(date: string): number {
	return Date.parse(`${date}T00:00:00Z`) / DAY_MS
}

function dayString(day: number): string {
	return new Date(day * DAY_MS).toISOString().slice(0, 10)
}

export class TrendsService {
	constructor(private readonly repo: ITrendsRepo) {}

	/**
	 * The route permission is `auth.me` because the web's All-locations mode names
	 * no location; `order.read` is checked here per location instead.
	 */
	async handleGet(query: TrendsQueryDto, actor: Actor): Promise<TrendsDto> {
		if (query.locationId !== undefined) actor.assertCan(query.locationId, 'order.read')
		const scope =
			query.locationId === undefined ? actor.allowedLocations('order.read') : [query.locationId]

		const to = dayNumber(query.to ?? (await this.repo.businessDate()))
		const from = query.from === undefined ? to - 6 : dayNumber(query.from)
		const span = to - from + 1
		if (span < 1 || span > TRENDS_MAX_DAYS) {
			throw new BadRequestError(
				`The range must run forward and span at most ${TRENDS_MAX_DAYS} days`,
				{ code: 'TRENDS_INVALID_RANGE', context: { from: dayString(from), to: dayString(to) } },
			)
		}

		const current = { from: dayString(from), to: dayString(to) }
		const previous = { from: dayString(from - span), to: dayString(from - 1) }
		const [days, summary] = await Promise.all([
			this.repo.findDays(scope, current),
			this.repo.summarize(scope, current, previous),
		])
		return {
			...current,
			days,
			totals: summary.totals,
			previous: { ...previous, ...summary.previous },
			change: summary.change,
		}
	}
}
