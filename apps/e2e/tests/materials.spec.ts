import type { Page } from '@playwright/test'

import { test, expect } from './fixtures/auth.fixture'
import { uniqueSuffix } from './helpers/test-data'

/** Creates a material through the full-page form and waits for the list. */
async function createMaterial(page: Page, code: string, name: string) {
	await page.goto('/master/materials/new')
	await page.getByLabel('Code').fill(code)
	await page.getByLabel('Name', { exact: true }).fill(name)
	await page.getByRole('combobox', { name: 'Base unit' }).fill('Kilogram')
	await page.getByRole('option', { name: /Kilogram/u }).click()
	await page.getByRole('button', { name: 'Create material', exact: true }).click()
	await expect(page.getByText('Material created.')).toBeVisible()
}

test.describe('Materials - Material CRUD', () => {
	/** Page loads and shows header */
	test('displays materials page with header', async ({ page, login }) => {
		await login()
		await page.goto('/master/materials')

		await expect(page.getByRole('heading', { name: 'Materials' })).toBeVisible()
		await expect(
			page.getByText('Manage materials, categories, and location assignments.'),
		).toBeVisible()
	})

	/** Add Material button is visible */
	test('shows Create material button', async ({ page, login }) => {
		await login()
		await page.goto('/master/materials')

		await expect(page.getByRole('button', { name: 'Create material' })).toBeVisible()
	})

	/** Add Material navigates to the full-page create route */
	test('navigates to the create page when clicking Create material', async ({ page, login }) => {
		await login()
		await page.goto('/master/materials')

		await page.getByRole('button', { name: 'Create material' }).click()

		await expect(page).toHaveURL(/\/master\/materials\/new$/u)
		await expect(page.getByRole('heading', { name: 'Create material' })).toBeVisible()
	})

	/** Create a new material end-to-end via the full-page form */
	test('can create a new material', async ({ page, login }) => {
		await login()

		const suffix = uniqueSuffix()
		const code = `MAT-E2E-${suffix}`
		await createMaterial(page, code, `Material E2E ${suffix}`)

		await expect(page).toHaveURL(/\/master\/materials(\?.*)?$/u)
	})

	/** Search filters the list by name */
	test('can search materials by name', async ({ page, login }) => {
		await login()

		const suffix = uniqueSuffix()
		const code = `MAT-E2E-${suffix}`
		await createMaterial(page, code, `Material E2E ${suffix}`)

		await page.goto('/master/materials')
		await page.getByPlaceholder('Search materials...').fill(suffix)

		await expect(page).toHaveURL(/[?&]q=/u)
		await expect(page.getByRole('row', { name: new RegExp(code, 'u') })).toBeVisible()
	})

	/** Edit navigates to the full-page edit route and saves */
	test('can edit a material via action menu', async ({ page, login }) => {
		await login()

		const suffix = uniqueSuffix()
		const code = `MAT-E2E-${suffix}`
		await createMaterial(page, code, `Material E2E ${suffix}`)

		await page.goto(`/master/materials?q=${code}`)
		await expect(page.getByRole('row', { name: new RegExp(code, 'u') })).toBeVisible()

		await page.getByRole('button', { name: 'Actions' }).first().click()
		await page.getByRole('menuitem', { name: 'Edit' }).click()

		await expect(page).toHaveURL(/\/master\/materials\/\d+$/u)
		await expect(page.getByRole('heading', { name: 'Edit material' })).toBeVisible()

		const nameField = page.getByLabel('Name', { exact: true })
		await nameField.clear()
		await nameField.fill(`Material edited ${suffix}`)

		await page.getByRole('button', { name: 'Save changes' }).click()

		await expect(page.getByText('Material updated.')).toBeVisible()
	})

	/** Delete a material via action menu */
	test('can delete a material via action menu', async ({ page, login }) => {
		await login()

		const suffix = uniqueSuffix()
		const code = `MAT-E2E-${suffix}`
		await createMaterial(page, code, `Material E2E ${suffix}`)

		await page.goto(`/master/materials?q=${code}`)
		await expect(page.getByRole('row', { name: new RegExp(code, 'u') })).toBeVisible()

		await page.getByRole('button', { name: 'Actions' }).first().click()
		await page.getByRole('menuitem', { name: 'Delete' }).click()

		await expect(page.getByText('Delete material?')).toBeVisible()
		await page.getByRole('dialog').getByRole('button', { name: 'Delete' }).click()

		await expect(page.getByText('Material deleted.')).toBeVisible()
	})
})

test.describe('Materials - Category CRUD', () => {
	/** Add Category button is visible */
	test('shows Create category button', async ({ page, login }) => {
		await login()
		await page.goto('/master/materials')

		await expect(page.getByRole('button', { name: 'Create category' })).toBeVisible()
	})

	/** Create a new category through the quick-add dialog */
	test('can create a new category', async ({ page, login }) => {
		await login()
		await page.goto('/master/materials')

		const name = `Category E2E ${uniqueSuffix()}`

		await page.getByRole('button', { name: 'Create category' }).click()
		await expect(page.getByRole('heading', { name: 'Create category' })).toBeVisible()

		await page.getByLabel('Name', { exact: true }).fill(name)
		await page
			.getByRole('dialog')
			.getByRole('button', { name: 'Create category', exact: true })
			.click()

		await expect(page.getByText('Category created.')).toBeVisible()
		await expect(page.getByText(name, { exact: true })).toBeVisible()
	})

	/** Category filter dropdown is available */
	test('can filter materials by category', async ({ page, login }) => {
		await login()
		await page.goto('/master/materials')

		await expect(page.getByRole('combobox', { name: 'Category' })).toBeVisible()
	})

	/** Edit a category inline from the list */
	test('can edit a category inline', async ({ page, login }) => {
		await login()
		await page.goto('/master/materials')

		const suffix = uniqueSuffix()
		const name = `Category E2E ${suffix}`

		// Create a category so the inline edit button has a target.
		await page.getByRole('button', { name: 'Create category' }).click()
		await page.getByLabel('Name', { exact: true }).fill(name)
		await page
			.getByRole('dialog')
			.getByRole('button', { name: 'Create category', exact: true })
			.click()
		await expect(page.getByText('Category created.')).toBeVisible()

		const categoryRow = page.getByText(name, { exact: true }).locator('..')
		await categoryRow.getByRole('button').first().click()

		await expect(page.getByRole('heading', { name: 'Edit category' })).toBeVisible()

		const nameField = page.getByLabel('Name', { exact: true })
		await nameField.clear()
		await nameField.fill(`Category edited ${suffix}`)

		await page.getByRole('dialog').getByRole('button', { name: 'Save changes' }).click()

		await expect(page.getByText('Category updated.')).toBeVisible()
	})
})

test.describe('Materials - Location Assignment', () => {
	/** Open location assignment dialog from action menu */
	test('can open location assignment dialog', async ({ page, login }) => {
		await login()

		const suffix = uniqueSuffix()
		const code = `MAT-E2E-${suffix}`
		await createMaterial(page, code, `Material E2E ${suffix}`)

		await page.goto(`/master/materials?q=${code}`)
		await expect(page.getByRole('row', { name: new RegExp(code, 'u') })).toBeVisible()

		await page.getByRole('button', { name: 'Actions' }).first().click()
		await page.getByRole('menuitem', { name: 'Locations' }).click()

		await expect(page.getByRole('heading', { name: 'Location assignments' })).toBeVisible()
		await expect(page.getByRole('list', { name: 'Location assignments' })).toBeVisible()
	})
})
