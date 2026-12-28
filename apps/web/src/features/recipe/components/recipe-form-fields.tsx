import type { PinnedEditorLocationScope } from '@/lib/form/use-editor-location-scope.ts'

import { FormSection } from '@/components/shared/form-section'
import { InlineAlert } from '@/components/shared/inline-alert.tsx'
import { LineItemEditor } from '@/components/shared/line-item-editor.tsx'

import { Button } from '@/components/ui/button'

import { MaterialLookupField } from '@/features/material/components/material-lookup-field.tsx'
import { MenuItemLookupField } from '@/features/menu/components/menu-item-lookup-field.tsx'
import { UomLookupField } from '@/features/uom/components/uom-lookup-field.tsx'

import { createRecipeLine } from '../recipe-form-values.ts'
import type { RecipeEditorForm } from '../use-recipe-editor.ts'

interface RecipeFormFieldsProps {
	form: RecipeEditorForm
	/** Session location; its materials and menu items are the only eligible choices. */
	scope: PinnedEditorLocationScope
	/** The menu item cannot change once a recipe exists. */
	menuItemLocked: boolean
	readOnly: boolean
}

export function RecipeFormFields({ form, scope, menuItemLocked, readOnly }: RecipeFormFieldsProps) {
	const { location, isCurrent, restore } = scope
	// While the header shows another location, choices are frozen (not cleared) so the draft survives.
	const frozen = !isCurrent

	return (
		<div className="grid gap-4">
			{isCurrent ? (
				<InlineAlert variant="info">
					This recipe is managed for <strong>{location.name}</strong>. The menu items and materials
					you can pick follow that location.
				</InlineAlert>
			) : (
				<InlineAlert variant="warning" title="Active location changed">
					<p>
						This draft stays with <strong>{location.name}</strong>. Choices are locked, and the
						recipe cannot be saved until you switch back to that location.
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
				<FormSection title="Recipe">
					<form.AppField name="menuItemId">
						{() => (
							<MenuItemLookupField
								label="Menu item"
								placeholder="Select a menu item..."
								locationId={location.id}
								disabled={menuItemLocked || frozen}
								description={
									menuItemLocked
										? 'The menu item cannot be changed after the recipe is created.'
										: undefined
								}
							/>
						)}
					</form.AppField>

					<form.AppField name="name">
						{(field) => (
							<field.TextField label="Recipe name" placeholder="e.g. Standard iced milk coffee" />
						)}
					</form.AppField>
					<form.AppField name="yieldQty">
						{(field) => (
							<field.TextField
								label="Yield quantity"
								placeholder="e.g. 1"
								inputMode="decimal"
								className="text-right font-mono tabular-nums sm:max-w-48"
							/>
						)}
					</form.AppField>
				</FormSection>
				<FormSection title="Materials">
					<form.AppField name="lines" mode="array">
						{(linesField) => (
							<LineItemEditor
								label="Materials"
								hideLabel
								addLabel="Add material"
								rows={linesField.state.value}
								createRow={createRecipeLine}
								onAdd={(row) => linesField.pushValue(row)}
								onRemove={(index) => linesField.removeValue(index)}
								errors={linesField.state.meta.errors}
								fieldCount={3}
								minRows={1}
								emptyMessage="No materials yet. Add at least one material."
								renderFields={(_, index) => (
									<>
										<form.AppField name={`lines[${index}].materialId`}>
											{() => (
												<MaterialLookupField
													label="Material"
													placeholder="Select a material..."
													locationId={location.id}
													disabled={frozen}
												/>
											)}
										</form.AppField>
										<form.AppField name={`lines[${index}].quantity`}>
											{(field) => (
												<field.TextField
													label="Quantity"
													placeholder="0.5"
													inputMode="decimal"
													className="text-right font-mono tabular-nums"
												/>
											)}
										</form.AppField>
										<form.AppField name={`lines[${index}].uomId`}>
											{() => (
												<UomLookupField
													label="UOM"
													placeholder="Select a UOM..."
													disabled={frozen}
												/>
											)}
										</form.AppField>
									</>
								)}
							/>
						)}
					</form.AppField>
				</FormSection>
			</fieldset>
		</div>
	)
}
