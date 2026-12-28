import { test, expect } from './fixtures/auth.fixture'

import { uniqueSuffix } from './helpers/test-data'

/** Roles live under the tabbed access-control page. */
test.describe('Roles - CRUD', () => {
	/** Page loads and shows header */
	test('displays roles page with header', async ({ page, login }) => {
		await login()
		await page.goto('/settings/access-control?tab=roles')

		await expect(page.getByRole('heading', { name: 'Access control' })).toBeVisible()
		await expect(page.getByRole('heading', { name: 'Roles' })).toBeVisible()
		await expect(page.getByText('Manage roles and the permissions they include.')).toBeVisible()
	})

	/** Add Role button is visible for authorized users */
	test('shows Add Role button for authorized user', async ({ page, login }) => {
		await login()
		await page.goto('/settings/access-control?tab=roles')

		await expect(page.getByRole('button', { name: 'Create role' })).toBeVisible()
	})

	/** Opening the full-page create form */
	test('opens create form when clicking Add Role', async ({ page, login }) => {
		await login()
		await page.goto('/settings/access-control?tab=roles')

		await page.getByRole('button', { name: 'Create role' }).click()

		await expect(page).toHaveURL(/\/settings\/roles\/new$/)
		await expect(page.getByRole('heading', { name: 'Create role' })).toBeVisible()
	})

	/** Create a new role end-to-end */
	test('can create a new role', async ({ page, login }) => {
		await login()
		await page.goto('/settings/roles/new')

		const code = `e2e-role-${uniqueSuffix()}`

		await page.getByLabel('Code').fill(code)
		await page.getByLabel('Name', { exact: true }).fill('E2E role')
		await page.getByLabel('Description').fill('Role created by an E2E test.')

		await page.getByRole('button', { name: 'Create role' }).click()

		await expect(page.getByText('Role created.')).toBeVisible()
		await expect(page).toHaveURL(/\/settings\/access-control/)
	})

	/** Search/filter roles */
	test('can search roles by code', async ({ page, login }) => {
		await login()
		await page.goto('/settings/access-control?tab=roles')

		await page.getByPlaceholder('Search by code or name...').fill('owner')

		await expect(page).toHaveURL(/[?&]q=owner/)
		await expect(page.getByRole('row').filter({ hasText: 'owner' }).first()).toBeVisible()
	})

	/** Edit an existing role (non-system) */
	test('can edit a role via action menu', async ({ page, login }) => {
		await login()

		const code = `e2e-role-${uniqueSuffix()}`
		await page.goto('/settings/roles/new')
		await page.getByLabel('Code').fill(code)
		await page.getByLabel('Name', { exact: true }).fill('E2E role')
		await page.getByRole('button', { name: 'Create role' }).click()
		await expect(page.getByText('Role created.')).toBeVisible()
		await expect(page).toHaveURL(/\/settings\/access-control/)

		await page.getByPlaceholder('Search by code or name...').fill(code)
		await expect(page).toHaveURL(new RegExp(`[?&]q=${code}`))

		const row = page.getByRole('row').filter({ hasText: code })
		await row.getByRole('button', { name: 'Actions' }).click()
		await page.getByRole('menuitem', { name: 'Edit' }).click()

		await expect(page).toHaveURL(/\/settings\/roles\/\d+$/)
		await expect(page.getByRole('heading', { name: 'Edit role' })).toBeVisible()

		const nameField = page.getByLabel('Name', { exact: true })
		await nameField.clear()
		await nameField.fill('E2E role updated')

		await page.getByRole('button', { name: 'Save changes' }).click()

		await expect(page.getByText('Role updated.')).toBeVisible()
	})

	/** Delete a role via action menu */
	test('can delete a role via action menu', async ({ page, login }) => {
		await login()

		const code = `e2e-role-${uniqueSuffix()}`
		await page.goto('/settings/roles/new')
		await page.getByLabel('Code').fill(code)
		await page.getByLabel('Name', { exact: true }).fill('E2E role to delete')
		await page.getByRole('button', { name: 'Create role' }).click()
		await expect(page.getByText('Role created.')).toBeVisible()
		await expect(page).toHaveURL(/\/settings\/access-control/)

		await page.getByPlaceholder('Search by code or name...').fill(code)
		await expect(page).toHaveURL(new RegExp(`[?&]q=${code}`))

		const row = page.getByRole('row').filter({ hasText: code })
		await row.getByRole('button', { name: 'Actions' }).click()
		await page.getByRole('menuitem', { name: 'Delete' }).click()

		const dialog = page.locator('[data-slot="dialog-content"]')
		await expect(dialog).toBeVisible()
		await expect(dialog.getByRole('heading', { name: 'Delete role?' })).toBeVisible()
		await dialog.getByRole('button', { name: 'Delete' }).click()

		await expect(page.getByText('Role deleted.')).toBeVisible()
	})

	/** System roles are viewable but remain immutable */
	test('system roles show view action without edit/delete', async ({ page, login }) => {
		await login()
		await page.goto('/settings/access-control?tab=roles')

		await page.getByPlaceholder('Search by code or name...').fill('owner')
		await expect(page).toHaveURL(/[?&]q=owner/u)

		const ownerRow = page.getByRole('row').filter({ hasText: 'owner' })
		await expect(ownerRow).toBeVisible()

		await ownerRow.getByRole('button', { name: 'Actions' }).click()
		await expect(page.getByRole('menuitem', { name: 'View' })).toBeVisible()
		await expect(page.getByRole('menuitem', { name: 'Edit' })).toHaveCount(0)
		await expect(page.getByRole('menuitem', { name: 'Delete' })).toHaveCount(0)
		await page.getByRole('menuitem', { name: 'View' }).click()

		await expect(page).toHaveURL(/\/settings\/roles\/\d+$/)
		await expect(page.getByRole('heading', { name: 'System role details' })).toBeVisible()
		await expect(
			page
				.getByRole('navigation', { name: 'breadcrumb' })
				.getByRole('link', { name: 'Access control' }),
		).toBeVisible()
		await expect(page.getByRole('button', { name: 'Save changes' })).toHaveCount(0)
	})
})
