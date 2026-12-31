import type { ReactNode } from 'react'

import { useQuery } from '@tanstack/react-query'
import { createFileRoute, Link, useNavigate } from '@tanstack/react-router'

import { cn } from 'cn'
import { PencilIcon } from 'lucide-react'

import { KpiStrip, KpiTile, SettingsGroup, SettingsRow } from '@/components/ikki'
import { DetailBoundary, DetailPage, DetailSection } from '@/components/shared'
import { CurrencyDisplay } from '@/components/shared/currency-display'
import { PageError } from '@/components/shared/page-error'
import { usePermissionCheck } from '@/components/shared/permission-gate'
import { StatusBadge } from '@/components/shared/status-badge'

import { Button } from '@/components/ui/button'

import { companyDetail, companyOverview } from '@/features/company/api.ts'
import type { CompanyOverviewDto, CompanySettingsDto } from '@/features/company/dto/index.ts'

export const Route = createFileRoute('/_authenticated/settings/company/')({
	staticData: { anyOf: ['company.read'] },
	component: CompanyOverviewPage,
})

function CompanyOverviewPage() {
	const canRead = usePermissionCheck({ permission: 'company.read' })
	const canUpdate = usePermissionCheck({ permission: 'company.update' })
	const settingsQuery = useQuery(
		companyDetail.queryOptions({ retry: false, enabled: canRead, throwOnError: false }),
	)
	const overviewQuery = useQuery(
		companyOverview.queryOptions({ retry: false, enabled: canRead, throwOnError: false }),
	)

	if (!canRead) {
		return <PageError title="No access" message="You need permission to view the company." />
	}

	return (
		<DetailBoundary query={settingsQuery} error={renderError}>
			{(settings) => (
				<DetailPage title={settings.data.name} actions={canUpdate ? <EditButton /> : undefined}>
					<ProfileDetails settings={settings.data} />
					<DetailBoundary query={overviewQuery} error={renderError}>
						{(overview) => (
							<OverviewBody
								overview={overview.data}
								currencySymbol={settings.data.currencySymbol}
							/>
						)}
					</DetailBoundary>
				</DetailPage>
			)}
		</DetailBoundary>
	)
}

function renderError(_error: Error, retry: () => void) {
	return <PageError title="Could not load company overview" onRetry={retry} />
}

function EditButton() {
	const navigate = useNavigate()
	return (
		<Button onClick={() => navigate({ to: '/settings/company/edit' })}>
			<PencilIcon />
			Edit
		</Button>
	)
}

function ProfileDetails({ settings }: { settings: CompanySettingsDto }) {
	const empty = <span className="text-muted-foreground">—</span>
	return (
		<>
			<DetailSection title="Identity" description="Shown on receipts and documents.">
				<SettingsGroup>
					<SettingsRow label="Name">
						<span className="font-medium">{settings.name}</span>
					</SettingsRow>
					<SettingsRow label="Address">{settings.address || empty}</SettingsRow>
					<SettingsRow label="Phone">{settings.phone || empty}</SettingsRow>
					<SettingsRow label="Email">{settings.email || empty}</SettingsRow>
				</SettingsGroup>
			</DetailSection>
			<DetailSection title="Tax and currency" description="Applied to every order.">
				<SettingsGroup>
					<SettingsRow label="Tax ID">{settings.taxId || empty}</SettingsRow>
					<SettingsRow label="Tax rate">{`${settings.taxRate}%`}</SettingsRow>
					<SettingsRow label="Currency">{`${settings.currencyCode} (${settings.currencySymbol})`}</SettingsRow>
				</SettingsGroup>
			</DetailSection>
			<DetailSection title="Receipt" description="Printed below the order total.">
				<SettingsGroup>
					<SettingsRow label="Footer text">{settings.receiptFooter || empty}</SettingsRow>
				</SettingsGroup>
			</DetailSection>
			<DetailSection
				title="POS tablets"
				description="How long a tablet may go without syncing with the server."
			>
				<SettingsGroup>
					<SettingsRow label="Warn after">{plural(settings.offlineWarnHours, 'hour')}</SettingsRow>
					<SettingsRow label="Block new orders after">
						{plural(settings.offlineBlockHours, 'hour')}
					</SettingsRow>
				</SettingsGroup>
			</DetailSection>
		</>
	)
}
function OverviewBody({
	overview,
	currencySymbol,
}: {
	overview: CompanyOverviewDto
	currencySymbol: string
}) {
	const navigate = useNavigate()
	const { locations, people } = overview
	return (
		<>
			<KpiStrip>
				<KpiTile
					label="Locations"
					value={locations.total}
					description={`${plural(locations.stores, 'store')}, ${plural(locations.warehouses, 'warehouse')}, ${locations.inactive} inactive`}
				/>
				{people && (
					<>
						<KpiTile
							label="People"
							value={people.activeUsers}
							description={`Active users, ${people.inactiveUsers} inactive`}
							onClick={() => navigate({ to: '/settings/access-control', search: { tab: 'users' } })}
						/>
						<KpiTile
							label="No access"
							value={people.usersWithoutAccess}
							description="Active users with no assignment"
							tone={people.usersWithoutAccess > 0 ? 'warning' : 'default'}
						/>
						<KpiTile
							label="Roles"
							value={people.roles}
							onClick={() => navigate({ to: '/settings/access-control', search: { tab: 'roles' } })}
						/>
					</>
				)}
			</KpiStrip>
			<DetailSection
				title="Business locations"
				layout="stacked"
				description={`Business day ${overview.businessDate}`}
			>
				<ul className="space-y-3">
					{overview.sites.map((site) => (
						<SiteRow key={site.id} site={site} currencySymbol={currencySymbol} />
					))}
				</ul>
			</DetailSection>
		</>
	)
}

function plural(count: number, noun: string): string {
	return `${count} ${noun}${count === 1 ? '' : 's'}`
}

function SiteRow({
	site,
	currencySymbol,
}: {
	site: CompanyOverviewDto['sites'][number]
	currencySymbol: string
}) {
	return (
		<article className="rounded-xl border border-border bg-card p-4 transition-colors hover:border-foreground/10">
			<div className="flex flex-wrap items-center gap-2 mb-3">
				<Link
					to="/settings/locations/$locationId"
					params={{ locationId: String(site.id) }}
					className="inline-flex min-h-6 items-center text-sm font-medium hover:underline"
				>
					{site.name}
				</Link>
				<span className="text-xs text-muted-foreground">{site.code}</span>
				<StatusBadge variant="outline">{site.type === 'store' ? 'Store' : 'Warehouse'}</StatusBadge>
				{!site.isActive && <StatusBadge>Inactive</StatusBadge>}
			</div>
			<div className="grid grid-cols-2 gap-x-6 gap-y-3 sm:grid-cols-4 lg:grid-cols-8">
				<Metric label="Staff" value={site.staff} />
				<Metric label="In transit" value={site.transfersInTransit} />
				<Metric label="Draft goods receipts" value={site.draftReceivings} />
				<Metric label="Open stock counts" value={site.openOpnames} />
				<Metric label="Low stock" value={site.stock.low} warn={site.stock.low > 0} />
				<Metric label="Open shifts" value={site.openShifts} />
				<Metric label="Orders today" value={site.salesToday.orders} />
				<Metric
					label="Revenue today"
					value={<CurrencyDisplay value={site.salesToday.revenue} currency={currencySymbol} />}
				/>
			</div>
		</article>
	)
}

function Metric({
	label,
	value,
	warn = false,
}: {
	label: string
	value: ReactNode
	warn?: boolean
}) {
	return (
		<div className="space-y-0.5">
			<dt className="text-xs text-muted-foreground">{label}</dt>
			<dd className={cn('font-mono text-sm font-medium tabular-nums', warn && 'text-warning')}>
				{value}
			</dd>
		</div>
	)
}
