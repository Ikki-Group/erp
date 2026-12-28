import { useQuery } from '@tanstack/react-query'
import { createFileRoute, useNavigate } from '@tanstack/react-router'

import { DetailBoundary } from '@/components/shared/detail-boundary.tsx'
import { DetailPage } from '@/components/shared/detail-page'
import { EntityEditorPage } from '@/components/shared/entity-editor-page'

import { roleResource } from '@/features/iam/api.ts'
import { RoleDetails, RoleFormFields, useRoleForm } from '@/features/iam/components/role-form.tsx'
import type { RoleDto } from '@/features/iam/dto/index.ts'

export const Route = createFileRoute('/_authenticated/settings/roles/$roleId')({
	staticData: { anyOf: ['iam.read'] },
	component: RoleDetailPage,
})

function RoleDetailPage() {
	const { roleId } = Route.useParams()
	const navigate = useNavigate()
	const detailQuery = useQuery({
		...roleResource.detail.queryOptions({ id: Number(roleId) }),
		throwOnError: false,
	})

	return (
		<DetailBoundary query={detailQuery}>
			{(response) =>
				response.data.isSystem ? (
					<SystemRoleDetail key={response.data.id} role={response.data} />
				) : (
					<EditRoleForm
						key={response.data.id}
						role={response.data}
						onDone={() => navigate({ to: '/settings/access-control', search: { tab: 'roles' } })}
					/>
				)
			}
		</DetailBoundary>
	)
}

interface RolePageProps {
	role: RoleDto
	onDone: () => void
}

function SystemRoleDetail({ role }: { role: RoleDto }) {
	return (
		<DetailPage
			title="System role details"
			description={`${role.name} is managed by the system and cannot be changed.`}
		>
			<RoleDetails role={role} />
		</DetailPage>
	)
}

function EditRoleForm({ role, onDone }: RolePageProps) {
	const form = useRoleForm({ role, onSaved: onDone })

	return (
		<EntityEditorPage
			title="Edit role"
			description={role.name}
			form={form}
			submitLabel="Save changes"
			onCancel={onDone}
		>
			<RoleFormFields form={form} />
		</EntityEditorPage>
	)
}
