import { CheckIcon } from 'lucide-react'

import {
	Stepper,
	StepperIndicator,
	StepperItem,
	StepperNav,
	StepperSeparator,
	StepperTitle,
} from '@/components/reui/stepper'

interface StatusFlowProps {
	steps: readonly { value: string; label: string }[]
	/** Value of the current step. */
	current: string
	/** Accessible name of the flow. */
	label: string
	className?: string
}

/** Read-only document lifecycle: no triggers, so no step is clickable. */
export function StatusFlow({ steps, current, label, className }: StatusFlowProps) {
	const currentIndex = steps.findIndex((step) => step.value === current)
	return (
		// The registry Stepper defaults to role="tablist", which needs tabs; a read-only flow is a group.
		<Stepper value={currentIndex + 1} role="group" aria-label={label} className={className}>
			<StepperNav>
				{steps.map((step, i) => (
					<StepperItem
						key={step.value}
						step={i + 1}
						completed={i < currentIndex}
						aria-current={i === currentIndex ? 'step' : undefined}
					>
						<div className="flex items-center gap-2">
							<StepperIndicator>
								{i < currentIndex ? <CheckIcon className="size-3.5" /> : i + 1}
							</StepperIndicator>
							<StepperTitle className="text-xs">{step.label}</StepperTitle>
						</div>
						{i < steps.length - 1 && <StepperSeparator className="mx-2" />}
					</StepperItem>
				))}
			</StepperNav>
		</Stepper>
	)
}
