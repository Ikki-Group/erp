/* -------------------------------------------------------------------------- */
/*  ApiError — normalized HTTP / network failure                              */
/* -------------------------------------------------------------------------- */

/** Error envelope the server returns on failures: `{ success: false, error: { … } }`. */
export interface ApiErrorPayload {
	success: false
	error: {
		code: string
		message: string
		path?: string
		context?: Record<string, unknown>
	}
}

export interface ApiErrorOptions<T = unknown> {
	status?: number
	code?: string
	data?: T
	cause?: unknown
}

/**
 * Normalized error thrown for any failed HTTP call — HTTP error responses,
 * network failures, and timeouts alike.
 */
export class ApiError<TData = unknown> extends Error {
	readonly status?: number
	readonly code?: string
	readonly data?: TData

	constructor(message: string, options: ApiErrorOptions<TData> = {}) {
		super(message, options.cause === undefined ? undefined : { cause: options.cause })
		this.name = 'ApiError'
		this.status = options.status
		this.code = options.code
		this.data = options.data

		Object.setPrototypeOf(this, ApiError.prototype)
	}

	/** Builds an `ApiError` from the server's error envelope; `data` carries `error.context`. */
	static fromPayload(payload: ApiErrorPayload, status?: number): ApiError {
		const { code, message, context } = payload.error
		return new ApiError(message, { status, code, data: context })
	}

	/** `true` when the request never reached the server (offline, DNS, CORS, timeout). */
	get isNetworkError(): boolean {
		return this.status === undefined
	}

	get isAuthError(): boolean {
		return this.status === 401 || this.status === 403
	}

	get isNotFound(): boolean {
		return this.status === 404
	}

	get isClientError(): boolean {
		return (this.status ?? 0) >= 400 && (this.status ?? 0) < 500
	}

	get isServerError(): boolean {
		return (this.status ?? 0) >= 500
	}

	/** `true` when the server rejected the request body (422 — semantic validation). */
	get isValidationError(): boolean {
		return this.status === 422
	}

	/** Localized, user-safe message — never throws, always has a sensible fallback. */
	get friendlyMessage(): string {
		switch (this.status) {
			case 400:
				return 'The request is not valid. Try again.'
			case 401:
				return 'Your session has expired. Sign in again.'
			case 403:
				return "You don't have permission to do this."
			case 404:
				return 'We could not find that data or page.'
			case 409:
				return 'This data changed while you were editing. Reload the page.'
			case 422:
				return 'The data you entered is not valid.'
			case 429:
				return 'Too many requests. Wait a moment and try again.'
			case 500:
			case 502:
			case 503:
			case 504:
				return 'Something went wrong on our side. Try again later.'
			case undefined:
				return 'Cannot reach the server. Check your internet connection.'
			default:
				return this.message || 'Something unexpected happened.'
		}
	}
}

export function isApiError(error: unknown): error is ApiError {
	return error instanceof ApiError
}
