import { describe, expect, it } from 'vitest'

import { orderTrend, percentTrend } from './trends.ts'

describe('orderTrend', () => {
	it('signs the difference and picks the direction', () => {
		expect(orderTrend(5, 2)).toEqual({ label: '+3', direction: 'up', caption: 'vs yesterday' })
		expect(orderTrend(1, 4)).toEqual({ label: '−3', direction: 'down', caption: 'vs yesterday' })
		expect(orderTrend(0, 0)).toEqual({ label: '0', direction: 'flat', caption: 'vs yesterday' })
	})
})

describe('percentTrend', () => {
	it('reads the server percent string', () => {
		expect(percentTrend('12.5', 'vs last week')).toEqual({
			label: '+12.5%',
			direction: 'up',
			caption: 'vs last week',
		})
		expect(percentTrend('-3.0', 'c')).toEqual({ label: '−3.0%', direction: 'down', caption: 'c' })
		expect(percentTrend('0.0', 'c')).toEqual({ label: '0%', direction: 'flat', caption: 'c' })
		expect(percentTrend('-0.0', 'c')?.direction).toBe('flat')
	})

	it('shows no trend without a previous period', () => {
		expect(percentTrend(null, 'c')).toBeUndefined()
	})
})
