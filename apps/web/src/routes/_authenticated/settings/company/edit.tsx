import { useQuery } from '@tanstack/react-query'
import { createFileRoute, useNavigate } from '@tanstack/react-router'

import { isApiError } from '@/lib/api/index.ts'

import { DetailBoundary } from '@/components/shared/detail-boundary.tsx'
import { EntityEditorPage } from '@/components/shared/entity-editor-page.tsx'
import { PageError } from '@/components/shared/page-error.tsx'
import { usePermissionCheck } from '@/components/shared/permission-gate.tsx'

import { companyDetail } from '@/features/company/api.ts'
import { CompanyFormFields, useCompanyForm } from '@/features/company/components/company-form.tsx'
import type { CompanySettingsDto } from '@/features/company/dto/index.ts'

export const Route = createFileRoute('/_authenticated/settings/company/edit')({
	staticData: { anyOf: ['company.update'] },
	component: CompanySettingsPage,
})

const COMPANY_NOT_FOUND = {
	title: 'Company settings not found',
	message: 'This workspace does not have a company profile to edit yet.',
}

function CompanySettingsPage() {
	const canRead = usePermissionCheck({ permission: 'company.read' })
	const canUpdate = usePermissionCheck({ permission: 'company.update' })
	const detailQuery = useQuery(
		companyDetail.queryOptions({ retry: false, enabled: canRead, throwOnError: false }),
	)

	if (!canRead) {
		return <PageError title="No access" message="You need permission to view company settings." />
	}

	return (
		<DetailBoundary
			query={detailQuery}
			error={renderCompanyError}
			notFound={<PageError {...COMPANY_NOT_FOUND} />}
		>
			{(response) => (
				<CompanySettingsForm key={response.data.id} settings={response.data} canWrite={canUpdate} />
			)}
		</DetailBoundary>
	)
}

function renderCompanyError(error: Error, retry: () => void) {
	const missing = isApiError(error) && error.isNotFound
	return (
		<PageError
			title={missing ? COMPANY_NOT_FOUND.title : 'Could not load company settings'}
			message={missing ? COMPANY_NOT_FOUND.message : 'Try loading the company profile again.'}
			onRetry={retry}
		/>
	)
}

function CompanySettingsForm({
	settings,
	canWrite,
}: {
	settings: CompanySettingsDto
	canWrite: boolean
}) {
	const navigate = useNavigate()
	const form = useCompanyForm({
		settings,
		canWrite,
		onSaved: () => navigate({ to: '/settings/company' }),
	})

	return (
		<EntityEditorPage
			title="Company settings"
			description="Manage your company profile and tax settings."
			form={form}
			submitLabel="Save changes"
			onCancel={() => window.history.back()}
			readOnly={!canWrite}
			actions={
				!canWrite ? (
					<p className="text-xs text-muted-foreground">
						You need permission to change company settings.
					</p>
				) : undefined
			}
		>
			<fieldset disabled={!canWrite} className="contents">
				<CompanyFormFields form={form} />
			</fieldset>
		</EntityEditorPage>
	)
}
