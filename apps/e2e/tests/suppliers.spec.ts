import type { Page } from '@playwright/test'

import { test, expect } from './fixtures/auth.fixture'
import { uniqueSuffix } from './helpers/test-data'

/** Creates a supplier through the full-page form and waits for the list. */
async function createSupplier(page: Page, code: string, name: string) {
	await page.goto('/master/suppliers/new')
	await page.getByLabel('Code').fill(code)
	await page.getByLabel('Name', { exact: true }).fill(name)
	await page.getByRole('button', { name: 'Create supplier', exact: true }).click()
	await expect(page.getByText('Supplier created.')).toBeVisible()
}

test.describe('Suppliers - CRUD', () => {
	/** Page loads and shows header */
	test('displays suppliers page with header', async ({ page, login }) => {
		await login()
		await page.goto('/master/suppliers')

		await expect(page.getByRole('heading', { name: 'Suppliers' })).toBeVisible()
		await expect(page.getByText('Manage suppliers and their material prices.')).toBeVisible()
	})

	/** Add Supplier button is visible */
	test('shows Create supplier button', async ({ page, login }) => {
		await login()
		await page.goto('/master/suppliers')

		await expect(page.getByRole('button', { name: 'Create supplier' })).toBeVisible()
	})

	/** Add Supplier navigates to the full-page create route */
	test('navigates to the create page when clicking Create supplier', async ({ page, login }) => {
		await login()
		await page.goto('/master/suppliers')

		await page.getByRole('button', { name: 'Create supplier' }).click()

		await expect(page).toHaveURL(/\/master\/suppliers\/new$/u)
		await expect(page.getByRole('heading', { name: 'Create supplier' })).toBeVisible()
	})

	/** Create a new supplier end-to-end via the full-page form */
	test('can create a new supplier', async ({ page, login }) => {
		await login()

		const suffix = uniqueSuffix()
		await createSupplier(page, `SUP-E2E-${suffix}`, `Supplier E2E ${suffix}`)

		await expect(page).toHaveURL(/\/master\/suppliers(\?.*)?$/u)
	})

	/** Search filters the list by name */
	test('can search suppliers by name', async ({ page, login }) => {
		await login()

		const suffix = uniqueSuffix()
		const code = `SUP-E2E-${suffix}`
		await createSupplier(page, code, `Supplier E2E ${suffix}`)

		await page.goto('/master/suppliers')
		await page.getByPlaceholder('Search suppliers...').fill(suffix)

		await expect(page.getByRole('row', { name: new RegExp(code, 'u') })).toBeVisible()
	})

	/** Edit navigates to the full-page edit route and saves */
	test('can edit a supplier via action menu', async ({ page, login }) => {
		await login()

		const suffix = uniqueSuffix()
		const code = `SUP-E2E-${suffix}`
		await createSupplier(page, code, `Supplier E2E ${suffix}`)

		await page.goto(`/master/suppliers?q=${code}`)
		await expect(page.getByRole('row', { name: new RegExp(code, 'u') })).toBeVisible()

		await page.getByRole('button', { name: 'Actions' }).first().click()
		await page.getByRole('menuitem', { name: 'Edit' }).click()

		await expect(page).toHaveURL(/\/master\/suppliers\/\d+$/u)
		await expect(page.getByRole('heading', { name: 'Edit supplier' })).toBeVisible()

		const nameField = page.getByLabel('Name', { exact: true })
		await nameField.clear()
		await nameField.fill(`Supplier edited ${suffix}`)

		await page.getByRole('button', { name: 'Save changes' }).click()

		await expect(page.getByText('Supplier updated.')).toBeVisible()
	})

	/** Delete a supplier via action menu */
	test('can delete a supplier via action menu', async ({ page, login }) => {
		await login()

		const suffix = uniqueSuffix()
		const code = `SUP-E2E-${suffix}`
		await createSupplier(page, code, `Supplier E2E ${suffix}`)

		await page.goto(`/master/suppliers?q=${code}`)
		await expect(page.getByRole('row', { name: new RegExp(code, 'u') })).toBeVisible()

		await page.getByRole('button', { name: 'Actions' }).first().click()
		await page.getByRole('menuitem', { name: 'Delete' }).click()

		await expect(page.getByText('Delete supplier?')).toBeVisible()
		await page.getByRole('dialog').getByRole('button', { name: 'Delete' }).click()

		await expect(page.getByText('Supplier deleted.')).toBeVisible()
	})
})

test.describe('Suppliers - Pricing', () => {
	/** Open the pricing dialog from the action menu */
	test('can open pricing dialog', async ({ page, login }) => {
		await login()

		const suffix = uniqueSuffix()
		const code = `SUP-E2E-${suffix}`
		await createSupplier(page, code, `Supplier E2E ${suffix}`)

		await page.goto(`/master/suppliers?q=${code}`)
		await expect(page.getByRole('row', { name: new RegExp(code, 'u') })).toBeVisible()

		await page.getByRole('button', { name: 'Actions' }).first().click()
		await page.getByRole('menuitem', { name: 'Prices' }).click()

		await expect(page.getByRole('heading', { name: 'Material prices' })).toBeVisible()
		await expect(page.getByText('No prices yet for this supplier.')).toBeVisible()

		await page.getByRole('button', { name: 'Done' }).click()
	})

	/** Add a material price for a supplier */
	test('can add a material price', async ({ page, login }) => {
		await login()

		const suffix = uniqueSuffix()
		const code = `SUP-E2E-${suffix}`
		await createSupplier(page, code, `Supplier E2E ${suffix}`)

		await page.goto(`/master/suppliers?q=${code}`)
		await expect(page.getByRole('row', { name: new RegExp(code, 'u') })).toBeVisible()

		await page.getByRole('button', { name: 'Actions' }).first().click()
		await page.getByRole('menuitem', { name: 'Prices' }).click()

		await page.getByRole('button', { name: 'Add price' }).click()
		await expect(page.getByRole('heading', { name: 'Add material price' })).toBeVisible()

		await page.getByRole('combobox', { name: 'Material' }).click()
		await page.getByRole('option').first().click()

		await page.getByLabel('Unit price').fill('50000')

		await page.getByRole('combobox', { name: 'Unit of measure' }).click()
		await page.getByRole('option').first().click()

		await page.getByRole('dialog').getByRole('button', { name: 'Add price', exact: true }).click()

		await expect(page.getByText('Price added.')).toBeVisible()
		await expect(page.getByText('Rp 50.000')).toBeVisible()
	})
})
