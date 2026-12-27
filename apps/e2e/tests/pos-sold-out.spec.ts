import type { Page } from '@playwright/test'

import { test, expect } from './fixtures/auth.fixture'
import { TEST_CREDENTIALS, uniqueSuffix } from './helpers/test-data'

const dialog = (page: Page) => page.locator('[data-slot="dialog-content"]')

/** Make sure the signed-in user has an open shift at the active location. */
async function ensureActiveShift(page: Page) {
	const activeShift = page.waitForResponse(
		(r) => r.url().includes('/pos/shift/active') && r.status() === 200,
	)
	await page.goto('/pos/shifts')
	await activeShift
	const openButton = page.getByRole('button', { name: 'Open shift' })
	const closeButton = page.getByRole('button', { name: 'Close shift' })
	await expect(openButton.or(closeButton).first()).toBeVisible()
	if (await closeButton.isVisible()) return
	await openButton.first().click()
	await page.getByLabel('Opening cash').fill('0')
	await dialog(page).getByRole('button', { name: 'Open shift' }).click()
	await expect(page.getByText('Shift opened.')).toBeVisible()
	await expect(dialog(page)).toBeHidden()
}

test.describe('POS - Sold out', () => {
	// The item is created by the owner, then toggled by the cashier in the next test.
	test.describe.configure({ mode: 'serial' })

	const suffix = uniqueSuffix()
	const name = `Iced tea E2E ${suffix}`

	/** The owner creates a fresh menu item at the store. */
	test('owner creates the menu item', async ({ page, login }) => {
		await login()
		await page.goto('/master/menu')
		await page.getByRole('button', { name: 'Add menu item' }).click()
		await expect(page.getByRole('heading', { name: 'Add menu item' })).toBeVisible()
		await page.getByLabel('SKU').fill(`SO-E2E-${suffix}`)
		await page.getByLabel('Name', { exact: true }).fill(name)
		await page.getByLabel('Base price').fill('15000')
		await page.getByRole('button', { name: 'Save changes' }).click()
		await expect(page.getByText('Menu item created.')).toBeVisible()
	})

	/** A cashier marks the item sold out on the new-order grid, then available again. */
	test('cashier marks the item sold out and available', async ({ page, login }) => {
		await login(TEST_CREDENTIALS.cashier.username, TEST_CREDENTIALS.cashier.password)
		await ensureActiveShift(page)
		await page.goto('/pos/new-order')
		await page.getByPlaceholder('Search menu...').fill(name)

		// The add button's name is the tile text; the toggle's name starts with "Mark".
		const addButton = page.getByRole('button', { name: new RegExp(`^${name}`, 'u') })
		await expect(addButton).toBeEnabled()

		await page.getByRole('button', { name: `Mark ${name} sold out` }).click()
		await expect(page.getByText(`${name} marked sold out`)).toBeVisible()
		await expect(addButton).toBeDisabled()
		await expect(addButton).toContainText('Sold out')

		await page.getByRole('button', { name: `Mark ${name} available` }).click()
		await expect(page.getByText(`${name} marked available`)).toBeVisible()
		await expect(addButton).toBeEnabled()
		await expect(addButton).not.toContainText('Sold out')
	})

	/** The cashier takes the last portion into the cart, marks it sold out, and can still pay. */
	test('a cart line stays payable after its item is marked sold out', async ({ page, login }) => {
		await login(TEST_CREDENTIALS.cashier.username, TEST_CREDENTIALS.cashier.password)
		await ensureActiveShift(page)
		await page.goto('/pos/new-order')
		await page.getByPlaceholder('Search menu...').fill(name)
		await page.getByRole('button', { name: new RegExp(`^${name}`, 'u') }).click()
		await expect(page.getByRole('button', { name: `Delete ${name}` })).toBeVisible()

		await page.getByRole('button', { name: `Mark ${name} sold out` }).click()
		await expect(page.getByText(`${name} marked sold out`)).toBeVisible()

		await page.getByRole('button', { name: 'Pay' }).click()
		await expect(dialog(page).getByRole('heading', { name: 'Payment' })).toBeVisible()
	})
})
