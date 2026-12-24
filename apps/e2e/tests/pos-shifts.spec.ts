import type { Page } from '@playwright/test'

import { test, expect } from './fixtures/auth.fixture'

const openButton = (page: Page) => page.getByRole('button', { name: 'Open shift' })
const closeButton = (page: Page) => page.getByRole('button', { name: 'Close shift' })
const dialog = (page: Page) => page.locator('[data-slot="dialog-content"]')

/** Navigate to the shifts page and wait for the active-shift query to resolve. */
async function gotoShifts(page: Page) {
	const activeShift = page.waitForResponse(
		(r) => r.url().includes('/pos/shift/active') && r.status() === 200,
	)
	await page.goto('/pos/shifts')
	await activeShift
}

/** Close the location's active shift so a test starts from a known state. */
async function ensureNoActiveShift(page: Page) {
	// The header action settles once the active-shift query resolves: an active shift
	// shows "Close shift", and a location without one shows "Open shift".
	await expect(openButton(page).or(closeButton(page)).first()).toBeVisible()
	if (!(await closeButton(page).isVisible())) {
		await expect(openButton(page)).toBeVisible()
		return
	}

	await closeButton(page).click()
	await page.getByLabel('Closing cash').fill('0')
	await dialog(page).getByRole('button', { name: 'Close shift' }).click()
	await expect(page.getByText('Shift closed.')).toBeVisible()
	// Let the dialog finish its exit animation so the next click cannot be
	// swallowed by the still-mounted overlay.
	await expect(dialog(page)).toBeHidden()
	await expect(openButton(page).first()).toBeVisible()
}

/** Open a shift with the given opening cash from the shifts page. */
async function openShift(page: Page, openingCash: string) {
	await openButton(page).first().click()
	await page.getByLabel('Opening cash').fill(openingCash)
	await dialog(page).getByRole('button', { name: 'Open shift' }).click()
	await expect(page.getByText('Shift opened.')).toBeVisible()
}

test.describe('POS Shifts - Open/Close', () => {
	// A shift is per-location state; keep this file's tests from racing each other.
	test.describe.configure({ mode: 'serial' })

	/** Page loads and shows header */
	test('displays shifts page with header', async ({ page, login }) => {
		await login()
		await page.goto('/pos/shifts')

		await expect(page.getByRole('heading', { name: 'Shift' })).toBeVisible()
		await expect(page.getByText('Manage cashier shifts for this location.')).toBeVisible()
	})

	/** Open shift button is visible when no shift is active */
	test('shows Open shift button when no active shift', async ({ page, login }) => {
		await login()
		await gotoShifts(page)

		await ensureNoActiveShift(page)

		await expect(page.getByRole('button', { name: 'Open shift' }).first()).toBeVisible()
	})

	/** Opening shift dialog */
	test('opens shift dialog when clicking Open shift', async ({ page, login }) => {
		await login()
		await gotoShifts(page)

		await ensureNoActiveShift(page)
		await page.getByRole('button', { name: 'Open shift' }).first().click()

		await expect(dialog(page)).toBeVisible()
		await expect(dialog(page).getByRole('heading', { name: 'Open shift' })).toBeVisible()
		await expect(page.getByLabel('Opening cash')).toBeVisible()

		await dialog(page).getByRole('button', { name: 'Cancel' }).click()
	})

	/** Open a shift end-to-end */
	test('can open a shift with starting cash', async ({ page, login }) => {
		await login()
		await gotoShifts(page)

		await ensureNoActiveShift(page)
		await openShift(page, '500000')

		await expect(page.getByText('Active shift')).toBeVisible()
	})

	/** Status filter is reflected in the URL (URL-driven list state) */
	test('reflects the status filter in the URL', async ({ page, login }) => {
		await login()
		await page.goto('/pos/shifts')

		// Pick a status from the toolbar filter; the choice is pushed to the URL
		// as ?status=... and survives a reload (shareable, refresh-stable).
		await page.getByRole('combobox', { name: 'Status' }).click()
		await page.getByRole('option', { name: 'Open' }).click()

		await expect(page).toHaveURL(/[?&]status=open/)

		await page.reload()
		await expect(page).toHaveURL(/[?&]status=open/)
	})

	/** Active shift indicator shown + close flow */
	test('shows active indicator and can close shift', async ({ page, login }) => {
		await login()
		await gotoShifts(page)

		await ensureNoActiveShift(page)
		await openShift(page, '100000')

		// Verify active indicator
		await expect(page.getByText('Active shift')).toBeVisible()

		// Close the shift
		await page.getByRole('button', { name: 'Close shift' }).click()

		await expect(dialog(page)).toBeVisible()
		await expect(dialog(page).getByRole('heading', { name: 'Close shift' })).toBeVisible()

		await page.getByLabel('Closing cash').fill('100000')
		await dialog(page).getByRole('button', { name: 'Close shift' }).click()

		await expect(page.getByText('Shift closed.')).toBeVisible()
	})
})
