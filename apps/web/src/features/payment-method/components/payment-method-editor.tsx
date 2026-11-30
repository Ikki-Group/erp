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
			title={method ? 'Ubah Metode Pembayaran' : 'Tambah Metode Pembayaran'}
			description={method ? `Perbarui data ${method.name}.` : 'Buat metode pembayaran baru.'}
			form={form}
			submitLabel={method ? 'Simpan Perubahan' : 'Buat metode pembayaran'}
			onCancel={onDone}
			readOnly={!canWrite}
			actions={
				!canWrite ? (
					<p className="text-xs text-muted-foreground">
						Anda tidak memiliki izin untuk {method ? 'mengubah' : 'membuat'} metode pembayaran.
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
