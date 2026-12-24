import type { Page } from '@playwright/test'

import { test, expect } from './fixtures/auth.fixture'
import { uniqueSuffix } from './helpers/test-data'

/** Creates a table through the full-page form and waits for the list. */
async function createTable(page: Page, number: string) {
	await page.goto('/pos/tables/new')
	await page.getByLabel('Number / name').fill(number)
	await page.getByLabel('Capacity').fill('6')
	await page.getByRole('button', { name: 'Create table' }).click()
	await expect(page.getByText('Table created.')).toBeVisible()
}

test.describe('POS Tables - CRUD', () => {
	/** Page loads and shows header */
	test('displays tables page with header', async ({ page, login }) => {
		await login()
		await page.goto('/pos/tables')

		await expect(page.getByRole('heading', { name: 'Tables' })).toBeVisible()
		await expect(page.getByText('Manage dine-in tables for this location.')).toBeVisible()
	})

	/** Add Table button is visible */
	test('shows Add table button', async ({ page, login }) => {
		await login()
		await page.goto('/pos/tables')

		await expect(page.getByRole('button', { name: 'Add table' })).toBeVisible()
	})

	/** Opening the full-page create route */
	test('navigates to the create page when clicking Add table', async ({ page, login }) => {
		await login()
		await page.goto('/pos/tables')

		await page.getByRole('button', { name: 'Add table' }).click()

		await expect(page).toHaveURL(/\/pos\/tables\/new$/u)
		await expect(page.getByRole('heading', { name: 'Add table' })).toBeVisible()
	})

	/** Create a new table end-to-end */
	test('can create a new table', async ({ page, login }) => {
		await login()

		const number = `T-${uniqueSuffix()}`
		await createTable(page, number)

		await expect(page).toHaveURL(/\/pos\/tables(\?.*)?$/u)
		await page.goto(`/pos/tables?q=${number}`)
		await expect(page.getByRole('cell', { name: number, exact: true })).toBeVisible()
	})

	/** Edit a table via action menu */
	test('can edit a table via action menu', async ({ page, login }) => {
		await login()

		const number = `T-${uniqueSuffix()}`
		await createTable(page, number)

		await page.goto(`/pos/tables?q=${number}`)
		await expect(page.getByRole('cell', { name: number, exact: true })).toBeVisible()

		const actionTrigger = page.getByRole('button', { name: 'Actions' }).first()
		await actionTrigger.click()

		await page.getByRole('menuitem', { name: 'Edit' }).click()

		await expect(page).toHaveURL(/\/pos\/tables\/\d+$/u)
		await expect(page.getByRole('heading', { name: 'Edit table' })).toBeVisible()

		const numberField = page.getByLabel('Number / name')
		await numberField.clear()
		await numberField.fill(`T-UPD-${uniqueSuffix()}`)

		await page.getByRole('button', { name: 'Save changes' }).click()

		await expect(page.getByText('Table updated.')).toBeVisible()
	})

	/** Delete a table via action menu */
	test('can delete a table via action menu', async ({ page, login }) => {
		await login()

		const number = `T-${uniqueSuffix()}`
		await createTable(page, number)

		await page.goto(`/pos/tables?q=${number}`)
		await expect(page.getByRole('cell', { name: number, exact: true })).toBeVisible()

		const actionTrigger = page.getByRole('button', { name: 'Actions' }).first()
		await actionTrigger.click()

		await page.getByRole('menuitem', { name: 'Delete' }).click()

		await expect(page.getByRole('dialog').getByText('Delete table?')).toBeVisible()
		await page.getByRole('dialog').getByRole('button', { name: 'Delete table' }).click()

		await expect(page.getByText('Table deleted.')).toBeVisible()
	})
})
