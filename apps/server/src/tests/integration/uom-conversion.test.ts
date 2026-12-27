import { uoms } from '@/db/schema/uom.ts'

import { db } from '@/infra/database/index.ts'

import { loginAs } from '../helpers/auth.ts'
import { GET, json } from '../helpers/request.ts'
import { SEED_USERS } from '../helpers/seed.ts'
import { describe, expect, test } from 'bun:test'

interface ConversionRow {
	fromUomId: number
	toUomId: number
	fromUomCode: string
	fromUomName: string
	toUomCode: string
	toUomName: string
}

describe('uom/conversion', () => {
	test('list rows carry both units code and name', async () => {
		const token = await loginAs(SEED_USERS.owner.username)
		const res = await GET('/uom/conversion/list', { token })
		expect(res.status).toBe(200)
		const rows: ConversionRow[] = (await json(res)).data
		expect(rows.length).toBeGreaterThan(0)
		const byId = new Map(
			(await db.select({ id: uoms.id, code: uoms.code, name: uoms.name }).from(uoms)).map((u) => [
				u.id,
				u,
			]),
		)
		for (const row of rows) {
			expect(row).toMatchObject({
				fromUomCode: byId.get(row.fromUomId)?.code,
				fromUomName: byId.get(row.fromUomId)?.name,
				toUomCode: byId.get(row.toUomId)?.code,
				toUomName: byId.get(row.toUomId)?.name,
			})
		}
		expect(rows.some((r) => r.fromUomCode === 'kg' && r.toUomCode === 'g')).toBe(true)
	})
})
