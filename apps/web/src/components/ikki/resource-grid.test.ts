import { expect, it } from 'vitest'

import { tabFilterValue } from './resource-grid'
it("maps the 'all' status tab to no filter and keeps any other value", () => {
	expect(tabFilterValue('all')).toBeUndefined()
	expect(tabFilterValue<'draft' | 'posted'>('draft')).toBe('draft')
})
