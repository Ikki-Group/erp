import { EntityEditorPage } from '@/components/shared/entity-editor-page.tsx'

import type { PaymentMethodDto } from '../dto/index.ts'
import { PaymentMethodFormFields, usePaymentMethodForm } from './payment-method-form.tsx'

/** Create (no `method`) or edit page body. Mount it keyed by entity ID once the detail has loaded. */
export function PaymentMethodEditor({
	method,
	canWrite,
	onDone,
}: {
	method?: PaymentMethodDto
	canWrite: boolean
	onDone: () => void
}) {
	const form = usePaymentMethodForm({ method, canWrite, onSaved: onDone })

	return (
		<EntityEditorPage
			title={method ? 'Edit payment method' : 'Add payment method'}
			description={
				method ? `Update the details for ${method.name}.` : 'Create a new payment method.'
			}
			form={form}
			submitLabel={method ? 'Save changes' : 'Create payment method'}
			onCancel={onDone}
			readOnly={!canWrite}
			actions={
				!canWrite ? (
					<p className="text-xs text-muted-foreground">
						You don&apos;t have permission to {method ? 'edit' : 'create'} payment methods.
					</p>
				) : undefined
			}
		>
			<fieldset disabled={!canWrite} className="contents">
				<PaymentMethodFormFields form={form} />
			</fieldset>
		</EntityEditorPage>
	)
}
