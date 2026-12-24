import type { DbContext } from '@/infra/database/client.ts'

export interface NumberInput {
	/** Document type prefix (e.g. 'ORD', 'TRF', 'OPN') */
	prefix: string
	/** Location code for display (e.g. 'COFFEE', 'WHA') */
	locationCode: string
	/** Location ID (FK) for the sequence row */
	locationId: number
	/** Override date (defaults to today in Asia/Jakarta) */
	date?: Date
}

/** Document numbering. The caller passes its active transaction so the sequence bump rolls back with it. */
export interface NumberingPort {
	generate(input: NumberInput, db: DbContext): Promise<string>
}
