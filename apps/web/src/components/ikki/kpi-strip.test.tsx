// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'

import { KpiTile } from './kpi-strip'
afterEach(cleanup)
it('an errored tile drops its click action and offers a retry', () => {
	const onClick = vi.fn<() => void>()
	const onRetry = vi.fn<() => void>()
	render(<KpiTile label="Low stock" value={3} isError onClick={onClick} onRetry={onRetry} />)
	expect(screen.getByText('—')).toBeTruthy()
	expect(screen.getByText('Could not load')).toBeTruthy()
	expect(screen.queryByText('3')).toBeNull()
	const buttons = screen.getAllByRole('button')
	expect(buttons).toHaveLength(1)
	fireEvent.click(buttons[0]!)
	expect(onRetry).toHaveBeenCalledTimes(1)
	expect(onClick).not.toHaveBeenCalled()
})
it('a loaded tile with onClick is the button and shows no retry', () => {
	const onClick = vi.fn<() => void>()
	render(<KpiTile label="Low stock" value={3} onClick={onClick} onRetry={vi.fn<() => void>()} />)
	fireEvent.click(screen.getByRole('button'))
	expect(onClick).toHaveBeenCalledTimes(1)
	expect(screen.queryByText('Try again')).toBeNull()
})
