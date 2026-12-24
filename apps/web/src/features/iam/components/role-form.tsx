import { useMemo, useState } from 'react'

import { ChevronRightIcon, SearchIcon, ShieldCheckIcon, XIcon } from 'lucide-react'
import { z } from 'zod'

import { formatFieldError } from '@/lib/form/field-error'
import { useEntityEditor } from '@/lib/form/use-entity-editor'
import { cn } from '@/lib/utils'

import { FormSection } from '@/components/shared/form-section'

import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'

import { roleResource } from '../api.ts'
import { PERMISSION_GROUPS, RoleCreateDto } from '../dto/index.ts'
import type { RoleDto } from '../dto/index.ts'

export interface RoleFormValues {
	code: string
	name: string
	description: string
	permissions: string[]
}

const RoleFormSchema = z.object({
	code: z.string().trim().min(2, 'Code must be at least 2 characters').max(50),
	name: z.string().trim().min(2, 'Name must be at least 2 characters').max(255),
	description: z.string().trim().max(500, 'Description must be at most 500 characters'),
	permissions: RoleCreateDto.shape.permissions,
})

export const EMPTY_ROLE_FORM_VALUES: RoleFormValues = {
	code: '',
	name: '',
	description: '',
	permissions: [],
}

export function toRoleFormValues(role: RoleDto): RoleFormValues {
	return {
		code: role.code,
		name: role.name,
		description: role.description,
		permissions: role.permissions,
	}
}

export function toRoleInput(values: RoleFormValues): RoleCreateDto {
	return RoleCreateDto.parse(values)
}

export async function saveRole(input: RoleCreateDto, role?: RoleDto) {
	if (role?.isSystem) {
		throw new Error('System roles cannot be changed.')
	}
	return role
		? roleResource.update.fetch({ ...input, id: role.id })
		: roleResource.create.fetch(input)
}

export function useRoleForm({
	role,
	onSaved,
}: {
	role?: RoleDto
	onSaved: () => void | Promise<void>
}) {
	return useEntityEditor({
		defaultValues: role ? toRoleFormValues(role) : EMPTY_ROLE_FORM_VALUES,
		schema: RoleFormSchema,
		mutation: {
			mutationFn: (input: RoleCreateDto) => saveRole(input, role),
		},
		toPayload: toRoleInput,
		successMessage: role ? 'Role updated.' : 'Role created.',
		onSaved,
	})
}

export type RoleForm = ReturnType<typeof useRoleForm>

function permissionLabel(permission: string): string {
	const action = permission.split('.').slice(1).join('.')
	return action.replaceAll('-', ' ').replace(/\b\w/gu, (letter) => letter.toUpperCase())
}

type PermissionsPickerProps = { value: string[] } & (
	| { readOnly: true; onChange?: never }
	| { readOnly?: false; onChange: (next: string[]) => void }
)

function PermissionsPicker({ value, onChange, readOnly }: PermissionsPickerProps) {
	const [query, setQuery] = useState('')
	const [expandedGroups, setExpandedGroups] = useState<Set<string>>(() => new Set())
	const normalizedQuery = query.trim().toLowerCase()
	const searching = normalizedQuery.length > 0
	const totalPermissions = PERMISSION_GROUPS.reduce(
		(total, group) => total + group.permissions.length,
		0,
	)
	const selectedCount = value.length

	const visibleGroups = useMemo(
		() =>
			PERMISSION_GROUPS.map((group) => ({
				...group,
				permissions: group.permissions.filter(
					(permission) =>
						!normalizedQuery ||
						permission.toLowerCase().includes(normalizedQuery) ||
						group.label.toLowerCase().includes(normalizedQuery),
				),
			})).filter((group) => group.permissions.length > 0),
		[normalizedQuery],
	)

	const togglePermission = (permission: string) => {
		if (readOnly) return
		const has = value.includes(permission)
		onChange(has ? value.filter((item) => item !== permission) : [...value, permission])
	}

	const toggleGroup = (permissions: readonly string[]) => {
		if (readOnly) return
		const allChecked = permissions.every((permission) => value.includes(permission))
		if (allChecked) {
			onChange(value.filter((permission) => !permissions.includes(permission)))
			return
		}
		onChange([...new Set([...value, ...permissions])])
	}

	const selectAll = () => {
		if (!readOnly) onChange(PERMISSION_GROUPS.flatMap((group) => group.permissions))
	}

	const toggleGroupOpen = (module: string) => {
		setExpandedGroups((previous) => {
			const next = new Set(previous)
			if (next.has(module)) next.delete(module)
			else next.add(module)
			return next
		})
	}

	return (
		<div className="space-y-2">
			<div className="flex flex-wrap items-center justify-between gap-2">
				<div>
					<Label>Permissions</Label>
					<p className="text-xs text-muted-foreground">Choose what this role can do.</p>
				</div>
				<Badge variant={selectedCount > 0 ? 'secondary' : 'outline'}>
					{selectedCount}/{totalPermissions} selected
				</Badge>
			</div>

			<div className="flex flex-wrap items-center gap-2">
				<div className="relative min-w-56 flex-1">
					<SearchIcon className="absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
					<Input
						value={query}
						onChange={(event) => setQuery(event.target.value)}
						placeholder="Search permissions..."
						className="h-ctl pl-8 pr-8 text-ui"
						aria-label="Search permissions"
					/>
					{query && (
						<Button
							type="button"
							variant="ghost"
							size="icon-sm"
							className="absolute right-1 top-1/2 -translate-y-1/2"
							onClick={() => setQuery('')}
							aria-label="Clear permission search"
						>
							<XIcon />
						</Button>
					)}
				</div>
				{!readOnly && (
					<>
						<Button type="button" variant="outline" size="sm" onClick={selectAll}>
							Select all
						</Button>
						<Button
							type="button"
							variant="ghost"
							size="sm"
							onClick={() => onChange([])}
							disabled={selectedCount === 0}
						>
							Clear
						</Button>
					</>
				)}
			</div>

			<div className="max-h-96 space-y-2 overflow-y-auto rounded-md border p-2">
				{visibleGroups.length === 0 ? (
					<p className="p-4 text-center text-sm text-muted-foreground">
						No permissions match your search.
					</p>
				) : (
					visibleGroups.map((group) => {
						const selectedInGroup = group.permissions.filter((permission) =>
							value.includes(permission),
						).length
						const allChecked = selectedInGroup === group.permissions.length
						const someChecked = selectedInGroup > 0 && !allChecked
						const open = searching || expandedGroups.has(group.module)

						return (
							<div key={group.module} className="rounded-md border bg-muted/30 p-3">
								<div className="flex items-center gap-2">
									<Checkbox
										className="min-h-6 min-w-6"
										aria-label={`Select all ${group.label} permissions`}
										checked={allChecked}
										indeterminate={someChecked}
										disabled={readOnly}
										onCheckedChange={() => toggleGroup(group.permissions)}
									/>
									<button
										type="button"
										aria-expanded={open}
										onClick={() => toggleGroupOpen(group.module)}
										className="flex min-h-6 flex-1 items-center gap-1.5 rounded text-left"
									>
										<ChevronRightIcon
											className={cn(
												'size-3.5 shrink-0 text-muted-foreground transition-transform',
												open && 'rotate-90',
											)}
										/>
										<span className="text-sm font-medium">{group.label}</span>
									</button>
									<span className="text-xs tabular-nums text-muted-foreground">
										{selectedInGroup}/{group.permissions.length}
									</span>
								</div>
								{open && (
									<div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
										{group.permissions.map((permission) => (
											<label
												key={permission}
												className="flex min-h-6 items-center gap-2 rounded px-1.5 text-xs hover:bg-muted/50"
											>
												<Checkbox
													checked={value.includes(permission)}
													disabled={readOnly}
													onCheckedChange={() => togglePermission(permission)}
													className="size-3.5"
												/>
												<span className="truncate" title={permission}>
													{permissionLabel(permission)}
												</span>
											</label>
										))}
									</div>
								)}
							</div>
						)
					})
				)}
			</div>
		</div>
	)
}

export function RoleFormFields({ form }: { form: RoleForm }) {
	return (
		<>
			<FormSection title="Role" icon={<ShieldCheckIcon />}>
				<div className="grid gap-5 sm:grid-cols-2">
					<form.AppField name="code">
						{(field) => <field.TextField label="Code" placeholder="e.g. manager" />}
					</form.AppField>
					<form.AppField name="name">
						{(field) => <field.TextField label="Name" placeholder="e.g. Store manager" />}
					</form.AppField>
				</div>

				<form.AppField name="description">
					{(field) => (
						<field.TextareaField
							label="Description"
							placeholder="Describe what this role is responsible for..."
							maxLength={500}
							rows={3}
						/>
					)}
				</form.AppField>

				<form.AppField name="permissions">
					{(field) => {
						const error = field.state.meta.isTouched
							? formatFieldError(field.state.meta.errors)
							: undefined
						return (
							<div className="space-y-1.5">
								<PermissionsPicker
									value={field.state.value}
									onChange={(value) => field.handleChange(value)}
								/>
								{error && (
									<p role="alert" className="text-xs text-destructive">
										{error}
									</p>
								)}
							</div>
						)
					}}
				</form.AppField>
			</FormSection>
		</>
	)
}

/** Presentation only: viewing a system role never creates an editing session or mutation. */
export function RoleDetails({ role }: { role: RoleDto }) {
	return (
		<div className="grid gap-5">
			<dl className="grid gap-4 sm:grid-cols-2">
				<div className="space-y-1">
					<dt className="text-xs text-muted-foreground">Code</dt>
					<dd className="break-words font-mono text-sm">{role.code}</dd>
				</div>
				<div className="space-y-1">
					<dt className="text-xs text-muted-foreground">Name</dt>
					<dd className="break-words text-sm">{role.name}</dd>
				</div>
				<div className="space-y-1 sm:col-span-2">
					<dt className="text-xs text-muted-foreground">Description</dt>
					<dd className="whitespace-pre-wrap break-words text-sm">{role.description || '—'}</dd>
				</div>
			</dl>
			<PermissionsPicker value={role.permissions} readOnly />
		</div>
	)
}
