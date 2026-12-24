import { expect, test } from 'vitest'

import { cn } from './utils'

test('cn keeps text color when a custom font size is present', () => {
	expect(cn('text-primary-foreground', 'text-ui')).toBe('text-primary-foreground text-ui')
	expect(cn('text-ui', 'text-xs')).toBe('text-xs')
	expect(cn('h-ctl', 'h-ctl-sm')).toBe('h-ctl-sm')
	expect(cn('h-ctl', 'h-9')).toBe('h-9')
})
