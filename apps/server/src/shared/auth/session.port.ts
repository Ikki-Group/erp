export interface SessionData {
	id: string
	userId: number
	expiresAt: Date
}

export interface CreateSessionInput {
	id: string
	userId: number
	expiresAt: Date
}

/**
 * Session persistence boundary. The application does not know whether sessions
 * live in memory, Redis, or another store.
 */
export interface SessionStore {
	get(sessionId: string): Promise<SessionData | undefined>
	create(data: CreateSessionInput): Promise<void>
	delete(sessionId: string): Promise<void>
	deleteAllForUser(userId: number): Promise<void>
}

/** A persisted session row as the auth plugin needs it; `revokedAt` set means revoked. */
interface StoredSession extends SessionData {
	revokedAt: Date | null
}

/**
 * Source-of-truth lookup behind the cache (ADR 0018). Separate from `SessionStore`
 * because the cache adapters (memory, Redis) must not know about the database.
 */
export interface SessionLookup {
	findById(sessionId: string): Promise<StoredSession | undefined>
	touchLastSeen(sessionId: string): Promise<void>
}
