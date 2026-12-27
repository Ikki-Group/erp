// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'

import type { MenuItemDto } from '@/features/menu/dto/index.ts'

import { MenuGrid, MenuTile } from './menu-grid'

const mocks = vi.hoisted(() => ({
	items: [] as unknown[],
	mutate: vi.fn<(variables: unknown) => void>(),
}))
vi.mock('@tanstack/react-query', async (importOriginal) => ({
	...(await importOriginal<typeof import('@tanstack/react-query')>()),
	useQuery: (options: { kind: string }) => ({
		isLoading: false,
		data: { data: options.kind === 'items' ? mocks.items : [] },
	}),
	useMutation: () => ({ mutate: mocks.mutate, isPending: false, variables: undefined }),
}))
vi.mock('@/features/menu/api.ts', () => ({
	menuCategoryResource: { list: { queryOptions: () => ({ kind: 'categories' }) } },
	menuItemResource: { list: { queryOptions: () => ({ kind: 'items' }) } },
	menuItemExtras: { availability: { mutationOptions: () => ({}) } },
}))
vi.mock('@/components/shared/permission-gate', () => ({ usePermissionCheck: () => true }))
vi.mock('@/providers/location-provider.tsx', () => ({
	useLocationContext: () => ({ activeLocation: { id: 1 } }),
}))

const item = (isSoldOut: boolean): MenuItemDto => ({
	id: 7,
	locationId: 1,
	sku: 'ESP',
	name: 'Espresso',
	categoryId: null,
	basePrice: '18000',
	status: 'active',
	isSoldOut,
	imageUrl: null,
	createdAt: new Date('2026-01-01T00:00:00.000Z'),
	updatedAt: new Date('2026-01-01T00:00:00.000Z'),
	createdBy: null,
	updatedBy: null,
})

afterEach(cleanup)

it('disables the add button of a sold-out tile', () => {
	const onSelect = vi.fn<(item: MenuItemDto) => void>()
	render(<MenuTile item={item(true)} onSelect={onSelect} />)
	const add = screen.getByRole('button', { name: /Espresso/u })
	expect(screen.getByText('Sold out')).toBeTruthy()
	expect((add as HTMLButtonElement).disabled).toBe(true)
	fireEvent.click(add)
	expect(onSelect).not.toHaveBeenCalled()
})

it('adds an available item and shows no sold-out badge', () => {
	const onSelect = vi.fn<(item: MenuItemDto) => void>()
	render(<MenuTile item={item(false)} onSelect={onSelect} />)
	fireEvent.click(screen.getByRole('button', { name: /Espresso/u }))
	expect(onSelect).toHaveBeenCalledOnce()
	expect(screen.queryByText('Sold out')).toBeNull()
})

it('hides the availability toggle without the permission', () => {
	render(<MenuTile item={item(false)} onSelect={vi.fn<(item: MenuItemDto) => void>()} />)
	expect(screen.queryByRole('button', { name: /^Mark /u })).toBeNull()
})

it('toggles availability with a sibling button named for the next state', () => {
	const onToggle = vi.fn<(item: MenuItemDto) => void>()
	const { rerender } = render(
		<MenuTile
			item={item(false)}
			onSelect={vi.fn<(item: MenuItemDto) => void>()}
			onToggleAvailability={onToggle}
		/>,
	)
	fireEvent.click(screen.getByRole('button', { name: 'Mark Espresso sold out' }))
	expect(onToggle).toHaveBeenCalledWith(expect.objectContaining({ id: 7, isSoldOut: false }))
	rerender(
		<MenuTile
			item={item(true)}
			onSelect={vi.fn<(item: MenuItemDto) => void>()}
			onToggleAvailability={onToggle}
		/>,
	)
	expect(screen.getByRole('button', { name: 'Mark Espresso available' })).toBeTruthy()
})

it('saves the cart once when the sold-out toggle is clicked twice', async () => {
	mocks.items = [item(false)]
	let finish: (ok: boolean) => void = () => {}
	const onBefore = vi.fn<(item: MenuItemDto) => Promise<boolean>>(
		() =>
			new Promise((resolve) => {
				finish = resolve
			}),
	)
	render(
		<MenuGrid onSelectItem={vi.fn<(item: MenuItemDto) => void>()} onBeforeMarkSoldOut={onBefore} />,
	)
	const toggle = screen.getByRole<HTMLButtonElement>('button', { name: 'Mark Espresso sold out' })
	fireEvent.click(toggle)
	fireEvent.click(toggle)
	expect(onBefore).toHaveBeenCalledOnce()
	expect(toggle.disabled).toBe(true)
	await act(async () => finish(true))
	expect(mocks.mutate).toHaveBeenCalledOnce()
	expect(toggle.disabled).toBe(false)
})
