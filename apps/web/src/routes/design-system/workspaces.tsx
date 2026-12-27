import { createFileRoute } from '@tanstack/react-router'

import { PageHeader } from '@/components/ikki'
import { PageSection } from '@/components/shared'

import { DashboardStatesDemo } from './-demos/dashboard-states'
import { PosWorkspaceDemo } from './-demos/pos-workspace'
import { ReceiptDocumentDemo } from './-demos/receipt-document'

export const Route = createFileRoute('/design-system/workspaces')({
	component: WorkspacesPage,
})

function WorkspacesPage() {
	return (
		<div className="space-y-10">
			<PageHeader
				title="Workspaces"
				description="Three experiences on one visual foundation: an operations dashboard, a focused POS, and a dense back office."
			/>
			<PageSection
				id="dashboard"
				title="Operations dashboard"
				description="Location and business date in the header, Sales today and Orders today as the hero, a Needs attention queue whose rows open filtered lists, one 7-day trend with its comparison period, and a location comparison only when the scope covers several. The same view renders the product page; switch the data set, scope and state."
			>
				<DashboardStatesDemo />
			</PageSection>
			<PageSection
				id="pos"
				title="POS checkout"
				description="A focused shell without the sidebar: back to the dashboard, shift status, location and search stay in the header; order type, menu and a persistent cart fill the screen. Comfortable density gives touch-sized targets. The menu area has three separate empty states, each with a next step that fits the user's permissions."
			>
				<PosWorkspaceDemo />
			</PageSection>
			<PageSection
				id="document"
				title="Transaction document (goods receipt)"
				description="Supplier, items and a summary stay on one screen, with the total beside the lines. Saving makes a draft; confirming is a separate, reviewed step that names what stock will change. The dashboard's Needs attention row opens the receipts list filtered to drafts, and closing a receipt returns to the same filters."
			>
				<ReceiptDocumentDemo />
			</PageSection>
		</div>
	)
}
