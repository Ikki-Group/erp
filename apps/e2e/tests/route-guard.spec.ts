import { test, expect } from './fixtures/auth.fixture'
import { TEST_CREDENTIALS } from './helpers/test-data'

const noAccess = "You don't have access to this page"

test.describe('Route permission guard', () => {
	/** A cashier typing an admin URL gets the no-access page inside the app shell. */
	test('cashier sees the no-access page on routes their role lacks', async ({ page, login }) => {
		await login(TEST_CREDENTIALS.cashier.username, TEST_CREDENTIALS.cashier.password)

		await page.goto('/settings/access-control')
		await expect(page.getByRole('heading', { name: noAccess })).toBeVisible()
		await expect(page.getByRole('heading', { name: 'Access control' })).toBeHidden()
		await expect(page.getByRole('link', { name: 'Access control' })).toHaveCount(0)
		// The app shell stays: the sidebar still lists what the cashier can reach.
		await expect(page.getByRole('link', { name: 'New order' })).toBeVisible()

		await page.goto('/master/materials/new')
		await expect(page.getByRole('heading', { name: noAccess })).toBeVisible()
		await page.getByRole('link', { name: 'Go to dashboard' }).click()
		await expect(page).toHaveURL(/\/$/u)
	})

	/** The owner opens the same URL and gets the page. */
	test('owner opens the page', async ({ page, login }) => {
		await login()
		await page.goto('/settings/access-control')
		await expect(page.getByRole('heading', { name: 'Access control' })).toBeVisible()
		await expect(page.getByRole('heading', { name: noAccess })).toBeHidden()
	})
})
