import { roles } from '@/db/schema/iam.ts'

import { db, eq, inArray, sql } from '@/infra/database/index.ts'

import { uniqueSuffix } from '../helpers/fixtures.ts'
import { describe, expect, test } from 'bun:test'

const MIGRATION = new URL('../../db/migrations/0018_grant_item_availability.sql', import.meta.url)
const PERMISSION = 'item.availability'
const SYSTEM_CODES = ['owner', 'manager', 'cashier']

async function runMigration() {
	const text = await Bun.file(MIGRATION).text()
	for (const statement of text.split('--> statement-breakpoint')) {
		if (statement.trim()) await db.execute(sql.raw(statement))
	}
}

const permissionsOf = (value: unknown) => value as string[]

describe('migration 0018 grant item.availability', () => {
	test('grants once to owner/manager/cashier, idempotent, custom roles untouched', async () => {
		const [cashier] = await db.select().from(roles).where(eq(roles.code, 'cashier'))
		if (!cashier) throw new Error('seed cashier role missing')
		const original = permissionsOf(cashier.permissions)
		const customCode = `custom_${uniqueSuffix()}`
		const customPermissions = ['menu.read']
		try {
			await db
				.update(roles)
				.set({ permissions: original.filter((p) => p !== PERMISSION) })
				.where(eq(roles.id, cashier.id))
			await db
				.insert(roles)
				.values({
					code: customCode,
					name: customCode,
					isSystem: false,
					permissions: customPermissions,
				})

			await runMigration()
			await runMigration()

			const system = await db.select().from(roles).where(inArray(roles.code, SYSTEM_CODES))
			expect(system).toHaveLength(3)
			for (const role of system) {
				expect(permissionsOf(role.permissions).filter((p) => p === PERMISSION)).toHaveLength(1)
			}
			const [custom] = await db.select().from(roles).where(eq(roles.code, customCode))
			expect(custom?.permissions).toEqual(customPermissions)
		} finally {
			await db.update(roles).set({ permissions: original }).where(eq(roles.id, cashier.id))
			await db.delete(roles).where(eq(roles.code, customCode))
		}
	})
})
