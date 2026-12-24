import { test, expect } from './fixtures/auth.fixture'

test.describe('Inventory Stock - Page Load', () => {
	/** Stock page loads and shows header */
	test('displays stock page with header', async ({ page, login }) => {
		await login()
		await page.goto('/inventory/stock')

		await expect(page.getByRole('heading', { name: 'Stock', exact: true })).toBeVisible()
	})

	/** Shows location name in description when location is active */
	test('shows active location name in description', async ({ page, login }) => {
		await login()
		await page.goto('/inventory/stock')

		await expect(page.getByText(/stock balances at/i)).toBeVisible()
	})

	/** Tab navigation is visible */
	test('shows tab navigation with Stock balances and Movement history', async ({ page, login }) => {
		await login()
		await page.goto('/inventory/stock')

		await expect(page.getByRole('tab', { name: /stock balances/i })).toBeVisible()
		await expect(page.getByRole('tab', { name: /movement history/i })).toBeVisible()
	})
})

test.describe('Inventory Stock - Balance Tab', () => {
	/** Stock balances tab is active by default */
	test('defaults to Stock balances tab', async ({ page, login }) => {
		await login()
		await page.goto('/inventory/stock')

		const tab = page.getByRole('tab', { name: /stock balances/i })
		await expect(tab).toHaveAttribute('aria-selected', 'true')
	})

	/** Shows empty state or table depending on data */
	test('shows stock data or empty state', async ({ page, login }) => {
		await login()
		await page.goto('/inventory/stock')

		// Either we see the table or an empty state
		const hasTable = page.locator('table')
		const hasEmpty = page.getByText(/no stock yet/i)

		await expect(hasTable.or(hasEmpty)).toBeVisible()
	})
})

test.describe('Inventory Stock - Movement Tab', () => {
	/** Switching to the movement history tab shows the material selection prompt */
	test('shows material selection prompt on Movement history tab', async ({ page, login }) => {
		await login()
		await page.goto('/inventory/stock')

		await page.getByRole('tab', { name: /movement history/i }).click()

		await expect(page.getByText(/select a material/i)).toBeVisible()
	})
})

test.describe('Inventory Stock - Navigation', () => {
	/** Stock link is accessible from sidebar */
	test('can navigate to stock page from sidebar', async ({ page, login }) => {
		await login()

		await page.getByRole('link', { name: 'Stock', exact: true }).click()

		await expect(page).toHaveURL(/\/inventory\/stock/)
	})
})
