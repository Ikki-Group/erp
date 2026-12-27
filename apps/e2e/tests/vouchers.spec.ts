import { test, expect } from './fixtures/auth.fixture'
import type { Page } from '@playwright/test'
import { uniqueSuffix } from './helpers/test-data'

/** Local ISO date (YYYY-MM-DD) matching the calendar's `data-day` attribute. */
function isoDate(date: Date) {
	const month = String(date.getMonth() + 1).padStart(2, '0')
	const day = String(date.getDate()).padStart(2, '0')
	return `${date.getFullYear()}-${month}-${day}`
}

/**
 * Opens the labelled date picker and clicks `date`, advancing month by month
 * until the day cell is rendered (react-day-picker keeps `data-day` on the cell).
 */
async function pickDate(page: Page, label: string, date: Date) {
	await page.getByLabel(label).click()
	const popover = page.locator('[data-slot="popover-content"]').filter({ visible: true })
	// Two months render side by side; the second one repeats the first one's last days as
	// outside days (`data-outside`), so skip those or the same date matches twice.
	const cell = popover.locator(`[data-day="${isoDate(date)}"]:not([data-outside]) button`)
	for (let i = 0; i < 12 && !(await cell.isVisible()); i++) {
		await popover
			.getByRole('button', { name: 'Next month' })
			.filter({ visible: true })
			.first()
			.click()
	}
	await cell.click()
}

/** Opens the create page and fills the voucher form, then submits it. */
async function createVoucher(
	page: Page,
	options: { code: string; name: string; type?: 'percentage' | 'fixed'; value?: string },
) {
	const { code, name, type = 'percentage', value = '20' } = options
	await page.goto('/pos/vouchers')
	await page.getByRole('button', { name: 'Add voucher' }).first().click()
	await expect(page.getByRole('heading', { name: 'Add voucher' })).toBeVisible()

	await page.getByLabel('Code').fill(code)
	await page.getByLabel('Name', { exact: true }).fill(name)

	if (type === 'fixed') {
		await page.getByLabel('Type').click()
		await page.getByRole('option', { name: 'Fixed amount (Rp)' }).click()
	}

	await page.getByLabel(type === 'percentage' ? 'Value (%)' : 'Value', { exact: true }).fill(value)

	const today = new Date()
	const future = new Date(today.getTime() + 30 * 24 * 60 * 60 * 1000)
	await pickDate(page, 'Valid from', today)
	await pickDate(page, 'Valid until', future)

	await page.getByRole('button', { name: 'Create voucher' }).click()
	await expect(page.getByText('Voucher created.')).toBeVisible()
	await expect(page).toHaveURL(/\/pos\/vouchers(\?.*)?$/u)
}

/** Pins the voucher row by searching for its code. */
async function searchVoucher(page: Page, code: string) {
	// Reload the list so a still-committing post-create redirect can't wipe the
	// debounced search navigation.
	await page.goto('/pos/vouchers')
	await page.getByPlaceholder('Search vouchers...').fill(code)
	await expect(page).toHaveURL(/[?&]q=/u)
	const row = page.getByRole('row').filter({ hasText: code })
	await expect(row).toBeVisible()
	return row
}

test.describe('Vouchers - CRUD', () => {
	/** Page loads and shows header */
	test('displays vouchers page with header', async ({ page, login }) => {
		await login()
		await page.goto('/pos/vouchers')

		await expect(page.getByRole('heading', { name: 'Voucher' })).toBeVisible()
		await expect(page.getByText('Manage discount vouchers for POS payments.')).toBeVisible()
	})

	/** Add voucher button is visible */
	test('shows Add voucher button', async ({ page, login }) => {
		await login()
		await page.goto('/pos/vouchers')

		await expect(page.getByRole('button', { name: 'Add voucher' }).first()).toBeVisible()
	})

	/** Opening the create page */
	test('opens create page when clicking Add voucher', async ({ page, login }) => {
		await login()
		await page.goto('/pos/vouchers')

		await page.getByRole('button', { name: 'Add voucher' }).first().click()

		await expect(page).toHaveURL(/\/pos\/vouchers\/new/)
		await expect(page.getByRole('heading', { name: 'Add voucher' })).toBeVisible()
	})

	/** Create a percentage voucher end-to-end */
	test('can create a percentage voucher', async ({ page, login }) => {
		await login()
		const code = `DISC20-E2E-${uniqueSuffix()}`

		await createVoucher(page, { code, name: `Discount 20% E2E ${uniqueSuffix()}` })

		await searchVoucher(page, code)
	})

	/** Create a fixed voucher */
	test('can create a fixed voucher', async ({ page, login }) => {
		await login()
		const code = `HEMAT-E2E-${uniqueSuffix()}`

		await createVoucher(page, {
			code,
			name: `Save 10k E2E ${uniqueSuffix()}`,
			type: 'fixed',
			value: '10000',
		})

		await searchVoucher(page, code)
	})

	/** Search/filter vouchers */
	test('can search vouchers', async ({ page, login }) => {
		await login()
		const code = `SEARCH-E2E-${uniqueSuffix()}`
		await createVoucher(page, { code, name: `Search Voucher E2E ${uniqueSuffix()}` })

		await searchVoucher(page, code)
	})

	/** Filter by status */
	test('can filter vouchers by status', async ({ page, login }) => {
		await login()
		const code = `FILTER-E2E-${uniqueSuffix()}`
		await createVoucher(page, { code, name: `Filter Voucher E2E ${uniqueSuffix()}` })

		const row = await searchVoucher(page, code)

		await page.getByRole('tab', { name: 'Inactive', exact: true }).click()
		await expect(row).toBeHidden()

		await page.getByRole('tab', { name: 'Active', exact: true }).click()
		await expect(row).toBeVisible()
	})

	/** Edit an existing voucher */
	test('can edit a voucher via action menu', async ({ page, login }) => {
		await login()
		const code = `EDIT-E2E-${uniqueSuffix()}`
		await createVoucher(page, { code, name: `Edit Voucher E2E ${uniqueSuffix()}` })

		const row = await searchVoucher(page, code)
		await row.getByRole('button', { name: 'Actions' }).click()
		await page.getByRole('menuitem', { name: 'Edit' }).click()

		await expect(page.getByRole('heading', { name: 'Edit voucher' })).toBeVisible()
		const nameField = page.getByLabel('Name', { exact: true })
		await nameField.fill(`Updated voucher ${uniqueSuffix()}`)
		await page.getByRole('button', { name: 'Save changes' }).click()

		await expect(page.getByText('Voucher updated.')).toBeVisible()
	})

	/** Delete a voucher via action menu */
	test('can delete a voucher via action menu', async ({ page, login }) => {
		await login()
		const code = `DELETE-E2E-${uniqueSuffix()}`
		await createVoucher(page, { code, name: `Delete Voucher E2E ${uniqueSuffix()}` })

		const row = await searchVoucher(page, code)
		await row.getByRole('button', { name: 'Actions' }).click()
		await page.getByRole('menuitem', { name: 'Delete' }).click()

		const dialog = page.getByRole('dialog')
		await expect(dialog.getByText('Delete voucher?')).toBeVisible()
		await dialog.getByRole('button', { name: 'Delete voucher' }).click()

		await expect(page.getByText('Voucher deleted.')).toBeVisible()
	})

	/** Validation: cross-field — validUntil must be after validFrom */
	test('shows validation error when validUntil is before validFrom', async ({ page, login }) => {
		await login()
		await page.goto('/pos/vouchers')
		await page.getByRole('button', { name: 'Add voucher' }).first().click()

		await page.getByLabel('Code').fill(`INVALID-DATE-${uniqueSuffix()}`)
		await page.getByLabel('Name', { exact: true }).fill('Invalid date test')
		await page.getByLabel('Value (%)', { exact: true }).fill('10')

		const today = new Date()
		const future = new Date(today.getTime() + 40 * 24 * 60 * 60 * 1000)
		await pickDate(page, 'Valid from', future)
		await pickDate(page, 'Valid until', today)

		await page.getByLabel('Code').click()

		await expect(page.getByText('Valid until must be after valid from')).toBeVisible()
	})

	/** Validation: percentage value cannot exceed 100 */
	test('shows validation error when percentage exceeds 100', async ({ page, login }) => {
		await login()
		await page.goto('/pos/vouchers')
		await page.getByRole('button', { name: 'Add voucher' }).first().click()

		await page.getByLabel('Code').fill(`OVER100-${uniqueSuffix()}`)
		await page.getByLabel('Name', { exact: true }).fill('Over 100 percent test')
		await page.getByLabel('Value (%)', { exact: true }).fill('150')

		const today = new Date()
		const future = new Date(today.getTime() + 30 * 24 * 60 * 60 * 1000)
		await pickDate(page, 'Valid from', today)
		await pickDate(page, 'Valid until', future)

		await page.getByLabel('Code').click()

		await expect(page.getByText('Percentage cannot exceed 100')).toBeVisible()
	})

	/** Validation: form requires name with min length */
	test('shows validation error for empty required fields', async ({ page, login }) => {
		await login()
		await page.goto('/pos/vouchers')
		await page.getByRole('button', { name: 'Add voucher' }).first().click()

		await page.getByRole('button', { name: 'Create voucher' }).click()

		await expect(page.getByText('Enter a code')).toBeVisible()
		await expect(page.getByText('Name must be at least 3 characters')).toBeVisible()
		await expect(page.getByText('Valid until is required')).toBeVisible()
	})
})

test.describe('Vouchers - Status Display', () => {
	/** Voucher list shows status badges */
	test('displays status badges for vouchers', async ({ page, login }) => {
		await login()
		const code = `STATUS-E2E-${uniqueSuffix()}`
		await createVoucher(page, { code, name: `Status Voucher E2E ${uniqueSuffix()}` })

		const row = await searchVoucher(page, code)
		await expect(row.getByText('Active', { exact: true })).toBeVisible()
	})

	/** Usage display shows count format */
	test('displays usage count in correct format', async ({ page, login }) => {
		await login()
		const code = `USAGE-E2E-${uniqueSuffix()}`
		await createVoucher(page, { code, name: `Usage Voucher E2E ${uniqueSuffix()}` })

		const row = await searchVoucher(page, code)
		await expect(row.getByText('0 / Unlimited')).toBeVisible()
	})
})

test.describe('Vouchers - Empty State', () => {
	/** Shows empty state when no vouchers exist */
	test('displays empty state with action button', async ({ page, login }) => {
		await login()
		await page.goto('/pos/vouchers')

		const emptyState = page.getByText('No vouchers yet')
		if (await emptyState.isVisible({ timeout: 3000 }).catch(() => false)) {
			await expect(page.getByRole('button', { name: 'Add voucher' }).first()).toBeVisible()
		}
	})
})
