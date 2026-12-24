// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { z } from 'zod'

import { FormRoot } from '@/lib/form/form-root.tsx'
import { useEntityForm } from '@/lib/form/use-entity-form.ts'

import { FormDialog, formDialog } from './form-dialog.tsx'
afterEach(cleanup)
function Body({ gate }: { gate: Promise<void> }) {
	const form = useEntityForm({
		defaultValues: { name: 'x' },
		schema: z.object({ name: z.string() }),
		onSubmit: async () => {
			await gate
		},
	})
	return (
		<FormRoot form={form}>
			<button type="submit">Kirim</button>
		</FormRoot>
	)
}
describe('FormDialog with render-prop content', () => {
	it('stays open on Escape while the form submits, then closes once it settles', async () => {
		let release!: () => void
		const gate = new Promise<void>((resolve) => {
			release = resolve
		})
		render(<FormDialog.Root />)
		let result: boolean | undefined
		const closed = formDialog({ title: 'Dialog uji', content: () => <Body gate={gate} /> })
		void closed.then((value) => (result = value))
		const submit = await screen.findByRole('button', { name: 'Kirim' })
		fireEvent.click(submit)
		await new Promise((resolve) => setTimeout(resolve, 20))
		fireEvent.keyDown(document.body, { key: 'Escape' })
		await new Promise((resolve) => setTimeout(resolve, 50))
		expect(screen.getByText('Dialog uji')).toBeTruthy()
		expect(result).toBeUndefined()
		await act(async () => {
			release()
			await gate
		})
		await waitFor(() => expect(screen.getByRole('button', { name: 'Kirim' })).toBeTruthy())
		fireEvent.keyDown(document.body, { key: 'Escape' })
		await waitFor(() => expect(result).toBe(false))
	})
})
