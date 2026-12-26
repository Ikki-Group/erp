import type { ReactNode } from 'react'

import { cn } from 'cn'

import {
	Sheet,
	SheetContent,
	SheetDescription,
	SheetFooter,
	SheetHeader,
	SheetTitle,
} from '@/components/ui/sheet'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'

interface RecordSheetTab {
	id: string
	label: string
	content: ReactNode
}

interface RecordSheetProps {
	open: boolean
	onOpenChange: (open: boolean) => void
	title: string
	description?: string
	/** Rendered next to the title, usually a `StatusBadge`. */
	status?: ReactNode
	actions?: ReactNode
	/** Rendered after `children`. Panels stay mounted so a draft in one tab survives a tab switch. */
	tabs?: readonly RecordSheetTab[]
	children?: ReactNode
	/** Pinned below the scrolling body. */
	footer?: ReactNode
	className?: string
}

/** A record opened in place over its list: header band, scrolling body, optional tabs and footer. */
export function RecordSheet({
	open,
	onOpenChange,
	title,
	description,
	status,
	actions,
	tabs,
	children,
	footer,
	className,
}: RecordSheetProps) {
	return (
		<Sheet open={open} onOpenChange={onOpenChange}>
			<SheetContent
				side="right"
				className={cn('flex w-full flex-col gap-0 p-0 sm:max-w-2xl', className)}
			>
				<SheetHeader className="gap-3 border-b p-4 pr-12 sm:flex-row sm:items-start sm:justify-between">
					<div className="min-w-0 space-y-1">
						<div className="flex min-w-0 flex-wrap items-center gap-2">
							<SheetTitle className="text-base font-semibold tracking-tight">{title}</SheetTitle>
							{status}
						</div>
						{description && <SheetDescription>{description}</SheetDescription>}
					</div>
					{actions && (
						<div className="flex flex-wrap items-center gap-2 sm:shrink-0">{actions}</div>
					)}
				</SheetHeader>
				<div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-4">
					{children}
					{tabs && tabs.length > 0 && (
						<Tabs defaultValue={tabs[0]!.id}>
							<TabsList variant="line">
								{tabs.map((tab) => (
									<TabsTrigger key={tab.id} value={tab.id}>
										{tab.label}
									</TabsTrigger>
								))}
							</TabsList>
							{tabs.map((tab) => (
								<TabsContent key={tab.id} value={tab.id} keepMounted className="pt-2">
									{tab.content}
								</TabsContent>
							))}
						</Tabs>
					)}
				</div>
				{footer && <SheetFooter className="border-t p-4">{footer}</SheetFooter>}
			</SheetContent>
		</Sheet>
	)
}
