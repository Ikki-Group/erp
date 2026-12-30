import { format } from 'date-fns'
import { z } from 'zod'

import { isApiError } from '@/lib/api/index.ts'
import { FormDialogFooter, FormRoot, useEntityEditor } from '@/lib/form/index.ts'

import { confirm } from '@/components/shared/confirm.tsx'
import { formDialog } from '@/components/shared/form-dialog.tsx'

import { Button } from '@/components/ui/button'
import { DialogFooter } from '@/components/ui/dialog'
import { toast } from '@/components/ui/toast'

import { deviceResource } from '../api.ts'
import { DeviceCreateDto } from '../dto/index.ts'
import type { DeviceDto, DevicePairingCodeDto } from '../dto/index.ts'

const PairDeviceSchema = z.object({
	name: z.string().trim().min(1, 'Enter a device name').max(100),
})

/** `ABCDEFGH` reads as `ABCD-EFGH`; the tablet accepts either. */
function groupCode(code: string): string {
	return `${code.slice(0, 4)}-${code.slice(4)}`
}

function errorText(error: unknown): string {
	return isApiError(error) ? error.friendlyMessage : 'Something went wrong. Try again.'
}

interface PairDeviceFormBodyProps {
	locationId: number
	close: (result?: boolean) => void
	onIssued: (issued: DevicePairingCodeDto, name: string) => void
}

function PairDeviceFormBody({ locationId, close, onIssued }: PairDeviceFormBodyProps) {
	const form = useEntityEditor({
		defaultValues: { name: '' },
		schema: PairDeviceSchema,
		mutation: deviceResource.create.mutationOptions({
			onSuccess: (result, payload) => onIssued(result.data, payload.name),
		}),
		toPayload: (values) => DeviceCreateDto.parse({ locationId, name: values.name }),
		successMessage: 'Device registered.',
		onSaved: () => close(true),
	})

	return (
		<form.AppForm>
			<FormRoot form={form} className="grid gap-4">
				<form.AppField name="name">
					{(field) => (
						<field.TextField
							label="Device name"
							description="Where the tablet is used, e.g. Front counter."
							autoFocus
						/>
					)}
				</form.AppField>
				<form.FormError />
				<FormDialogFooter onCancel={() => close(false)} submitLabel="Create pairing code" />
			</FormRoot>
		</form.AppForm>
	)
}

function PairingCodeBody({
	issued,
	close,
}: {
	issued: DevicePairingCodeDto
	close: (result?: boolean) => void
}) {
	return (
		<>
			<div className="grid gap-2 rounded-lg border p-4">
				<p className="text-xs text-muted-foreground">Pairing code</p>
				<p
					className="font-mono text-2xl font-semibold tracking-widest tabular-nums"
					aria-label={`Pairing code ${issued.pairingCode.split('').join(' ')}`}
				>
					{groupCode(issued.pairingCode)}
				</p>
				<p className="text-sm text-muted-foreground">
					Valid until {format(issued.pairingExpiresAt, 'HH:mm')} (15 minutes), single use. It is
					shown only now.
				</p>
			</div>
			<DialogFooter>
				<Button type="button" autoFocus onClick={() => close(true)}>
					Done
				</Button>
			</DialogFooter>
		</>
	)
}

function showPairingCode(issued: DevicePairingCodeDto, deviceName: string): Promise<boolean> {
	return formDialog({
		title: `Pair ${issued.code}`,
		description: `Enter this code on the tablet's pairing screen to connect "${deviceName}".`,
		// oxlint-disable-next-line react/no-unstable-nested-components
		content: ({ close }) => <PairingCodeBody issued={issued} close={close} />,
	})
}

/** Registers a tablet at the Store, then shows its one-time pairing code once. */
export async function pairDevice(location: { id: number; name: string }): Promise<boolean> {
	let issued: DevicePairingCodeDto | undefined
	let name = ''
	const saved = await formDialog({
		title: 'Pair a tablet',
		description: `Registers a POS tablet at ${location.name} and creates a one-time pairing code.`,
		// oxlint-disable-next-line react/no-unstable-nested-components
		content: ({ close }) => (
			<PairDeviceFormBody
				locationId={location.id}
				close={close}
				onIssued={(result, deviceName) => {
					issued = result
					name = deviceName
				}}
			/>
		),
	})
	if (!saved || !issued) return false
	return showPairingCode(issued, name)
}

/** Re-pair: a new code for the device; the tablet holding the old credential is signed out. */
export async function issuePairingCode(device: DeviceDto): Promise<boolean> {
	let issued: DevicePairingCodeDto | undefined
	const confirmed = await confirm({
		title: `New pairing code for ${device.code}?`,
		description:
			device.status === 'paired'
				? `"${device.name}" will be signed out and has to be paired again with the new code.`
				: `Any earlier code for "${device.name}" stops working.`,
		confirmLabel: 'Create pairing code',
		variant: device.status === 'paired' ? 'destructive' : 'default',
		onConfirm: async () => {
			try {
				issued = (await deviceResource.issuePairingCode(device.id).fetch()).data
			} catch (error) {
				throw new Error(errorText(error), { cause: error })
			}
		},
	})
	if (!confirmed || !issued) return false
	return showPairingCode(issued, device.name)
}

export async function revokeDevice(device: DeviceDto): Promise<boolean> {
	return confirm({
		title: `Revoke ${device.code}?`,
		description: `"${device.name}" stops syncing at once and can no longer send orders to the server. Orders not yet synced stay on the tablet. You can pair it again later with a new code.`,
		confirmLabel: 'Revoke device',
		variant: 'destructive',
		onConfirm: async () => {
			try {
				await deviceResource.revoke(device.id).fetch()
				toast.add({ title: `${device.code} revoked.`, type: 'success' })
			} catch (error) {
				throw new Error(errorText(error), { cause: error })
			}
		},
	})
}
