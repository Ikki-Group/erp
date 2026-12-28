import { useId, type ComponentProps, useState } from 'react'

import { cn } from 'cn'
import { EyeIcon, EyeOffIcon } from 'lucide-react'

import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'

import { useFieldContext } from '../contexts.ts'
import { formatFieldError } from '../field-error.tsx'
import { FieldLabelText } from '../field-label.tsx'

export interface TextFieldProps extends Omit<ComponentProps<'input'>, 'value' | 'onChange'> {
	label: string
	description?: string
	wrapperClassName?: string
}

/**
 * Text input bound to the current `form.AppField` context. Reads/writes
 * `field.state.value` directly — no local state, no manual error wiring.
 */
export function TextField({
	label,
	description,
	id,
	className,
	wrapperClassName,
	type = 'text',
	...props
}: TextFieldProps) {
	const field = useFieldContext<string>()
	const generatedId = useId()
	const fieldId = id ?? generatedId
	const error = field.state.meta.isTouched ? formatFieldError(field.state.meta.errors) : undefined
	const [showPassword, setShowPassword] = useState(false)
	const isPassword = type === 'password'

	return (
		<div className={cn('space-y-1.5', wrapperClassName)}>
			<Label htmlFor={fieldId}>
				<FieldLabelText label={label} />
			</Label>
			<div className="relative">
				<Input
					id={fieldId}
					name={field.name}
					type={isPassword && !showPassword ? 'password' : 'text'}
					value={field.state.value ?? ''}
					onBlur={field.handleBlur}
					onChange={(e) => field.handleChange(e.target.value)}
					className={cn(className, isPassword && 'pr-10')}
					{...props}
					aria-invalid={!!error}
					aria-describedby={
						[
							props['aria-describedby'],
							description && `${fieldId}-description`,
							error && `${fieldId}-error`,
						]
							.filter(Boolean)
							.join(' ') || undefined
					}
				/>
				{isPassword && (
					<button
						type="button"
						className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
						onClick={() => setShowPassword((v) => !v)}
						aria-label={showPassword ? 'Hide password' : 'Show password'}
						aria-pressed={showPassword}
					>
						{showPassword ? <EyeOffIcon className="size-4" /> : <EyeIcon className="size-4" />}
					</button>
				)}
			</div>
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
