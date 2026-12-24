import { test, expect } from './fixtures/auth.fixture'
import { uniqueSuffix } from './helpers/test-data'

/** Pins the row for `text` by typing it into the list search box. */
async function searchRow(page: import('@playwright/test').Page, placeholder: string, text: string) {
	await page.getByPlaceholder(placeholder).fill(text)
	await expect(page).toHaveURL(/[?&]q=/u)
	const row = page.getByRole('row').filter({ hasText: text })
	await expect(row).toBeVisible()
	return row
}

/** Creates a category through the dialog on the menu page and waits for the toast. */
async function createCategory(page: import('@playwright/test').Page, name: string) {
	await page.goto('/master/menu')
	await page.getByRole('button', { name: 'Add category' }).click()

	const dialog = page.getByRole('dialog')
	await expect(dialog.getByText('Add category')).toBeVisible()
	await dialog.getByLabel('Category name').fill(name)
	await dialog.getByRole('button', { name: 'Save changes' }).click()

	await expect(page.getByText('Category created.')).toBeVisible()
}

/** Creates a menu item through its full-page form and waits for the toast. */
async function createMenuItem(page: import('@playwright/test').Page, sku: string, name: string) {
	await page.goto('/master/menu')
	await page.getByRole('button', { name: 'Add menu item' }).click()
	await expect(page.getByRole('heading', { name: 'Add menu item' })).toBeVisible()

	await page.getByLabel('SKU').fill(sku)
	await page.getByLabel('Name', { exact: true }).fill(name)
	await page.getByLabel('Base price').fill('25000')
	await page.getByRole('button', { name: 'Save changes' }).click()

	await expect(page.getByText('Menu item created.')).toBeVisible()
}

/** Creates a modifier group with two options through its full-page form. */
async function createModifierGroup(page: import('@playwright/test').Page, name: string) {
	await page.goto('/master/menu')
	await page.getByRole('tab', { name: 'Modifier groups' }).click()
	await page.getByRole('button', { name: 'Add modifier group' }).click()
	await expect(page.getByRole('heading', { name: 'Add modifier group' })).toBeVisible()

	await page.getByLabel('Group name').fill(name)
	await page.getByLabel('Name', { exact: true }).first().fill('Regular')
	await page.getByRole('button', { name: 'Add option' }).click()
	await page.getByLabel('Name', { exact: true }).nth(1).fill('Large')
	await page.getByRole('button', { name: 'Save changes' }).click()

	await expect(page.getByText('Modifier group created.')).toBeVisible()
}

test.describe('Menu - Page Load & Location Guard', () => {
	/** Menu page loads and shows header when location is active */
	test('displays menu page with header', async ({ page, login }) => {
		await login()
		await page.goto('/master/menu')

		await expect(page.getByRole('heading', { name: 'Menu' })).toBeVisible()
	})

	/** Tab switcher is visible with items and modifiers tabs */
	test('shows tab switcher for items and modifiers', async ({ page, login }) => {
		await login()
		await page.goto('/master/menu')

		await expect(page.getByRole('tab', { name: 'Menu items' })).toBeVisible()
		await expect(page.getByRole('tab', { name: 'Modifier groups' })).toBeVisible()
	})

	/** Create actions are visible for the active tab */
	test('shows action buttons in header', async ({ page, login }) => {
		await login()
		await page.goto('/master/menu')

		await expect(page.getByRole('button', { name: 'Add menu item' })).toBeVisible()
		await expect(page.getByRole('button', { name: 'Add category' })).toBeVisible()

		await page.getByRole('tab', { name: 'Modifier groups' }).click()
		await expect(page.getByRole('button', { name: 'Add modifier group' })).toBeVisible()
	})
})

test.describe('Menu - Category CRUD', () => {
	/** Create a new category */
	test('can create a new category', async ({ page, login }) => {
		await login()
		const name = `Drinks E2E ${uniqueSuffix()}`

		await createCategory(page, name)

		await expect(page.getByRole('button', { name: `Edit category ${name}` })).toBeVisible()
	})

	/** Edit an existing category */
	test('can edit a category', async ({ page, login }) => {
		await login()
		const name = `Drinks E2E ${uniqueSuffix()}`
		const updated = `Drinks updated ${uniqueSuffix()}`

		await createCategory(page, name)
		await page.getByRole('button', { name: `Edit category ${name}` }).click()

		const dialog = page.getByRole('dialog')
		await expect(dialog.getByText('Edit category')).toBeVisible()
		await dialog.getByLabel('Category name').fill(updated)
		await dialog.getByRole('button', { name: 'Save changes' }).click()

		await expect(page.getByText('Category updated.')).toBeVisible()
	})

	/** Delete a category */
	test('can delete a category', async ({ page, login }) => {
		await login()
		const name = `Drinks E2E ${uniqueSuffix()}`

		await createCategory(page, name)
		await page.getByRole('button', { name: `Delete category ${name}` }).click()

		const dialog = page.getByRole('dialog')
		await expect(dialog.getByText('Delete category?')).toBeVisible()
		await dialog.getByRole('button', { name: 'Delete' }).click()

		await expect(page.getByText('Category deleted.')).toBeVisible()
	})
})

test.describe('Menu - Item CRUD', () => {
	/** Add menu item button opens the full-page create form */
	test('opens create page when clicking Add menu item button', async ({ page, login }) => {
		await login()
		await page.goto('/master/menu')

		await page.getByRole('button', { name: 'Add menu item' }).click()

		await expect(page).toHaveURL(/\/master\/menu\/items\/new/)
		await expect(page.getByRole('heading', { name: 'Add menu item' })).toBeVisible()
	})

	/** Create a new menu item */
	test('can create a new menu item', async ({ page, login }) => {
		await login()
		const sku = `MNU-E2E-${uniqueSuffix()}`

		await createMenuItem(page, sku, 'Iced coffee E2E')

		await searchRow(page, 'Search menu items...', sku)
	})

	/** Validation errors are shown for empty required fields */
	test('shows validation errors for empty fields', async ({ page, login }) => {
		await login()
		await page.goto('/master/menu')

		await page.getByRole('button', { name: 'Add menu item' }).click()
		await page.getByRole('button', { name: 'Save changes' }).click()

		await expect(page.getByText('Enter a SKU')).toBeVisible()
		await expect(page.getByText('Enter at least 2 characters')).toBeVisible()
	})

	/** Edit a menu item via action menu */
	test('can edit a menu item via action menu', async ({ page, login }) => {
		await login()
		const sku = `MNU-E2E-${uniqueSuffix()}`
		await createMenuItem(page, sku, 'Iced coffee E2E')

		const row = await searchRow(page, 'Search menu items...', sku)
		await row.getByRole('button', { name: 'Actions' }).click()
		await page.getByRole('menuitem', { name: 'Edit' }).click()

		await expect(page.getByRole('heading', { name: 'Edit menu item' })).toBeVisible()
		const nameField = page.getByLabel('Name', { exact: true })
		await nameField.fill('Iced coffee updated')
		await page.getByRole('button', { name: 'Save changes' }).click()

		await expect(page.getByText('Menu item updated.')).toBeVisible()
	})

	/** Delete a menu item via action menu */
	test('can delete a menu item via action menu', async ({ page, login }) => {
		await login()
		const sku = `MNU-E2E-${uniqueSuffix()}`
		await createMenuItem(page, sku, 'Iced coffee E2E')

		const row = await searchRow(page, 'Search menu items...', sku)
		await row.getByRole('button', { name: 'Actions' }).click()
		await page.getByRole('menuitem', { name: 'Delete' }).click()

		const dialog = page.getByRole('dialog')
		await expect(dialog.getByText('Delete menu item?')).toBeVisible()
		await dialog.getByRole('button', { name: 'Delete' }).click()

		await expect(page.getByText('Menu item deleted.')).toBeVisible()
	})
})

test.describe('Menu - Modifier Group CRUD', () => {
	/** Switch to modifier tab */
	test('can switch to modifier groups tab', async ({ page, login }) => {
		await login()
		await page.goto('/master/menu')

		await page.getByRole('tab', { name: 'Modifier groups' }).click()

		await expect(page.getByRole('heading', { name: 'Modifier groups' })).toBeVisible()
	})

	/** Create a modifier group with options */
	test('can create a modifier group with options', async ({ page, login }) => {
		await login()
		const name = `Sugar level E2E ${uniqueSuffix()}`

		await createModifierGroup(page, name)

		await searchRow(page, 'Search modifier groups...', name)
	})

	/** Edit a modifier group */
	test('can edit a modifier group', async ({ page, login }) => {
		await login()
		const name = `Sugar level E2E ${uniqueSuffix()}`
		const updated = `Sugar level updated ${uniqueSuffix()}`
		await createModifierGroup(page, name)

		const row = await searchRow(page, 'Search modifier groups...', name)
		await row.getByRole('button', { name: 'Actions' }).click()
		await page.getByRole('menuitem', { name: 'Edit' }).click()

		await expect(page.getByRole('heading', { name: 'Edit modifier group' })).toBeVisible()
		await page.getByLabel('Group name').fill(updated)
		await page.getByRole('button', { name: 'Save changes' }).click()

		await expect(page.getByText('Modifier group updated.')).toBeVisible()
	})

	/** Delete a modifier group */
	test('can delete a modifier group', async ({ page, login }) => {
		await login()
		const name = `Sugar level E2E ${uniqueSuffix()}`
		await createModifierGroup(page, name)

		const row = await searchRow(page, 'Search modifier groups...', name)
		await row.getByRole('button', { name: 'Actions' }).click()
		await page.getByRole('menuitem', { name: 'Delete' }).click()

		const dialog = page.getByRole('dialog')
		await expect(dialog.getByText('Delete modifier group?')).toBeVisible()
		await dialog.getByRole('button', { name: 'Delete' }).click()

		await expect(page.getByText('Modifier group deleted.')).toBeVisible()
	})
})
