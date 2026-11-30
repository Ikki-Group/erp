import { bigint, timestamp, integer, boolean } from 'drizzle-orm/pg-core'

// ─── Primary Key ───

// Identity, not `serial` (the PostgreSQL-recommended form). "By default" so seeds and
// fixtures may still insert explicit ids.
export const pk = {
	id: integer('id').primaryKey().generatedByDefaultAsIdentity(),
}

/** For append-only, high-volume tables nothing references by FK (movements, audit). */
export const bigPk = {
	id: bigint('id', { mode: 'number' }).primaryKey().generatedByDefaultAsIdentity(),
}

// ─── Audit Columns ───

export const auditBasicColumns = {
	createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
	updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
	createdBy: integer('created_by'),
	updatedBy: integer('updated_by'),
}

export const auditFullColumns = {
	...auditBasicColumns,
}

// ─── Soft Delete ───

export const softDeleteColumns = {
	isActive: boolean('is_active').notNull().default(true),
}
