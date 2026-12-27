// Kept apart from command-menu.tsx so the app shell can listen for Cmd+K without
// loading cmdk and the dialog until the menu first opens.
import { useEffect } from 'react'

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
