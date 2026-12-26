import { useEffect } from 'react'
import type { ReactNode } from 'react'

import {
	Command,
	CommandDialog,
	CommandEmpty,
	CommandGroup,
	CommandInput,
	CommandItem,
	CommandList,
	CommandShortcut,
} from '@/components/ui/command'

export interface CommandAction {
	id: string
	label: string
	description?: string
	icon?: ReactNode
	/** Rendered as a shortcut hint, e.g. `['⌘', 'K']`. */
	shortcut?: string[]
	/** Groups actions under a muted heading in the list, e.g. "Navigate", "Create". */
	group?: string
	/** Extra terms that match this action without appearing in its label. */
	keywords?: string[]
	onSelect: () => void
}

interface CommandMenuProps {
	open: boolean
	onOpenChange: (open: boolean) => void
	actions: readonly CommandAction[]
	placeholder?: string
	emptyMessage?: string
}

/**
 * Global quick-action search on the registry `ui/command` (cmdk) dialog.
 * Presentation only: the caller owns the action list and passes it in.
 * Open it with `useCommandShortcut`.
 */
export function CommandMenu({
	open,
	onOpenChange,
	actions,
	placeholder = 'Type a command or search…',
	emptyMessage = 'No matching actions.',
}: CommandMenuProps) {
	const groups = new Map<string, CommandAction[]>()
	for (const action of actions) {
		const key = action.group ?? ''
		groups.set(key, [...(groups.get(key) ?? []), action])
	}

	return (
		<CommandDialog open={open} onOpenChange={onOpenChange}>
			<Command>
				<CommandInput placeholder={placeholder} />
				<CommandList>
					<CommandEmpty>{emptyMessage}</CommandEmpty>
					{[...groups].map(([group, groupActions]) => (
						<CommandGroup key={group || '_'} heading={group || undefined}>
							{groupActions.map((action) => (
								<CommandItem
									key={action.id}
									value={action.id}
									keywords={[
										action.label,
										...(action.description ? [action.description] : []),
										...(action.group ? [action.group] : []),
										...(action.keywords ?? []),
									]}
									onSelect={() => {
										action.onSelect()
										onOpenChange(false)
									}}
								>
									{action.icon}
									<span className="min-w-0 flex-1 truncate">
										<span className="font-medium">{action.label}</span>
										{action.description && (
											<span className="ml-1.5 text-muted-foreground">{action.description}</span>
										)}
									</span>
									{action.shortcut && <CommandShortcut>{action.shortcut.join('')}</CommandShortcut>}
								</CommandItem>
							))}
						</CommandGroup>
					))}
				</CommandList>
			</Command>
		</CommandDialog>
	)
}

/**
 * Opens the command menu on Cmd+K (macOS) / Ctrl+K (Windows/Linux) from
 * anywhere in the app. Mount once near the app shell:
 *
 * ```tsx
 * const [open, setOpen] = useState(false)
 * useCommandShortcut(() => setOpen(true))
 * <CommandMenu open={open} onOpenChange={setOpen} actions={actions} />
 * ```
 */
export function useCommandShortcut(onOpen: () => void): void {
	useEffect(() => {
		function handleKeyDown(e: KeyboardEvent) {
			if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
				e.preventDefault()
				onOpen()
			}
		}
		window.addEventListener('keydown', handleKeyDown)
		return () => window.removeEventListener('keydown', handleKeyDown)
	}, [onOpen])
}
