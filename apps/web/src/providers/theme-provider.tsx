import type { ReactNode } from 'react'

import { ThemeProvider as NextThemesProvider } from 'next-themes'

interface ThemeProviderProps {
	children: ReactNode
}

export function ThemeProvider({ children }: ThemeProviderProps) {
	return (
		<NextThemesProvider
			attribute="class"
			defaultTheme="system"
			enableSystem
			scriptProps={{ type: 'application/json' }}
		>
			{children}
		</NextThemesProvider>
	)
}

export { useTheme } from 'next-themes'
