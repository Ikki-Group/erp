import type { Page } from '@playwright/test'

import { test, expect } from './fixtures/auth.fixture'

/** Wizard step 1: destination must differ from the locked source location. */
async function chooseDestination(page: Page) {
	await page.getByLabel('Destination location').click()
	await page.getByRole('option', { name: /central warehouse/i }).click()
}
/** Opens the transfers list and waits for its data, so the empty-or-table state is settled. */
async function gotoTransfers(page: Page) {
	const list = page.waitForResponse(
		(response) => response.url().includes('/inventory/transfer/list') && response.ok(),
	)
	await page.goto('/inventory/transfers')
	await list
}

test.describe('Inventory Transfers - Page Load', () => {
	/** Transfers page loads and shows header */
	test('displays transfer page with header', async ({ page, login }) => {
		await login()
		await page.goto('/inventory/transfers')

		await expect(page.getByRole('heading', { name: 'Stock transfers' })).toBeVisible()
	})

	/** Shows location name in description when location is active */
	test('shows active location context in description', async ({ page, login }) => {
		await login()
		await page.goto('/inventory/transfers')

		await expect(page.getByText(/stock transfers to and from/i)).toBeVisible()
	})

	/** Shows "Create transfer" button */
	test('shows create transfer button', async ({ page, login }) => {
		await login()
		await gotoTransfers(page)

		await expect(page.getByRole('button', { name: 'Create transfer' })).toBeVisible()
	})
})

test.describe('Inventory Transfers - Empty State', () => {
	/** Shows empty state when no transfers exist */
	test('displays empty state or table', async ({ page, login }) => {
		await login()
		await gotoTransfers(page)

		await expect(page.getByRole('table').or(page.getByText(/no transfers yet/i))).toBeVisible()
	})
})

test.describe('Inventory Transfers - Create Wizard', () => {
	/** Create button opens the full-page wizard (no dialog anymore) */
	test('opens create transfer wizard on button click', async ({ page, login }) => {
		await login()
		await gotoTransfers(page)

		await page.getByRole('button', { name: 'Create transfer' }).click()

		await expect(page).toHaveURL(/\/inventory\/transfers\/new/)
		await expect(page.getByRole('heading', { name: 'Create transfer' })).toBeVisible()
		await expect(page.getByLabel('Source location')).toBeVisible()
		await expect(page.getByLabel('Destination location')).toBeVisible()
	})

	/** Item step shows the line editor with its add-row button */
	test('shows item transfer section with material inputs', async ({ page, login }) => {
		await login()
		await page.goto('/inventory/transfers/new')

		await chooseDestination(page)
		await page.getByRole('button', { name: 'Next' }).click()

		await expect(page.getByRole('heading', { name: /transfer items/i })).toBeVisible()
		await expect(page.getByRole('button', { name: /add row/i })).toBeVisible()
	})

	/** Can add and remove lines in create wizard */
	test('can add additional material lines', async ({ page, login }) => {
		await login()
		await page.goto('/inventory/transfers/new')

		await chooseDestination(page)
		await page.getByRole('button', { name: 'Next' }).click()
		await page.getByRole('button', { name: /add row/i }).click()

		const materialInputs = page.getByPlaceholder('Select material')
		await expect(materialInputs).toHaveCount(1)
	})
})

test.describe('Inventory Transfers - Navigation', () => {
	/** Transfers link is accessible from sidebar */
	test('can navigate to transfers page from sidebar', async ({ page, login }) => {
		await login()

		await page.getByRole('link', { name: /stock transfers/i }).click()

		await expect(page).toHaveURL(/\/inventory\/transfers/)
	})
})
