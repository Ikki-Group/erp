import { SlidersHorizontalIcon } from 'lucide-react'

import type { PinnedEditorLocationScope } from '@/lib/form/use-editor-location-scope.ts'

import { FormSection } from '@/components/shared/form-section'
import { InlineAlert } from '@/components/shared/inline-alert.tsx'
import { LineItemEditor } from '@/components/shared/line-item-editor.tsx'

import { Button } from '@/components/ui/button'

import { SELECTION_TYPE_OPTIONS } from '../dto/index.ts'
import { createModifierOption, nextModifierSortOrder } from '../modifier-group-form-values.ts'
import type { ModifierGroupEditorForm } from '../use-modifier-group-editor.ts'

interface ModifierGroupFormFieldsProps {
	form: ModifierGroupEditorForm
	/** Session location the group belongs to. */
	scope: PinnedEditorLocationScope
	readOnly: boolean
}

export function ModifierGroupFormFields({ form, scope, readOnly }: ModifierGroupFormFieldsProps) {
	const { location, isCurrent, restore } = scope

	return (
		<div className="grid gap-4">
			{isCurrent ? (
				<InlineAlert variant="info">
					This modifier group is managed for <strong>{location.name}</strong>.
				</InlineAlert>
			) : (
				<InlineAlert variant="warning" title="Active location changed">
					<p>
						This draft stays with <strong>{location.name}</strong> and cannot be saved
						until you switch back to that location.
					</p>
					<Button
						type="button"
						variant="outline"
						size="sm"
						disabled={!scope.canRestore}
						onClick={restore}
					>
						Back to {location.name}
					</Button>
				</InlineAlert>
			)}
			<fieldset disabled={readOnly} className="contents">
				<FormSection title="Modifier group" icon={<SlidersHorizontalIcon />}>
					<form.AppField name="name">
						{(field) => <field.TextField label="Group name" placeholder="e.g. Sugar level, Size" />}
					</form.AppField>

					<div className="grid gap-5 sm:grid-cols-2">
						<form.AppField name="selectionType">
							{(field) => (
								<field.SelectField label="Selection type" options={[...SELECTION_TYPE_OPTIONS]} />
							)}
						</form.AppField>
						<div className="flex items-end pb-1">
							<form.AppField name="isRequired">
								{(field) => <field.SwitchField label="Required" className="w-full" />}
							</form.AppField>
						</div>
						<form.AppField name="minSelect">
							{(field) => <field.NumberField label="Min. selections" min={0} />}
						</form.AppField>
						<form.AppField name="maxSelect">
							{(field) => (
								<field.NumberField
									label="Max. selections"
									min={1}
									description="Leave empty for no limit"
								/>
							)}
						</form.AppField>
					</div>
				</FormSection>
				<form.AppField name="options" mode="array">
					{(optionsField) => (
						<LineItemEditor
							label="Options"
							addLabel="Add option"
							rows={optionsField.state.value}
							createRow={() =>
								createModifierOption(nextModifierSortOrder(optionsField.state.value))
							}
							onAdd={(row) => optionsField.pushValue(row)}
							onRemove={(index) => optionsField.removeValue(index)}
							errors={optionsField.state.meta.errors}
							fieldCount={3}
							minRows={1}
							emptyMessage="No options yet. Add at least one option."
							renderFields={(_, index) => (
								<>
									<form.AppField name={`options[${index}].name`}>
										{(field) => <field.TextField label="Name" placeholder="e.g. Regular" />}
									</form.AppField>
									<form.AppField name={`options[${index}].priceAdjustment`}>
										{(field) => (
											<field.TextField
												label="Price (+/-)"
												placeholder="0"
												inputMode="decimal"
												className="text-right font-mono tabular-nums"
											/>
										)}
									</form.AppField>
									<form.AppField name={`options[${index}].sortOrder`}>
										{(field) => <field.NumberField label="Sort order" min={0} />}
									</form.AppField>
									<div className="flex flex-wrap gap-x-6 gap-y-2 sm:col-span-2 lg:col-span-3">
										<form.AppField name={`options[${index}].isDefault`}>
											{(field) => <field.SwitchField label="Default" />}
										</form.AppField>
										<form.AppField name={`options[${index}].isActive`}>
											{(field) => <field.SwitchField label="Active" />}
										</form.AppField>
									</div>
								</>
							)}
						/>
					)}
				</form.AppField>
			</fieldset>
		</div>
	)
}
