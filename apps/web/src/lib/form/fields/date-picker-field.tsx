import { useId, useState } from 'react'

import { cn } from 'cn'
import { format } from 'date-fns'
import { CalendarIcon } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { Calendar } from '@/components/ui/calendar'
import { Label } from '@/components/ui/label'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'

import { useFieldContext } from '../contexts.ts'
import { formatFieldError } from '../field-error.tsx'
import { FieldLabelText } from '../field-label.tsx'

export interface DatePickerFieldProps {
	id?: string
	label: string
	placeholder?: string
	description?: string
	disabled?: boolean
	className?: string
	dateFormat?: string
	showDropdowns?: boolean
	fromYear?: number
	toYear?: number
}

export function DatePickerField({
	id,
	label,
	placeholder = 'Select date',
	description,
	disabled,
	className,
	dateFormat = 'dd MMM yyyy',
	showDropdowns = true,
	fromYear,
	toYear,
}: DatePickerFieldProps) {
	const field = useFieldContext<Date | undefined>()
	const generatedId = useId()
	const fieldId = id ?? generatedId
	const error = field.state.meta.isTouched ? formatFieldError(field.state.meta.errors) : undefined
	const describedBy =
		[description && `${fieldId}-description`, error && `${fieldId}-error`]
			.filter(Boolean)
			.join(' ') || undefined

	const [open, setOpen] = useState(false)
	const [currentYear] = useState(() => new Date().getFullYear())
	const startYear = fromYear ?? currentYear - 10
	const endYear = toYear ?? currentYear + 5
	const value = field.state.value

	return (
		<div className={cn('space-y-1.5', className)}>
			<Label htmlFor={fieldId}>
				<FieldLabelText label={label} />
			</Label>
			<Popover open={open} onOpenChange={setOpen}>
				<PopoverTrigger
					render={
						<Button
							id={fieldId}
							type="button"
							onBlur={field.handleBlur}
							aria-describedby={describedBy}
							variant="outline"
							disabled={disabled}
							aria-invalid={!!error}
							className={cn(
								'w-full justify-start border-input bg-input/10 text-left font-normal',
								!value && 'text-muted-foreground',
							)}
						/>
					}
				>
					<CalendarIcon className="mr-2 size-3.5" />
					{value ? format(value, dateFormat) : placeholder}
				</PopoverTrigger>
				<PopoverContent className="w-auto p-0" align="start">
					<Calendar
						mode="single"
						selected={value}
						onSelect={(date) => {
							field.handleChange(date)
							field.handleBlur()
							setOpen(false)
						}}
						captionLayout={showDropdowns ? 'dropdown' : 'label'}
						startMonth={new Date(startYear, 0)}
						endMonth={new Date(endYear, 11)}
					/>
				</PopoverContent>
			</Popover>
			{description && (
				<p id={`${fieldId}-description`} className="text-xs text-muted-foreground">
					{description}
				</p>
			)}
			{error && (
				<p id={`${fieldId}-error`} className="text-xs text-destructive">
					{error}
				</p>
			)}
		</div>
	)
}
