import { z } from 'zod'

import { listSearchSchema } from '@/components/data-table/list-search.ts'
/** The staff endpoints filter by q/isActive only and never sort, so sort is not part of the URL. */
export const locationStaffSearchSchema = listSearchSchema.omit({ sort: true }).extend({
	isActive: z.coerce.number().int().min(0).max(1).optional(),
})
