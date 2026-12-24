import type { DbContext } from '@/infra/database/index.ts'
import { numberingPort } from '@/infra/numbering/index.ts'

import { describe, expect, test } from 'bun:test'

/** Minimal stand-in for the drizzle insert chain; records that this exact handle was used. */
function fakeDb(lastSeq: number) {
	const calls: string[] = []
	const chain = {
		values: () => chain,
		onConflictDoUpdate: () => chain,
		returning: () => Promise.resolve([{ lastSeq }]),
	}
	const handle = {
		insert: () => {
			calls.push('insert')
			return chain
		},
	}
	// oxlint-disable-next-line typescript/no-unsafe-type-assertion -- stub of the insert chain only
	return { db: handle as unknown as DbContext, calls }
}

describe('numberingPort', () => {
	test('uses the db handle it is given and formats PREFIX-LOC-YYYYMMDD-NNN', async () => {
		const { db, calls } = fakeDb(7)
		const no = await numberingPort.generate(
			{
				prefix: 'ORD',
				locationCode: 'COFFEE',
				locationId: 1,
				date: new Date('2026-08-06T05:00:00Z'),
			},
			db,
		)
		expect(no).toBe('ORD-COFFEE-20260806-007')
		expect(calls).toEqual(['insert'])
	})
})
