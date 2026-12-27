import { test, expect } from './fixtures/auth.fixture'
import { SEED } from './helpers/test-data'

test.describe('Header notifications', () => {
	/** The bell opens a popover; Escape closes it and focus returns to the bell */
	test('opens and closes from the keyboard', async ({ page, login }) => {
		await login()
		const bell = page.getByRole('button', { name: /^Notifications/u })
		await bell.click()
		const popover = page.getByRole('dialog', { name: 'Notifications' })
		await expect(popover).toBeVisible()
		await expect(popover.getByText('Work waiting at your locations.')).toBeVisible()
		await page.keyboard.press('Escape')
		await expect(popover).toBeHidden()
		await expect(bell).toBeFocused()
	})

	/** A new draft goods receipt shows as a row that opens the filtered receipts list */
	test('links a draft goods receipt to the draft list', async ({ page, login }) => {
		await login()
		await page.goto('/inventory/receiving/new')
		await page.getByLabel('Supplier', { exact: true }).click()
		await page.getByRole('option', { name: /PT Kopi Nusantara/u }).click()
		await page.getByRole('button', { name: 'Load from supplier catalog' }).click()
		const firstQty = page.locator('input[name="lines[0].qty"]')
		await expect(firstQty).toBeVisible()
		// Keep one catalog line so only its quantity is needed.
		while ((await page.getByRole('button', { name: /^Delete row /u }).count()) > 1) {
			await page
				.getByRole('button', { name: /^Delete row /u })
				.last()
				.click()
		}
		await firstQty.fill('1')
		await page.getByRole('button', { name: 'Save draft receipt' }).click()
		await expect(page.getByText('Draft goods receipt saved.')).toBeVisible()

		// Saving opens the new draft in its review sheet, which covers the header. Counts poll
		// (ADR-0020); a fresh load of the plain list fetches them now instead of on the next poll.
		const notifications = page.waitForResponse((r) => r.url().includes('/company/notifications'))
		await page.goto('/inventory/receiving')
		await notifications
		await page.getByRole('button', { name: /^Notifications, \d+ waiting$/u }).click()
		const row = page
			.getByRole('dialog', { name: 'Notifications' })
			.getByRole('link', { name: new RegExp(`draft goods receipts?.*${SEED.storeName}`, 'u') })
		await expect(row).toHaveAttribute('href', '/inventory/receiving?status=draft')
		await row.click()
		await expect(page).toHaveURL(/\/inventory\/receiving\?status=draft/u)
		await expect(page.getByRole('dialog', { name: 'Notifications' })).toBeHidden()
	})
})
