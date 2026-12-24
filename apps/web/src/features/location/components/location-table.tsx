import { createEntityColumns, TextCell } from '@/components/data-table'

import { LOCATION_TYPE_OPTIONS } from '../dto/index.ts'
import type { LocationDto } from '../dto/index.ts'

const col = createEntityColumns<LocationDto>()

export const locationColumns = [
	col.code('code', { header: 'Code', size: 120 }),
	col.text('name', { header: 'Name', size: 200 }),
	col.text('type', {
		header: 'Type',
		size: 120,
		cell: ({ getValue }) => (
			<TextCell
				value={
					LOCATION_TYPE_OPTIONS.find((option) => option.value === getValue())?.label ?? getValue()
				}
			/>
		),
	}),
	col.text('address', { header: 'Address', size: 250, cellProps: { muted: true } }),
	col.text('phone', {
		header: 'Phone',
		size: 150,
		cellProps: { truncate: false, muted: true },
	}),
	col.booleanStatus('isActive', { header: 'Status', size: 100 }),
]
