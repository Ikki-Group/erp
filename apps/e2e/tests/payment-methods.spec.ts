import { test, expect } from './fixtures/auth.fixture'

import { uniqueSuffix } from './helpers/test-data'

test.describe('Payment Methods - CRUD', () => {
	/** Page loads and shows header */
	test('displays payment methods page with header', async ({ page, login }) => {
		await login()
		await page.goto('/master/payment-methods')

		await expect(page.getByRole('heading', { name: 'Payment methods' })).toBeVisible()
		await expect(
			page.getByText('Manage the payment methods available at POS checkout.'),
		).toBeVisible()
	})

	/** Add Payment Method button is visible */
	test('shows Add payment method button', async ({ page, login }) => {
		await login()
		await page.goto('/master/payment-methods')

		await expect(page.getByRole('button', { name: 'Add payment method' })).toBeVisible()
	})

	/** Create is a full-page editor, not a dialog */
	test('opens the create page when clicking Add payment method', async ({ page, login }) => {
		await login()
		await page.goto('/master/payment-methods')

		await page.getByRole('button', { name: 'Add payment method' }).click()

		await expect(page).toHaveURL(/\/master\/payment-methods\/new$/)
		await expect(page.getByRole('heading', { name: 'Add payment method' })).toBeVisible()
		await expect(page.getByRole('dialog')).toHaveCount(0)
	})

	/** Create a cash payment method end-to-end */
	test('can create a cash payment method', async ({ page, login }) => {
		await login()
		await page.goto('/master/payment-methods/new')

		const suffix = uniqueSuffix()

		await page.getByLabel('Code').fill(`CASH-E2E-${suffix}`)
		await page.getByLabel('Name', { exact: true }).fill('Cash E2E')

		await page.getByRole('button', { name: 'Create payment method' }).click()

		await expect(page.getByText('Payment method created.')).toBeVisible()
		await expect(page).toHaveURL(/\/master\/payment-methods(\?.*)?$/)
	})

	/** Create a digital payment method */
	test('can create a digital payment method', async ({ page, login }) => {
		await login()
		await page.goto('/master/payment-methods/new')

		const suffix = uniqueSuffix()

		await page.getByLabel('Code').fill(`QRIS-E2E-${suffix}`)
		await page.getByLabel('Name', { exact: true }).fill('QRIS E2E')

		await page.getByLabel('Type').click()
		await page.getByRole('option', { name: 'Digital' }).click()

		await page.getByRole('button', { name: 'Create payment method' }).click()

		await expect(page.getByText('Payment method created.')).toBeVisible()
	})

	/** Search/filter payment methods */
	test('can search payment methods', async ({ page, login }) => {
		await login()
		await page.goto('/master/payment-methods')

		await page.getByPlaceholder('Search payment methods...').fill('Cash')

		await expect(page).toHaveURL(/[?&]q=Cash/)
		await expect(page.getByRole('row').filter({ hasText: 'Cash' }).first()).toBeVisible()
	})

	/** Edit an existing payment method */
	test('can edit a payment method via action menu', async ({ page, login }) => {
		await login()
		await page.goto('/master/payment-methods')

		await page.getByPlaceholder('Search payment methods...').fill('DEBIT')
		await expect(page).toHaveURL(/[?&]q=DEBIT/u)

		const row = page.getByRole('row').filter({ hasText: 'DEBIT' })
		await row.getByRole('button', { name: 'Actions' }).click()
		await page.getByRole('menuitem', { name: 'Edit' }).click()

		await expect(page).toHaveURL(/\/master\/payment-methods\/\d+$/)
		await expect(page.getByRole('heading', { name: 'Edit payment method' })).toBeVisible()

		const nameField = page.getByLabel('Name', { exact: true })
		await nameField.clear()
		await nameField.fill('Debit Card Edited')

		await page.getByRole('button', { name: 'Save changes' }).click()

		await expect(page.getByText('Payment method updated.')).toBeVisible()
	})

	/** Delete a payment method via action menu */
	test('can delete a payment method via action menu', async ({ page, login }) => {
		await login()

		const suffix = uniqueSuffix()
		const code = `DELETE-E2E-${suffix}`

		await page.goto('/master/payment-methods/new')
		await page.getByLabel('Code').fill(code)
		await page.getByLabel('Name', { exact: true }).fill('Delete E2E method')
		await page.getByRole('button', { name: 'Create payment method' }).click()
		await expect(page.getByText('Payment method created.')).toBeVisible()
		await expect(page).toHaveURL(/\/master\/payment-methods(\?.*)?$/)

		await page.getByPlaceholder('Search payment methods...').fill(code)
		await expect(page).toHaveURL(new RegExp(`[?&]q=${code}`))

		const row = page.getByRole('row').filter({ hasText: code })
		await row.getByRole('button', { name: 'Actions' }).click()
		await page.getByRole('menuitem', { name: 'Delete' }).click()

		const dialog = page.locator('[data-slot="dialog-content"]')
		await expect(dialog).toBeVisible()
		await expect(dialog.getByRole('heading', { name: 'Delete payment method?' })).toBeVisible()
		await dialog.getByRole('button', { name: 'Delete' }).click()

		await expect(page.getByText('Payment method deleted.')).toBeVisible()
	})

	/** Validation: name must be at least 3 characters */
	test('shows a validation error for a short name', async ({ page, login }) => {
		await login()
		await page.goto('/master/payment-methods/new')

		await page.getByLabel('Code').fill('TEST')
		await page.getByLabel('Name', { exact: true }).fill('ab')
		await page.getByLabel('Name', { exact: true }).press('Tab')

		await expect(page.getByText('Name must be at least 3 characters')).toBeVisible()
		// Submit stays enabled while invalid (docs/web/08-form-design.md, Rule 3).
		await expect(page.getByRole('button', { name: 'Create payment method' })).toBeEnabled()
	})
})
