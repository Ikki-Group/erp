import { createFileRoute } from '@tanstack/react-router'

import { ShieldCheckIcon } from 'lucide-react'

import { LoginForm } from '@/features/auth/components/login-form.tsx'

export const Route = createFileRoute('/_auth/login')({
	component: LoginPage,
})

function LoginPage() {
	const { redirect } = Route.useSearch()
	return (
		<>
			<div className="mb-9">
				<p className="mb-3 text-sm font-medium text-primary">Welcome back</p>
				<h1 className="text-foreground text-3xl font-semibold tracking-[-0.04em] sm:text-4xl">
					Sign in to manage your business.
				</h1>
				<p className="mt-3 max-w-sm text-sm leading-6 text-muted-foreground">
					One workspace for operations, sales, and your team.
				</p>
			</div>
			<LoginForm redirectTo={redirect} />
			<div className="mt-8 flex items-start gap-2.5 border-t border-border/70 pt-5 text-xs leading-5 text-muted-foreground">
				<ShieldCheckIcon aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-primary" />
				<p>Your access is protected and only available to registered team members.</p>
			</div>
		</>
	)
}
