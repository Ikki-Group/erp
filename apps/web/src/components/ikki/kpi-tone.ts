// Kept apart from kpi-strip.tsx so the app shell can use the tones without pulling in recharts.
export type KpiTone = 'default' | 'success' | 'warning' | 'info' | 'destructive'

/** Icon tint per tone. Shared with `DataCard` so cards and KPI tiles read as one family. */
export const KPI_TONE_CLASS: Record<KpiTone, string> = {
	default: 'text-primary',
	success: 'text-success',
	warning: 'text-warning',
	info: 'text-info',
	destructive: 'text-destructive',
}
