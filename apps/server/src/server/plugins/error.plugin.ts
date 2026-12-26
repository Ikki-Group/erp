import { Elysia } from 'elysia'

import { toHttpError } from '@/infra/database/pg-errors.ts'
import { getLogger } from '@/infra/logger/index.ts'
import { isProd } from '@/shared/config/env.ts'
import { HttpError } from '@/shared/errors/http-error.ts'

const logger = getLogger(['server', 'error'])

export function errorPlugin() {
	return new Elysia({ name: 'error-plugin' })
		.onError((ctx) => {
			const { code, set, path } = ctx
			// Driver errors (unique/FK/check violations, exhausted retries) → typed HttpError.
			const error = toHttpError(ctx.error) ?? ctx.error
			// Elysia validation error (body/query/params schema failed)
			if (code === 'VALIDATION') {
				set.status = 422
				const validationError = ctx.error
				const issues =
					'all' in validationError && Array.isArray(validationError.all)
						? validationError.all.map((e: { path: string; summary?: string }) => ({
								path: e.path,
								message: e.summary ?? 'Validation error',
							}))
						: []

				// No request body in the log: it can hold passwords (login, user create).
				logger.warn('Validation failed', { path, issues })

				return {
					success: false,
					error: {
						code: 'VALIDATION_ERROR',
						message: 'Request validation failed',
						context: { issues, value: ctx.error.value },
					},
				}
			}

			// Elysia route not found (no matching handler)
			if (code === 'NOT_FOUND') {
				set.status = 404
				return {
					success: false,
					error: {
						code: 'ROUTE_NOT_FOUND',
						message: 'The requested endpoint does not exist',
						context: { path },
					},
				}
			}

			// Our custom HttpError (BadRequest, NotFound, Conflict, etc.)
			if (error instanceof HttpError) {
				set.status = error.statusCode
				if (error.statusCode >= 500) {
					logger.error('Server error', {
						code: error.code,
						message: error.message,
						context: error.context,
						path,
					})
				} else {
					logger.warn('Client error', {
						code: error.code,
						message: error.message,
						context: error.context,
						path,
					})
				}
				return {
					success: false,
					error: {
						path,
						code: error.code,
						message: error.message,
						...(error.context && { context: error.context }),
					},
				}
			}

			// Unknown/unhandled error
			set.status = 500
			const message = error instanceof Error ? error.message : 'Unknown error'
			const stack = error instanceof Error ? error.stack : undefined
			// Driver errors carry SQL text/params in `message`; keep them out of prod logs.
			logger.error('Unhandled error', isProd ? { path } : { path, message, stack })
			return {
				success: false,
				error: {
					path,
					code: 'INTERNAL_SERVER_ERROR',
					message: 'An unexpected error occurred',
				},
			}
		})
		.as('global')
}
