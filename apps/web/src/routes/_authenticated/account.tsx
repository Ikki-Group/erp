import { useQuery } from '@tanstack/react-query'
import { createFileRoute } from '@tanstack/react-router'

import { DetailBoundary } from '@/components/shared/detail-boundary.tsx'
import { FormSection } from '@/components/shared/form-section.tsx'
import { PageError } from '@/components/shared/page-error.tsx'
import { PageShell } from '@/components/shared/page-shell.tsx'

import { MyAccessSection } from '@/features/account/components/my-access-section.tsx'
import { PasswordSection } from '@/features/account/components/password-section.tsx'
import { PinSection } from '@/features/account/components/pin-section.tsx'
import { ProfileForm } from '@/features/account/components/profile-form.tsx'
import { SessionsSection } from '@/features/account/components/sessions-section.tsx'
import { authMeQuery } from '@/features/auth/api.ts'

export const Route = createFileRoute('/_authenticated/account')({
	staticData: { public: true },
	component: AccountPage,
})

function renderAccountError(_error: Error, retry: () => void) {
	return (
		<PageError
			title="Failed to load your account"
			message="Try loading your account again."
			onRetry={retry}
		/>
	)
}

function AccountPage() {
	const query = useQuery(authMeQuery.queryOptions({ retry: false, throwOnError: false }))

	return (
		<PageShell
			title="My account"
			description="Manage your profile, password, PIN, and signed-in devices."
			className="max-w-4xl"
		>
			<DetailBoundary query={query} error={renderAccountError}>
				{(response) => (
					<>
						<FormSection title="Profile">
							<ProfileForm
								key={response.data.user.id}
								profile={response.data.user}
								username={response.data.user.username}
							/>
						</FormSection>
						<FormSection
							title="Change password"
							description="Changing your password signs you out of other devices."
						>
							<PasswordSection />
						</FormSection>
						<FormSection
							title="Cashier PIN"
							description="Unlocks the POS tablet. It is separate from your password and cannot sign in to the web."
						>
							<PinSection hasPin={response.data.user.hasPin} />
						</FormSection>
						<FormSection title="Active sessions">
							<SessionsSection />
						</FormSection>
						<FormSection title="My access">
							<MyAccessSection me={response.data} />
						</FormSection>
					</>
				)}
			</DetailBoundary>
		</PageShell>
	)
}
