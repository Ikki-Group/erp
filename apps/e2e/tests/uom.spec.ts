import type { Page } from '@playwright/test'

import { test, expect } from './fixtures/auth.fixture'
import { uniqueSuffix } from './helpers/test-data'

/** Creates a unit through the full-page form and waits for the list. */
async function createUnit(page: Page, code: string, name: string) {
	await page.goto('/master/uom/new')
	await page.getByLabel('Code').fill(code)
	await page.getByLabel('Name', { exact: true }).fill(name)
	await page.getByRole('button', { name: 'Create UOM', exact: true }).click()
	await expect(page.getByText('UOM created.')).toBeVisible()
}

test.describe('UoM - Unit CRUD', () => {
	/** Page loads and shows header */
	test('displays UoM page with header', async ({ page, login }) => {
		await login()
		await page.goto('/master/uom')

		await expect(page.getByRole('heading', { name: 'UOM' })).toBeVisible()
		await expect(page.getByText('Manage units of measure and conversion factors.')).toBeVisible()
	})

	/** Add Unit button is visible for authorized users */
	test('shows Add UOM button', async ({ page, login }) => {
		await login()
		await page.goto('/master/uom')

		await expect(page.getByRole('button', { name: 'Add UOM' })).toBeVisible()
	})

	/** Add Unit navigates to the full-page create route */
	test('navigates to the create page when clicking Add UOM', async ({ page, login }) => {
		await login()
		await page.goto('/master/uom')

		await page.getByRole('button', { name: 'Add UOM' }).click()

		await expect(page).toHaveURL(/\/master\/uom\/new$/u)
		await expect(page.getByRole('heading', { name: 'Add UOM' })).toBeVisible()
	})

	/** Create a new unit end-to-end via the full-page form */
	test('can create a new unit', async ({ page, login }) => {
		await login()

		const suffix = uniqueSuffix()
		const code = `uom-e2e-${suffix}`
		await createUnit(page, code, `UOM E2E ${suffix}`)

		await expect(page).toHaveURL(/\/master\/uom(\?.*)?$/u)
	})

	/** Search filters the list by name */
	test('can search units by name', async ({ page, login }) => {
		await login()

		const suffix = uniqueSuffix()
		const code = `uom-e2e-${suffix}`
		await createUnit(page, code, `UOM E2E ${suffix}`)

		await page.goto('/master/uom')
		await page.getByPlaceholder('Search UOMs...').fill(suffix)

		await expect(page.getByRole('row', { name: new RegExp(code, 'u') })).toBeVisible()
	})

	/** Edit navigates to the full-page edit route and saves */
	test('can edit a unit via action menu', async ({ page, login }) => {
		await login()

		const suffix = uniqueSuffix()
		const code = `uom-e2e-${suffix}`
		await createUnit(page, code, `UOM E2E ${suffix}`)

		await page.goto(`/master/uom?q=${code}`)
		await expect(page.getByRole('row', { name: new RegExp(code, 'u') })).toBeVisible()

		await page.getByRole('button', { name: 'Actions' }).first().click()
		await page.getByRole('menuitem', { name: 'Edit' }).click()

		await expect(page).toHaveURL(/\/master\/uom\/\d+$/u)
		await expect(page.getByRole('heading', { name: 'Edit UOM' })).toBeVisible()

		const nameField = page.getByLabel('Name', { exact: true })
		await nameField.clear()
		await nameField.fill(`UOM Edited ${suffix}`)

		await page.getByRole('button', { name: 'Save changes' }).click()

		await expect(page.getByText('UOM updated.')).toBeVisible()
	})

	/** Delete a unit via action menu */
	test('can delete a unit via action menu', async ({ page, login }) => {
		await login()

		const suffix = uniqueSuffix()
		const code = `uom-e2e-${suffix}`
		await createUnit(page, code, `UOM E2E ${suffix}`)

		await page.goto(`/master/uom?q=${code}`)
		await expect(page.getByRole('row', { name: new RegExp(code, 'u') })).toBeVisible()

		await page.getByRole('button', { name: 'Actions' }).first().click()
		await page.getByRole('menuitem', { name: 'Delete' }).click()

		await expect(page.getByText('Delete UOM?')).toBeVisible()
		await page.getByRole('dialog').getByRole('button', { name: 'Delete' }).click()

		await expect(page.getByText('UOM deleted.')).toBeVisible()
	})
})

test.describe('UoM - Conversions', () => {
	/** Add Conversion button is visible */
	test('shows Add conversion button', async ({ page, login }) => {
		await login()
		await page.goto('/master/uom')

		await expect(page.getByRole('button', { name: 'Add conversion' })).toBeVisible()
		await expect(page.getByText('Conversions', { exact: true })).toBeVisible()
	})

	/** Create a conversion between two units */
	test('can create a conversion', async ({ page, login }) => {
		await login()

		// Seed conversions already cover every same-category pair of the seeded
		// units, so create a fresh quantity unit first (the form defaults to it).
		const suffix = uniqueSuffix()
		const unitName = `UOM Conversion ${suffix}`
		await createUnit(page, `uom-konv-${suffix}`, unitName)

		await page.goto('/master/uom')

		await page.getByRole('button', { name: 'Add conversion' }).click()
		await expect(page.getByRole('heading', { name: 'Add conversion' })).toBeVisible()

		await page.getByRole('combobox', { name: 'From UOM' }).fill('Pieces')
		await page.getByRole('option', { name: /Pieces/u }).click()

		await page.getByRole('combobox', { name: 'To UOM' }).fill(unitName)
		await page.getByRole('option', { name: new RegExp(unitName, 'u') }).click()

		await page.getByLabel('Factor').fill('12')
		await page
			.getByRole('dialog')
			.getByRole('button', { name: 'Create conversion', exact: true })
			.click()

		await expect(page.getByText('Conversion created.')).toBeVisible()
	})

	/** Delete a conversion */
	test('can delete a conversion', async ({ page, login }) => {
		await login()
		await page.goto('/master/uom')

		const deleteButton = page.getByRole('button', { name: 'Delete conversion' }).first()
		await expect(deleteButton).toBeVisible()
		await deleteButton.click()

		await expect(page.getByText('Delete conversion?')).toBeVisible()
		await page.getByRole('dialog').getByRole('button', { name: 'Delete' }).click()

		await expect(page.getByText('Conversion deleted.')).toBeVisible()
	})
})
