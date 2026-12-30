import { useEffect, useState } from 'react'

import { useQuery } from '@tanstack/react-query'

import { format } from 'date-fns'
import { PlusIcon, TabletSmartphoneIcon } from 'lucide-react'

import { DetailBoundary } from '@/components/shared/detail-boundary.tsx'
import { DetailSection } from '@/components/shared/detail-page.tsx'
import { PageError } from '@/components/shared/page-error.tsx'
import { RelativeTime } from '@/components/shared/relative-time.tsx'
import { StatusBadge } from '@/components/shared/status-badge.tsx'
import type { StatusBadgeVariant } from '@/components/shared/status-badge.tsx'

import { Button } from '@/components/ui/button'

import { deviceResource } from '../api.ts'
import type { DeviceDto, DeviceStatusEnum } from '../dto/index.ts'
import { issuePairingCode, pairDevice, revokeDevice } from './device-dialogs.tsx'
import { useAuth } from '@/providers/auth-provider.tsx'

const STATUS: Record<DeviceStatusEnum, { label: string; variant: StatusBadgeVariant }> = {
	pending: { label: 'Not paired', variant: 'warning' },
	paired: { label: 'Paired', variant: 'success' },
	revoked: { label: 'Revoked', variant: 'destructive' },
}

/** Device grants are checked at this page's Store, not the header's active location. */
function useCanAtLocation(locationId: number) {
	const { isOwner, globalPermissions, access } = useAuth()
	return (permission: string) =>
		isOwner ||
		globalPermissions.includes(permission) ||
		(access[String(locationId)] ?? []).includes(permission)
}

/** Current time, refreshed every 30 s, so an outstanding code turns "expired" on screen. */
function useNow(): Date {
	const [now, setNow] = useState(() => new Date())
	useEffect(() => {
		const id = setInterval(() => setNow(new Date()), 30_000)
		return () => clearInterval(id)
	}, [])
	return now
}

function renderDevicesError(_error: Error, retry: () => void) {
	return <PageError title="Could not load devices" onRetry={retry} />
}

/** POS tablets paired to a Store (ADR-0023 §1): pair, list, re-issue a code, revoke. */
export function DevicesSection({ location }: { location: { id: number; name: string } }) {
	const can = useCanAtLocation(location.id)
	const canPair = can('device.pair')
	const canRevoke = can('device.revoke')
	if (!can('device.read')) return null

	return (
		<DetailSection
			title="Devices"
			description="POS tablets paired to this store."
			layout="stacked"
			actions={
				canPair ? (
					<Button size="sm" variant="outline" onClick={() => void pairDevice(location)}>
						<PlusIcon />
						Pair tablet
					</Button>
				) : undefined
			}
		>
			<DeviceList locationId={location.id} canPair={canPair} canRevoke={canRevoke} />
		</DetailSection>
	)
}

function DeviceList({
	locationId,
	canPair,
	canRevoke,
}: {
	locationId: number
	canPair: boolean
	canRevoke: boolean
}) {
	const query = useQuery(
		deviceResource.list.queryOptions({ locationId }, { retry: false, throwOnError: false }),
	)

	return (
		<DetailBoundary query={query} error={renderDevicesError}>
			{(response) =>
				response.data.length === 0 ? (
					<p className="text-sm text-muted-foreground">No tablets are paired to this store yet.</p>
				) : (
					<ul className="divide-y rounded-lg border">
						{response.data.map((device) => (
							<DeviceRow key={device.id} device={device} canPair={canPair} canRevoke={canRevoke} />
						))}
					</ul>
				)
			}
		</DetailBoundary>
	)
}

function DeviceRow({
	device,
	canPair,
	canRevoke,
}: {
	device: DeviceDto
	canPair: boolean
	canRevoke: boolean
}) {
	const status = STATUS[device.status]

	return (
		<li className="flex flex-wrap items-center gap-3 p-3">
			<TabletSmartphoneIcon aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
			<div className="min-w-0 flex-1 basis-56 space-y-0.5">
				<p className="flex flex-wrap items-center gap-2 text-sm font-medium">
					<span className="font-mono">{device.code}</span>
					<span className="truncate">{device.name}</span>
					<StatusBadge variant={status.variant}>{status.label}</StatusBadge>
				</p>
				<p className="text-xs text-muted-foreground">
					<DeviceActivity device={device} />
				</p>
			</div>
			<div className="flex flex-wrap gap-2">
				{canPair && (
					<Button
						type="button"
						variant="outline"
						size="sm"
						onClick={() => void issuePairingCode(device)}
					>
						New pairing code
					</Button>
				)}
				{canRevoke && device.status !== 'revoked' && (
					<Button
						type="button"
						variant="outline"
						size="sm"
						onClick={() => void revokeDevice(device)}
					>
						Revoke
					</Button>
				)}
			</div>
		</li>
	)
}

function DeviceActivity({ device }: { device: DeviceDto }) {
	const now = useNow()
	if (device.status === 'revoked' && device.revokedAt) {
		return (
			<>
				Revoked <RelativeTime value={device.revokedAt} />
			</>
		)
	}
	if (device.status === 'pending') {
		if (!device.pairingExpiresAt) return <>No pairing code</>
		return device.pairingExpiresAt > now ? (
			<>Pairing code valid until {format(device.pairingExpiresAt, 'HH:mm')}</>
		) : (
			<>Pairing code expired, create a new one</>
		)
	}
	return (
		<>
			Last sync {device.lastSyncAt ? <RelativeTime value={device.lastSyncAt} /> : 'never'} · Last
			seen {device.lastSeenAt ? <RelativeTime value={device.lastSeenAt} /> : 'never'}
		</>
	)
}
