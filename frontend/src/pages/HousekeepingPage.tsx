import { useMemo, useState } from 'react'
import { BrushCleaning, Check, Search, Wrench } from 'lucide-react'
import { PageHeader, StatTile } from '@/components/layout/PageHeader'
import { Button } from '@/components/ui/Button'
import { HousekeepingBadge } from '@/components/ui/Badge'
import { Card, CardBody } from '@/components/ui/Card'
import { Input } from '@/components/ui/Input'
import { Select } from '@/components/ui/Select'
import { EmptyState, ErrorState } from '@/components/ui/EmptyState'
import { ListSkeleton } from '@/components/ui/Skeleton'
import { RoomThumb } from '@/components/ui/Avatar'
import { useToast } from '@/components/ui/Toast'
import { useHousekeepingSummary, useRooms, useSetHousekeeping } from '@/services/rooms'
import { errorMessage } from '@/services/queryClient'
import { cn } from '@/lib/cn'
import type { HousekeepingStatus, Room } from '@/types'

const FILTERS = [
  { value: 'all', label: 'All rooms' },
  { value: 'dirty', label: 'Dirty' },
  { value: 'cleaning', label: 'Cleaning' },
  { value: 'clean', label: 'Clean' },
  { value: 'maintenance', label: 'Maintenance' },
]

export function HousekeepingPage() {
  const toast = useToast()
  const [filter, setFilter] = useState<string>('dirty')
  const [search, setSearch] = useState('')

  const rooms = useRooms({
    search: search || undefined,
    housekeepingStatus: filter === 'all' ? null : (filter as HousekeepingStatus),
  })
  const summary = useHousekeepingSummary()
  const setHousekeeping = useSetHousekeeping()

  const counts = summary.data ?? { clean: 0, dirty: 0, cleaning: 0, maintenance: 0 }

  const items = useMemo(
    () => [...(rooms.data?.items ?? [])].sort((a, b) => a.roomNumber.localeCompare(b.roomNumber)),
    [rooms.data],
  )

  const update = async (room: Room, status: HousekeepingStatus, message: string) => {
    try {
      await setHousekeeping.mutateAsync({ roomId: room.id, status })
      toast.success(message, `Room ${room.roomNumber} · ${room.roomType}`)
    } catch (error) {
      toast.error('Could not update the room', errorMessage(error))
    }
  }

  return (
    <div className="space-y-4">
      <PageHeader
        title="Housekeeping"
        description="Turnover status per room. A dirty room cannot be handed to a new guest; a room under maintenance is out of the rentable inventory altogether."
      />

      {rooms.isError && (
        <ErrorState
          title="Could not load the housekeeping queue"
          description={errorMessage(rooms.error)}
          onRetry={() => void rooms.refetch()}
        />
      )}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatTile label="Clean" value={String(counts.clean ?? 0)} hint="Ready to sell" />
        <StatTile label="Dirty" value={String(counts.dirty ?? 0)} hint="Awaiting turnover" />
        <StatTile label="Being cleaned" value={String(counts.cleaning ?? 0)} hint="In progress" />
        <StatTile
          label="Maintenance"
          value={String(counts.maintenance ?? 0)}
          hint="Not bookable"
        />
      </div>

      <Card>
        <CardBody className="pt-5">
          <div className="mb-4 grid gap-2 sm:grid-cols-[1.4fr_1fr]">
            <Input
              label="Search rooms"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Room number or type"
              icon={<Search className="size-4" aria-hidden />}
            />
            <Select
              label="Housekeeping status"
              showLabel
              value={filter}
              onChange={(event) => setFilter(event.target.value)}
              options={FILTERS}
            />
          </div>

          {rooms.isPending ? (
            <ListSkeleton rows={4} />
          ) : items.length === 0 ? (
            <EmptyState
              icon={BrushCleaning}
              title="Nothing in this queue"
              description={
                filter === 'dirty'
                  ? 'Every room has been turned over. Switch the filter to see the rest of the floor.'
                  : 'No room matches this filter and search.'
              }
              actionLabel={filter !== 'all' ? 'Show all rooms' : undefined}
              onAction={filter !== 'all' ? () => setFilter('all') : undefined}
            />
          ) : (
            <ul className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
              {items.map((room) => {
                const blocked = room.operationalStatus === 'maintenance'
                return (
                  <li
                    key={room.id}
                    className={cn(
                      'flex flex-col gap-3 rounded-xl border border-hairline p-4 transition-colors',
                      room.housekeepingStatus === 'dirty' && 'bg-warn/[0.04]',
                    )}
                  >
                    <div className="flex items-center gap-3">
                      <RoomThumb roomType={room.roomType} />
                      <div className="min-w-0 flex-1">
                        <p className="text-[14px] font-bold text-ink">Room {room.roomNumber}</p>
                        <p className="text-[11.5px] text-muted">
                          {room.roomType} · Floor {room.floor}
                        </p>
                      </div>
                      <HousekeepingBadge status={room.housekeepingStatus} />
                    </div>

                    {blocked ? (
                      <p className="flex items-start gap-1.5 text-[11.5px] leading-4 text-muted">
                        <Wrench className="mt-0.5 size-3.5 shrink-0" aria-hidden />
                        Out of service. Change the operational status on the Rooms screen to bring
                        it back into inventory.
                      </p>
                    ) : (
                      <div className="flex flex-wrap gap-2">
                        <Button
                          size="sm"
                          variant={room.housekeepingStatus === 'cleaning' ? 'subtle' : 'secondary'}
                          disabled={
                            room.housekeepingStatus === 'cleaning' || setHousekeeping.isPending
                          }
                          icon={<BrushCleaning className="size-3.5" aria-hidden />}
                          onClick={() => void update(room, 'cleaning', 'Cleaning started')}
                        >
                          Start cleaning
                        </Button>
                        <Button
                          size="sm"
                          variant="primary"
                          disabled={
                            room.housekeepingStatus === 'clean' || setHousekeeping.isPending
                          }
                          icon={<Check className="size-3.5" aria-hidden />}
                          onClick={() => void update(room, 'clean', 'Room marked clean')}
                        >
                          Mark clean
                        </Button>
                        {room.housekeepingStatus !== 'dirty' && (
                          <Button
                            size="sm"
                            variant="ghost"
                            disabled={setHousekeeping.isPending}
                            onClick={() => void update(room, 'dirty', 'Room flagged dirty')}
                          >
                            Flag dirty
                          </Button>
                        )}
                      </div>
                    )}
                  </li>
                )
              })}
            </ul>
          )}
        </CardBody>
      </Card>
    </div>
  )
}
