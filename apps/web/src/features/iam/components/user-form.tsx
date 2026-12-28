import { useStore } from '@tanstack/react-form'

import { PlusIcon, TrashIcon } from 'lucide-react'

import { withForm } from '@/lib/form/app-form'

import { FormSection } from '@/components/shared/form-section'

import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group'

import { LocationLookupField } from '@/features/location/components/location-lookup-field'

import { createUserAssignment, emptyUserFormValues } from '../user-form-values'
import type { AssignmentMode } from '../user-form-values'
import { RoleLookupField } from './role-lookup-field'

const scopeOptions = [
	{ value: 'global' as const, label: 'All locations' },
	{ value: 'per_location' as const, label: 'Selected locations' },
]

export const UserFormFields = withForm({
	defaultValues: emptyUserFormValues(),
	props: { mode: 'create' as 'create' | 'edit' },
	render: function UserFormFields({ form, mode }) {
		const selectedMode = useStore(form.store, (s) => s.values.assignmentMode ?? 'global')
		const assignments = useStore(form.store, (s) => s.values.assignments ?? [])
		const isGlobal = selectedMode === 'global'

		return (
			<>
				<FormSection title="Account">
					<form.AppField name="username">
						{(field) => (
							<field.TextField
								label="Username"
								placeholder="e.g. john_doe"
								autoComplete="off"
								disabled={mode === 'edit'}
							/>
						)}
					</form.AppField>
					<form.AppField name="email">
						{(field) => (
							<field.TextField
								label="Email"
								placeholder="name@company.com"
								type="email"
								autoComplete="off"
							/>
						)}
					</form.AppField>
					<form.AppField name="name">
						{(field) => <field.TextField label="Full name" placeholder="Full name" />}
					</form.AppField>
					{mode === 'create' && (
						<form.AppField name="password">
							{(field) => (
								<field.TextField
									label="Password"
									type="password"
									autoComplete="new-password"
									placeholder="At least 8 characters"
								/>
							)}
						</form.AppField>
					)}
				</FormSection>

				<form.AppField name="assignmentMode">
					{(modeField) => (
						<form.AppField name="assignments">
							{(assignmentsField) => {
								const changeMode = (nextMode: AssignmentMode) => {
									if (nextMode === selectedMode) return
									modeField.handleChange(nextMode)
									form.setFieldValue('assignments', [])
								}

								const addAssignment = () => assignmentsField.pushValue(createUserAssignment())

								return (
									<>
										<FormSection
											title="Access and roles"
											actions={
												<Badge variant={assignments.length > 0 ? 'secondary' : 'outline'}>
													{assignments.length === 0
														? 'No access yet'
														: `${assignments.length} ${isGlobal ? 'role' : 'location'}${assignments.length === 1 ? '' : 's'}`}
												</Badge>
											}
										>
											<fieldset>
												<legend className="text-sm font-medium">Access scope</legend>
												<RadioGroup
													value={selectedMode}
													onValueChange={(value) => changeMode(value as AssignmentMode)}
													aria-label="Access scope"
													className="mt-2 flex flex-wrap gap-x-6 gap-y-2"
												>
													{scopeOptions.map(({ value, label }) => (
														<label
															key={value}
															className="flex items-center gap-2 text-sm pointer-coarse:min-h-11"
														>
															<RadioGroupItem value={value} aria-label={label} />
															{label}
														</label>
													))}
												</RadioGroup>
											</fieldset>

											<div className="flex items-end justify-between gap-3">
												<div>
													<h3 className="text-sm font-medium tracking-tight">
														{isGlobal ? 'Company-wide roles' : 'Location access'}
													</h3>
													<p className="mt-1 text-xs text-muted-foreground">
														{isGlobal
															? 'Each role applies to all locations.'
															: 'Each location can appear only once.'}
													</p>
												</div>
												<Button type="button" size="sm" variant="outline" onClick={addAssignment}>
													<PlusIcon />
													Add {isGlobal ? 'role' : 'location'}
												</Button>
											</div>

											{assignments.length === 0 ? (
												<p className="text-sm text-muted-foreground">
													No access yet. Add a {isGlobal ? 'role' : 'location'} so this user can
													sign in to protected pages.
												</p>
											) : (
												<div className="grid gap-2">
													{assignments.map((assignment, index) => (
														<div
															key={assignment.clientKey}
															className="grid gap-3 rounded-lg border bg-background p-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] sm:items-start"
														>
															{!isGlobal && (
																<form.AppField name={`assignments[${index}].locationId`}>
																	{() => (
																		<LocationLookupField
																			label="Location"
																			excludeIds={assignments.flatMap((other) =>
																				other.clientKey !== assignment.clientKey &&
																				other.locationId !== null
																					? [other.locationId]
																					: [],
																			)}
																		/>
																	)}
																</form.AppField>
															)}

															<form.AppField name={`assignments[${index}].roleId`}>
																{() => (
																	<RoleLookupField
																		label="Role"
																		excludeIds={
																			isGlobal
																				? assignments.flatMap((other) =>
																						other.clientKey !== assignment.clientKey &&
																						other.roleId !== null
																							? [other.roleId]
																							: [],
																					)
																				: undefined
																		}
																	/>
																)}
															</form.AppField>

															<Button
																type="button"
																size="icon-sm"
																variant="ghost"
																className="mt-6 justify-self-end text-muted-foreground hover:text-destructive"
																onClick={() => assignmentsField.removeValue(index)}
																aria-label={`Delete ${isGlobal ? 'role' : 'location'} assignment ${index + 1}`}
															>
																<TrashIcon />
															</Button>
														</div>
													))}
												</div>
											)}
										</FormSection>

										<FormSection title="Status">
											<form.AppField name="isActive">
												{(field) => (
													<field.SwitchField
														label="Active"
														description="Inactive users stay saved but do not appear in choices."
													/>
												)}
											</form.AppField>
										</FormSection>
									</>
								)
							}}
						</form.AppField>
					)}
				</form.AppField>
			</>
		)
	},
})
