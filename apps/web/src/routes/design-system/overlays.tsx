import { useState } from 'react'

import { createFileRoute } from '@tanstack/react-router'

import { ArrowLeftRightIcon, BoxesIcon, PackageIcon, SearchIcon, UsersIcon } from 'lucide-react'
import { z } from 'zod'

import { FormDialogFooter, useEntityForm } from '@/lib/form/index.ts'

import {
	CommandMenu,
	PageHeader,
	RecordSheet,
	StatusFlow,
	useCommandShortcut,
} from '@/components/ikki'
import type { CommandAction } from '@/components/ikki'
import {
	confirm,
	ConfirmDialog,
	confirmInput,
	DetailList,
	formDialog,
	PageSection,
	StatusBadge,
} from '@/components/shared'

import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Kbd, KbdGroup } from '@/components/ui/kbd'
import {
	Popover,
	PopoverContent,
	PopoverDescription,
	PopoverHeader,
	PopoverTitle,
	PopoverTrigger,
} from '@/components/ui/popover'
import { Separator } from '@/components/ui/separator'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'

import { TransferApprovalDemo } from './-demos/transfer-approval'

export const Route = createFileRoute('/design-system/overlays')({
	component: OverlaysPage,
})

function OverlaysPage() {
	return (
		<div className="space-y-10">
			<PageHeader
				title="Overlays"
				description="Dialogs, confirmations, tooltips, and popovers — floating UI layered above the page."
			/>

			{/* ─── CONFIRM DIALOG ─── */}
			<PageSection title="Confirm Dialog" description="Confirmation before destructive actions.">
				<div className="flex gap-3">
					<ConfirmDialog
						title="Delete material?"
						description="This action cannot be undone. The material will be permanently removed."
						confirmLabel="Delete"
						variant="destructive"
						onConfirm={() => {}}
					>
						<Button variant="destructive" size="sm">
							Delete (destructive)
						</Button>
					</ConfirmDialog>
					<ConfirmDialog
						title="Approve transfer?"
						description="Once approved, stock will be deducted from the source location."
						confirmLabel="Approve"
						onConfirm={() => {}}
					>
						<Button variant="outline" size="sm">
							Approve (default)
						</Button>
					</ConfirmDialog>
				</div>
			</PageSection>

			<Separator />

			{/* ─── CONFIRM (react-call) ─── */}
			<PageSection
				id="confirm"
				title="Confirm (react-call)"
				description="Use for consequential actions with a short review. Keep Cancel visible after errors, preserve context, and allow retry. Use a full page, not a confirmation, for multi-field editing."
			>
				<div className="flex flex-wrap gap-3">
					<Button
						variant="destructive"
						size="sm"
						onClick={async () => {
							const accepted = await confirm({
								title: 'Delete material?',
								description:
									'This action cannot be undone. The material will be permanently removed.',
								confirmLabel: 'Delete',
								variant: 'destructive',
							})
							if (accepted) alert('Deleted!')
						}}
					>
						Simple confirm
					</Button>
					<Button
						variant="outline"
						size="sm"
						onClick={async () => {
							const accepted = await confirm({
								title: 'Approve transfer?',
								description: 'Once approved, stock will be deducted from the source location.',
								confirmLabel: 'Approve',
								onConfirm: async () => {
									// oxlint-disable-next-line no-promise-executor-return
									await new Promise((r) => setTimeout(r, 2000))
								},
							})
							if (accepted) alert('Approved!')
						}}
					>
						Async confirm (2s delay)
					</Button>
					<Button
						variant="destructive"
						size="sm"
						onClick={async () => {
							const accepted = await confirm({
								title: 'Delete with error?',
								description: 'This will simulate a failed async action.',
								confirmLabel: 'Delete',
								variant: 'destructive',
								onConfirm: async () => {
									// oxlint-disable-next-line no-promise-executor-return
									await new Promise((r) => setTimeout(r, 1000))
									throw new Error('Network error: could not reach server')
								},
							})
							if (accepted) alert('Deleted!')
						}}
					>
						Async confirm (fails)
					</Button>
				</div>
			</PageSection>

			<Separator />

			{/* ─── CONFIRM INPUT (react-call) ─── */}
			<PageSection
				title="Confirm Input (react-call)"
				description="Requires typing a confirmation word before the action can proceed."
			>
				<div className="flex flex-wrap gap-3">
					<Button
						variant="destructive"
						size="sm"
						onClick={async () => {
							const accepted = await confirmInput({
								title: 'Delete "Coffee Beans"?',
								description:
									'This action is permanent and cannot be undone. All stock records will be removed.',
								confirmWord: 'Coffee Beans',
								confirmLabel: 'Delete permanently',
							})
							if (accepted) alert('Deleted!')
						}}
					>
						Simple input confirm
					</Button>
					<Button
						variant="destructive"
						size="sm"
						onClick={async () => {
							const accepted = await confirmInput({
								title: 'Delete "Coffee Beans"?',
								description: 'This will simulate an async deletion with loading state.',
								confirmWord: 'Coffee Beans',
								confirmLabel: 'Delete permanently',
								onConfirm: async () => {
									// oxlint-disable-next-line no-promise-executor-return
									await new Promise((r) => setTimeout(r, 2000))
								},
							})
							if (accepted) alert('Deleted!')
						}}
					>
						Async input confirm (2s)
					</Button>
				</div>
			</PageSection>

			<Separator />

			{/* ─── FORM DIALOG (react-call) ─── */}
			<PageSection
				title="Form Dialog (react-call)"
				description="Imperative form modal with async submit. Header/footer are tinted bands separated from the body by a divider — see components/ui/dialog.tsx."
			>
				<Button
					size="sm"
					onClick={async () => {
						const saved = await formDialog({
							title: 'Quick Add Material',
							description: 'Add a new material to your inventory.',
							// oxlint-disable-next-line react/no-unstable-nested-components
							content: ({ close }) => <QuickAddMaterialDialogBody onDone={close} />,
						})
						if (saved) alert('Material saved!')
					}}
				>
					Open Form Dialog
				</Button>
			</PageSection>

			<Separator />

			{/* ─── UNSAVED CHANGES DIALOG ─── */}
			<PageSection
				title="Unsaved Changes Dialog"
				description="Confirms before navigating away from a dirty form — the same styled confirm() dialog as above, not the browser's native prompt. Real pages get this for free from useUnsavedChangesGuard(form) (lib/form/use-unsaved-changes-guard.ts), which wires it to router navigation and tab close."
			>
				<UnsavedChangesDemo />
			</PageSection>

			<Separator />

			{/* ─── TOOLTIP ─── */}
			<PageSection
				title="Tooltip"
				description="Short, non-interactive hints — e.g. collapsed sidebar labels, icon-only buttons."
			>
				<Tooltip>
					<TooltipTrigger render={<Button variant="outline" size="sm" />}>Hover me</TooltipTrigger>
					<TooltipContent>Additional context shown on hover/focus.</TooltipContent>
				</Tooltip>
			</PageSection>

			<Separator />

			{/* ─── POPOVER ─── */}
			<PageSection
				title="Popover"
				description="Click-triggered floating panel for small, focused content — the base for Select/Combobox/DateRangeFilter."
			>
				<Popover>
					<PopoverTrigger render={<Button variant="outline" size="sm" />}>
						Open popover
					</PopoverTrigger>
					<PopoverContent>
						<PopoverHeader>
							<PopoverTitle>Quick note</PopoverTitle>
							<PopoverDescription>
								Popovers hold small, focused content — not a full form.
							</PopoverDescription>
						</PopoverHeader>
					</PopoverContent>
				</Popover>
			</PageSection>

			<Separator />

			{/* ─── RECORD SHEET ─── */}
			<PageSection
				title="Record Sheet"
				description="A record opened in place over its list (inventory details, audit details): title with status, header actions, a StatusFlow, tabs whose panels stay mounted, and an optional footer pinned below the scrolling body."
			>
				<RecordSheetDemo />
			</PageSection>
			<Separator />
			{/* ─── TRANSFER APPROVAL ─── */}
			<PageSection
				id="transfer-approval"
				title="Stock-transfer approval and exceptions"
				description="A Record Sheet that says who acts next, keeps unavailable actions visible with the reason, and records rejection and resubmission in the history. Switch the acting user to see each role's view. Simulated, nothing is saved."
			>
				<TransferApprovalDemo />
			</PageSection>

			<Separator />

			{/* ─── COMMAND PALETTE ─── */}
			<PageSection
				title="Command Palette"
				description="Global quick-action search — ⌘K / Ctrl+K opens it, type to filter, arrow keys + Enter to run an action. The app shell owns the action list (navigation, “New order”, etc.); this owns the search/filter/keyboard-nav UI."
			>
				<CommandMenuDemo />
			</PageSection>
		</div>
	)
}

function RecordSheetDemo() {
	const [open, setOpen] = useState(false)
	return (
		<>
			<Button variant="outline" onClick={() => setOpen(true)}>
				Open stock transfer
			</Button>
			<RecordSheet
				open={open}
				onOpenChange={setOpen}
				title="TRF-0042"
				description="Gudang Pusat to Outlet Kemang"
				status={<StatusBadge variant="info">In transit</StatusBadge>}
				actions={<Button size="sm">Receive</Button>}
				tabs={[
					{
						id: 'details',
						label: 'Details',
						content: (
							<DetailList
								items={[
									{ label: 'Requested by', value: 'Budi Santoso' },
									{ label: 'Shipped', value: '12 Jan 2026, 09:30' },
									{ label: 'Items', value: '3 materials' },
								]}
							/>
						),
					},
					{
						id: 'activity',
						label: 'Activity',
						content: (
							<p className="text-sm text-muted-foreground">
								Audit entries for this record appear here.
							</p>
						),
					},
				]}
				footer={
					<Button variant="outline" onClick={() => setOpen(false)}>
						Close
					</Button>
				}
			>
				<StatusFlow
					label="Stock transfer status"
					current="in_transit"
					steps={[
						{ value: 'requested', label: 'Requested' },
						{ value: 'in_transit', label: 'In transit' },
						{ value: 'received', label: 'Received' },
					]}
				/>
			</RecordSheet>
		</>
	)
}

// -- Quick-add dialog body demo (useEntityForm, mimics a real quick-add form) --
function QuickAddMaterialDialogBody({ onDone }: { onDone: (result: boolean) => void }) {
	const form = useEntityForm({
		defaultValues: { code: '', name: '' },
		schema: z.object({
			code: z.string().trim().min(1, 'Code is required'),
			name: z.string().trim().min(1, 'Name is required'),
		}),
		onSubmit: async () => {
			// oxlint-disable-next-line no-promise-executor-return
			await new Promise((r) => setTimeout(r, 1500))
			onDone(true)
		},
	})

	return (
		<form.AppForm>
			<form
				onSubmit={(e) => {
					e.preventDefault()
					e.stopPropagation()
					void form.handleSubmit()
				}}
				className="grid gap-4"
			>
				<form.AppField name="code">
					{(field) => <field.TextField label="Code" placeholder="MAT-XXX" />}
				</form.AppField>
				<form.AppField name="name">
					{(field) => <field.TextField label="Name" placeholder="Material name" />}
				</form.AppField>
				<form.FormError />
				<FormDialogFooter onCancel={() => onDone(false)} />
			</form>
		</form.AppForm>
	)
}

// -- Unsaved Changes Dialog demo (mirrors useUnsavedChangesGuard's copy) --
function UnsavedChangesDemo() {
	const [draft, setDraft] = useState('')
	const isDirty = draft.trim().length > 0

	return (
		<div className="max-w-sm space-y-3">
			<Input
				placeholder="Type something to make this dirty..."
				value={draft}
				onChange={(e) => setDraft(e.target.value)}
			/>
			<Button
				variant="outline"
				size="sm"
				onClick={async () => {
					if (!isDirty) {
						alert('Nothing to leave — type something first to simulate a dirty form.')
						return
					}
					const leave = await confirm({
						title: 'Unsaved changes',
						description: 'You have unsaved changes. Leave this page without saving?',
						confirmLabel: 'Leave',
						cancelLabel: 'Stay',
						variant: 'destructive',
					})
					if (leave) {
						setDraft('')
						alert('Left the page — draft discarded.')
					}
				}}
			>
				Simulate leaving the page
			</Button>
		</div>
	)
}

// -- Command menu demo (⌘K / Ctrl+K, mock navigation + quick-create actions) --
function CommandMenuDemo() {
	const [open, setOpen] = useState(false)
	useCommandShortcut(() => setOpen(true))

	const actions: CommandAction[] = [
		{
			id: 'new-transfer',
			label: 'New stock transfer',
			description: 'Move stock between locations',
			icon: <ArrowLeftRightIcon />,
			group: 'Create',
			shortcut: ['⌘', 'N'],
			onSelect: () => alert('Would navigate to /inventory/transfers/new'),
		},
		{
			id: 'new-material',
			label: 'New Material',
			description: 'Add to inventory',
			icon: <BoxesIcon />,
			group: 'Create',
			onSelect: () => alert('Would navigate to /master/materials/new'),
		},
		{
			id: 'go-stock',
			label: 'Stock',
			description: 'Inventory levels by location',
			icon: <PackageIcon />,
			group: 'Navigate',
			keywords: ['inventory', 'warehouse'],
			onSelect: () => alert('Would navigate to /inventory/stock'),
		},
		{
			id: 'go-suppliers',
			label: 'Suppliers',
			icon: <UsersIcon />,
			group: 'Navigate',
			onSelect: () => alert('Would navigate to /master/suppliers'),
		},
	]

	return (
		<div className="flex items-center gap-3">
			<Button variant="outline" size="sm" className="gap-1.5" onClick={() => setOpen(true)}>
				<SearchIcon className="size-3.5" />
				Quick actions
				<KbdGroup className="ml-1">
					<Kbd>⌘</Kbd>
					<Kbd>K</Kbd>
				</KbdGroup>
			</Button>
			<p className="text-xs text-muted-foreground">Or press ⌘K / Ctrl+K anywhere on this page.</p>
			<CommandMenu open={open} onOpenChange={setOpen} actions={actions} />
		</div>
	)
}
