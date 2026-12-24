import { createEntityColumns } from '@/components/data-table'
import { StatusBadge } from '@/components/shared/status-badge'

import type { AuditLogDto } from '../dto/index.ts'

const col = createEntityColumns<AuditLogDto>()

/** Map a domain/CRUD action to a badge tone. Unknown verbs fall back to neutral. */
function actionVariant(action: string): 'success' | 'warning' | 'destructive' | 'info' | 'default' {
	if (action === 'create') return 'success'
	if (action === 'update') return 'info'
	if (action === 'delete' || action === 'void') return 'destructive'
	return 'default'
}

export const auditColumns = [
	col.date('timestamp', {
		header: 'Time',
		size: 170,
		enableSorting: false,
		cellProps: { withTime: true },
	}),
	col.text('userName', { header: 'Actor', size: 140, enableSorting: false }),
	col.text('module', { header: 'Module', size: 110, enableSorting: false }),
	col.text('entity', { header: 'Entity', size: 130, enableSorting: false }),
	col.code('entityId', { header: 'ID', size: 80, enableSorting: false }),
	col.text('action', {
		header: 'Action',
		size: 110,
		enableSorting: false,
		cell: ({ getValue }) => (
			<StatusBadge variant={actionVariant(getValue())}>{getValue()}</StatusBadge>
		),
	}),
	col.text('summary', {
		header: 'Summary',
		size: 320,
		enableSorting: false,
	}),
]
