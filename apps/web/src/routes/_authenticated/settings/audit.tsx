import { useMemo } from 'react'

import { useQuery } from '@tanstack/react-query'
import { createFileRoute, useNavigate } from '@tanstack/react-router'
import type { ColumnDef } from '@tanstack/react-table'

import { createEntityColumns, useResourceList } from '@/components/data-table'
import type { DataGridFeatures } from '@/components/reui/data-grid/data-grid'
import { EntityListPage } from '@/components/shared/entity-list-page'
import { PageError } from '@/components/shared/page-error'
import { usePermissionCheck } from '@/components/shared/permission-gate'
import { TableToolbar } from '@/components/shared/table-toolbar'

import { auditResource } from '@/features/audit/api.ts'
import { auditSearchSchema, toAuditListQuery } from '@/features/audit/audit-search'
import { AuditDetailDialog } from '@/features/audit/components/audit-detail-dialog.tsx'
import { auditColumns } from '@/features/audit/components/audit-table.tsx'
import type { AuditLogDto } from '@/features/audit/dto/index.ts'

export const Route = createFileRoute('/_authenticated/settings/audit')({
	staticData: { anyOf: ['audit.read'] },
	validateSearch: auditSearchSchema,
	component: AuditPage,
})

// Actions/modules come from the log itself (`GET /audit/options`, distinct DB
// values) and render raw — no labels, no translation.
const toFilterOptions = (values: string[] | undefined) =>
	(values ?? []).map((value) => ({ label: value, value }))

function AuditPage() {
	const canRead = usePermissionCheck({ permission: 'audit.read' })
	if (!canRead)
		return (
			<PageError title="No access" message="You don't have permission to view the audit log." />
		)
	return <AuditList />
}

const col = createEntityColumns<AuditLogDto>()

function AuditList() {
	const navigate = useNavigate({ from: Route.fullPath })
	const search = Route.useSearch()
	const listQuery = useQuery({
		...auditResource.list.queryOptions(toAuditListQuery(search)),
		throwOnError: false,
	})
	const optionsQuery = useQuery({
		...auditResource.options.queryOptions(),
		throwOnError: false,
	})
	const columns = useMemo(
		() =>
			[
				...auditColumns,
				col.actions({
					// oxlint-disable-next-line react/no-unstable-nested-components -- action-item factory, not a component
					getItems: (entry) => [
						{
							label: 'View details',
							onClick: () => navigate({ search: (prev) => ({ ...prev, id: entry.id }) }),
						},
					],
				}),
			] as ColumnDef<DataGridFeatures, AuditLogDto>[],
		[navigate],
	)
	const list = useResourceList({
		query: listQuery,
		columns,
		search,
		onSearchChange: (next) => navigate({ search: next }),
		hasFilters: (value) => !!(value.module || value.action || value.dateFrom || value.dateTo),
	})
	return (
		<>
			<EntityListPage
				title="Audit log"
				description="History of every change recorded in the system."
				list={list}
				emptyState={{
					title: 'No audit entries yet',
					description: 'Recorded system changes will appear here.',
				}}
				emptyMessage="No audit entries match."
				onRowClick={(row) => navigate({ search: (prev) => ({ ...prev, id: row.id }) })}
				toolbar={
					<TableToolbar
						searchValue={list.globalFilter}
						onSearchChange={(q) => list.setFilters({ q: q.trim() || undefined })}
						searchPlaceholder="Search summaries..."
						filters={[
							{
								key: 'module',
								label: 'Module',
								value: search.module,
								onChange: (module) => list.setFilters({ module }),
								options: toFilterOptions(optionsQuery.data?.data.modules),
								allLabel: 'All modules',
							},
							{
								key: 'action',
								label: 'Action',
								value: search.action,
								onChange: (action) => list.setFilters({ action }),
								options: toFilterOptions(optionsQuery.data?.data.actions),
								allLabel: 'All actions',
							},
						]}
						dateRange={{
							key: 'timestamp',
							label: 'Date',
							value:
								search.dateFrom && search.dateTo
									? { from: new Date(search.dateFrom), to: new Date(search.dateTo) }
									: undefined,
							onChange: (range) =>
								list.setFilters({
									dateFrom: range?.from.toISOString(),
									dateTo: range?.to.toISOString(),
								}),
							placeholder: 'Filter by date',
						}}
					/>
				}
			/>
			<AuditDetailDialog
				entryId={search.id ?? null}
				onClose={() => navigate({ search: (prev) => ({ ...prev, id: undefined }) })}
			/>
		</>
	)
}
