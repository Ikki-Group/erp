// @vitest-environment jsdom
import { cleanup, render } from '@testing-library/react'
import { afterEach, expect, it } from 'vitest'

import { FieldLabelText } from './field-label'

afterEach(cleanup)

it('mutes a trailing (optional) and keeps the text content', () => {
	const { container } = render(
		<label>
			<FieldLabelText label="Category (optional)" />
		</label>,
	)
	expect(container.textContent).toBe('Category (optional)')
	expect(container.querySelector('span.text-muted-foreground')?.textContent).toBe('(optional)')
})

it('renders other labels as plain text', () => {
	const { container } = render(
		<label>
			<FieldLabelText label="Name" />
		</label>,
	)
	expect(container.textContent).toBe('Name')
	expect(container.querySelector('span')).toBeNull()
})
