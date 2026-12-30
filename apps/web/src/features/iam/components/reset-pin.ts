import { isApiError } from '@/lib/api/index.ts'

import { confirm } from '@/components/shared/confirm.tsx'

import { toast } from '@/components/ui/toast'

import { userResource } from '../api.ts'

/** Clears the user's cashier PIN after a confirmation; they set a new one from My account. */
export async function resetUserPin(user: { id: number; name: string }): Promise<boolean> {
	return confirm({
		title: 'Reset PIN?',
		description: `${user.name} will not be able to unlock the POS tablet until they set a new PIN from My account. Tablets drop the old PIN at their next sync.`,
		confirmLabel: 'Reset PIN',
		variant: 'destructive',
		onConfirm: async () => {
			try {
				await userResource.resetPin.fetch({ id: user.id })
				toast.add({ title: 'PIN reset.', type: 'success' })
			} catch (error) {
				const message = isApiError(error)
					? error.friendlyMessage
					: 'Something went wrong. Try again.'
				throw new Error(message, { cause: error })
			}
		},
	})
}
