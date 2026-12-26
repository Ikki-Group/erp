import type { KpiTrend } from '@/components/ikki'

/** Order-count change as a signed difference; counts are integers, so this is plain arithmetic. */
export function orderTrend(today: number, yesterday: number): KpiTrend {
	const diff = today - yesterday
	return {
		label: diff > 0 ? `+${diff}` : diff < 0 ? `−${-diff}` : '0',
		direction: diff > 0 ? 'up' : diff < 0 ? 'down' : 'flat',
		caption: 'vs yesterday',
	}
}

/**
 * The server's 1 dp percent change (`"12.5"`, `"-3.0"`) as a trend, read from
 * the string without number math (ADR-0017). Null means the previous period
 * had nothing to compare against, so no trend is shown.
 */
export function percentTrend(change: string | null, caption: string): KpiTrend | undefined {
	if (change === null) return undefined
	if (/^-?0(\.0+)?$/u.test(change)) return { label: '0%', direction: 'flat', caption }
	return change.startsWith('-')
		? { label: `−${change.slice(1)}%`, direction: 'down', caption }
		: { label: `+${change}%`, direction: 'up', caption }
}
