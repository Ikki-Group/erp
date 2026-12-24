import type { Page } from '@playwright/test'

import { test, expect } from './fixtures/auth.fixture'

/** Wizard step 1: pick a seeded supplier so the Item step unlocks. */
async function chooseSupplier(page: Page) {
	await page.getByLabel('Supplier', { exact: true }).click()
	await page.getByRole('option', { name: /PT Kopi Nusantara/ }).click()
}

test.describe('Inventory Receiving - Page Load', () => {
	/** Receiving page loads and shows header */
	test('displays receiving page with header', async ({ page, login }) => {
		await login()
		await page.goto('/inventory/receiving')

		await expect(page.getByRole('heading', { name: 'Goods receipts' })).toBeVisible()
	})

	/** Shows active location context in description */
	test('shows active location context in description', async ({ page, login }) => {
		await login()
		await page.goto('/inventory/receiving')

		await expect(page.getByText(/goods received from suppliers at/i)).toBeVisible()
	})

	/** Shows "Create goods receipt" button */
	test('shows create receiving button', async ({ page, login }) => {
		await login()
		await page.goto('/inventory/receiving')

		await expect(page.getByRole('button', { name: /create goods receipt/i }).first()).toBeVisible()
	})
})

test.describe('Inventory Receiving - Empty State', () => {
	/** Shows empty state or table depending on data */
	test('displays empty state or table', async ({ page, login }) => {
		await login()
		await page.goto('/inventory/receiving')

		const hasTable = page.locator('table')
		const hasEmpty = page.getByText(/no goods receipts yet/i)

		await expect(hasTable.or(hasEmpty)).toBeVisible()
	})
})

test.describe('Inventory Receiving - Create Wizard', () => {
	/** Create button opens the full-page wizard (no dialog anymore) */
	test('opens create receiving wizard on button click', async ({ page, login }) => {
		await login()
		await page.goto('/inventory/receiving')

		await page
			.getByRole('button', { name: /create goods receipt/i })
			.first()
			.click()

		await expect(page).toHaveURL(/\/inventory\/receiving\/new/)
		await expect(page.getByRole('heading', { name: 'Create goods receipt' })).toBeVisible()
		await expect(page.getByLabel('Supplier', { exact: true })).toBeVisible()
	})

	/** Item step shows the line editor with its add-row button */
	test('shows item section with add line button', async ({ page, login }) => {
		await login()
		await page.goto('/inventory/receiving/new')

		await chooseSupplier(page)
		await page.getByRole('button', { name: 'Next' }).click()

		await expect(page.getByRole('heading', { name: /receipt items/i })).toBeVisible()
		await expect(page.getByRole('button', { name: /add row/i })).toBeVisible()
	})

	/** Can add additional material lines */
	test('can add additional material lines', async ({ page, login }) => {
		await login()
		await page.goto('/inventory/receiving/new')

		await chooseSupplier(page)
		await page.getByRole('button', { name: 'Next' }).click()
		await page.getByRole('button', { name: /add row/i }).click()

		const materialInputs = page.getByPlaceholder('Select material')
		await expect(materialInputs).toHaveCount(1)
	})
})

test.describe('Inventory Receiving - Detail View', () => {
	/** View button is visible when goods receipts exist */
	test('shows view button in table rows', async ({ page, login }) => {
		await login()
		await page.goto('/inventory/receiving')

		const detailBtn = page.getByRole('button', { name: /^view /i }).first()
		const emptyState = page.getByText(/no goods receipts yet/i)

		await expect(detailBtn.or(emptyState)).toBeVisible()
	})
})

test.describe('Inventory Receiving - Navigation', () => {
	/** Receiving link is accessible from sidebar */
	test('can navigate to receiving page from sidebar', async ({ page, login }) => {
		await login()

		await page.getByRole('link', { name: /goods receipts/i }).click()

		await expect(page).toHaveURL(/\/inventory\/receiving/)
	})
})
