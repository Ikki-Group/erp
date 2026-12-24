import { UtensilsIcon } from 'lucide-react'

import type { PinnedEditorLocationScope } from '@/lib/form/use-editor-location-scope.ts'

import { FormSection } from '@/components/shared/form-section'
import { InlineAlert } from '@/components/shared/inline-alert.tsx'

import { Button } from '@/components/ui/button'

import type { MenuCategoryRefDto } from '../dto/index.ts'
import { MENU_ITEM_STATUS_FIELD_OPTIONS } from '../menu-item-form-values.ts'
import type { MenuItemEditorForm } from '../use-menu-item-editor.ts'
import { MenuCategoryLookupField } from './menu-category-lookup-field.tsx'

interface MenuItemFormFieldsProps {
	form: MenuItemEditorForm
	/** Session location; its categories are the only eligible choices. */
	scope: PinnedEditorLocationScope
	/** The category the record already has (edit only), resolved by the item detail. */
	knownCategory?: MenuCategoryRefDto | null
	canReadCategories: boolean
	readOnly: boolean
}

export function MenuItemFormFields({
	form,
	scope,
	knownCategory,
	canReadCategories,
	readOnly,
}: MenuItemFormFieldsProps) {
	const { location, isCurrent, restore } = scope
	// While the header shows another location, choices are frozen (not cleared) so the draft survives.
	const frozen = !isCurrent

	return (
		<div className="grid gap-4">
			{isCurrent ? (
				<InlineAlert variant="info">
					This menu item is managed for <strong>{location.name}</strong>. The categories you can
					pick follow that location.
				</InlineAlert>
			) : (
				<InlineAlert variant="warning" title="Active location changed">
					<p>
						This draft stays with <strong>{location.name}</strong>. Category choices are locked, and
						the menu item cannot be saved until you switch back to that location.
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
				<FormSection title="Menu item" icon={<UtensilsIcon />}>
					<div className="grid gap-5 sm:grid-cols-2">
						<form.AppField name="sku">
							{(field) => <field.TextField label="SKU" placeholder="e.g. MNU-001" />}
						</form.AppField>
						<form.AppField name="status">
							{(field) => (
								<field.SelectField label="Status" options={MENU_ITEM_STATUS_FIELD_OPTIONS} />
							)}
						</form.AppField>
					</div>

					<form.AppField name="name">
						{(field) => <field.TextField label="Name" placeholder="e.g. Iced milk coffee" />}
					</form.AppField>

					<div className="grid gap-5 sm:grid-cols-2">
						<form.AppField name="basePrice">
							{(field) => <field.CurrencyField label="Base price" />}
						</form.AppField>
						<form.AppField name="categoryId">
							{() => (
								<MenuCategoryLookupField
									label="Category"
									locationId={location.id}
									known={knownCategory}
									disabled={frozen || !canReadCategories}
									description={
										canReadCategories
											? 'Leave empty for a menu item without a category.'
											: 'You do not have permission to view categories. The current category is kept.'
									}
								/>
							)}
						</form.AppField>
					</div>
				</FormSection>
			</fieldset>
		</div>
	)
}
