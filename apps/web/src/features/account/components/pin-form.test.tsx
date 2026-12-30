// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { ApiError } from '@/lib/api/errors.ts'

import { PinFormSchema } from './pin-form.ts'
import { PinSection } from './pin-section.tsx'

// A plain function, not vi.fn: vitest tracks rejected mock results and reports them as unhandled.
const api = vi.hoisted(() => ({
	calls: [] as unknown[],
	respond: (_body: unknown): Promise<{ data: { id: number } }> =>
		Promise.resolve({ data: { id: 1 } }),
}))
vi.mock('../api.ts', () => ({
	pinChange: {
		fetch: (body: unknown) => {
			api.calls.push(body)
			return api.respond(body)
		},
	},
}))
const toastAdd = vi.hoisted(() => vi.fn<(toast: { title: string }) => void>())
vi.mock('@/components/ui/toast', () => ({ toast: { add: toastAdd } }))

beforeEach(() => {
	api.calls.length = 0
	api.respond = () => Promise.resolve({ data: { id: 1 } })
	toastAdd.mockClear()
})
afterEach(cleanup)

describe('PinFormSchema', () => {
	const valid = { currentPassword: 'secret', pin: '048213', confirmPin: '048213' }

	it('accepts exactly six digits with a matching confirmation', () => {
		expect(PinFormSchema.safeParse(valid).success).toBe(true)
		for (const pin of ['12345', '1234567', '12a456', ' 12345', '١٢٣٤٥٦']) {
			expect(PinFormSchema.safeParse({ ...valid, pin, confirmPin: pin }).success).toBe(false)
		}
		const mismatch = PinFormSchema.safeParse({ ...valid, confirmPin: '048214' })
		expect(mismatch.error?.issues[0]?.path).toEqual(['confirmPin'])
	})
})

describe('PinSection', () => {
	function fillAndSubmit(hasPin: boolean, button: string) {
		render(<PinSection hasPin={hasPin} />)
		fireEvent.change(screen.getByLabelText('Account password'), { target: { value: 'pw' } })
		fireEvent.change(screen.getByLabelText(hasPin ? 'New PIN' : 'PIN'), {
			target: { value: '482915' },
		})
		fireEvent.change(screen.getByLabelText('Confirm PIN'), { target: { value: '482915' } })
		fireEvent.click(screen.getByRole('button', { name: button }))
	}

	it('sets a first PIN and clears the fields', async () => {
		fillAndSubmit(false, 'Set PIN')
		await waitFor(() =>
			expect(toastAdd).toHaveBeenCalledWith(expect.objectContaining({ title: 'PIN set.' })),
		)
		expect(api.calls).toEqual([{ currentPassword: 'pw', pin: '482915' }])
		expect((screen.getByLabelText('PIN') as HTMLInputElement).value).toBe('')
	})

	it('changes an existing PIN', async () => {
		fillAndSubmit(true, 'Change PIN')
		await waitFor(() =>
			expect(toastAdd).toHaveBeenCalledWith(expect.objectContaining({ title: 'PIN changed.' })),
		)
	})

	it('shows a wrong account password on its field', async () => {
		api.respond = async () => {
			throw new ApiError('bad', { status: 400, code: 'INVALID_CURRENT_PASSWORD' })
		}
		fillAndSubmit(false, 'Set PIN')
		await screen.findByText('Account password is incorrect')
		expect(screen.queryByRole('alert')).toBeNull()
	})

	it('surfaces other failures as a form-level error', async () => {
		api.respond = async () => {
			throw new ApiError('boom', { status: 500 })
		}
		fillAndSubmit(false, 'Set PIN')
		expect((await screen.findByRole('alert')).textContent).toBeTruthy()
	})
})
