import { useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { BedDouble, Pencil, Plus, Search } from 'lucide-react'
import { PageHeader, StatTile } from '@/components/layout/PageHeader'
import { Button } from '@/components/ui/Button'
import { Badge, HousekeepingBadge } from '@/components/ui/Badge'
import { Card, CardBody } from '@/components/ui/Card'
import { DataTable, type Column } from '@/components/ui/DataTable'
import { Input } from '@/components/ui/Input'
import { Select } from '@/components/ui/Select'
import { Modal } from '@/components/ui/Modal'
import { RoomThumb } from '@/components/ui/Avatar'
import { ErrorState } from '@/components/ui/EmptyState'
import { useToast } from '@/components/ui/Toast'
import { useCreateRoom, useHousekeepingSummary, useRoomTypes, useRooms, useUpdateRoom } from '@/services/rooms'
import { useDashboardSummary } from '@/services/dashboard'
import { errorMessage } from '@/services/queryClient'
import { formatVnd } from '@/lib/currency'
import type { HousekeepingStatus, OperationalStatus, Room, RoomType } from '@/types'

const STATUS_OPTIONS = [
  { value: 'all', label: 'All statuses' },
  { value: 'available', label: 'In service' },
  { value: 'maintenance', label: 'Maintenance' },
]

const HOUSEKEEPING_OPTIONS = [
  { value: 'all', label: 'Any housekeeping' },
  { value: 'clean', label: 'Clean' },
  { value: 'dirty', label: 'Dirty' },
  { value: 'cleaning', label: 'Cleaning' },
  { value: 'maintenance', label: 'Maintenance' },
]

export function RoomsPage() {
  const toast = useToast()
  const [params, setParams] = useSearchParams()

  const [search, setSearch] = useState('')
  const [typeId, setTypeId] = useState<string>('all')
  const [status, setStatus] = useState<string>('all')
  const [housekeeping, setHousekeeping] = useState<string>('all')
  const [editing, setEditing] = useState<Room | 'new' | null>(null)

  const roomTypes = useRoomTypes()
  const rooms = useRooms({
    search: search || undefined,
    roomTypeId: typeId === 'all' ? null : Number(typeId),
    operationalStatus: status === 'all' ? null : (status as OperationalStatus),
    housekeepingStatus: housekeeping === 'all' ? null : (housekeeping as HousekeepingStatus),
  })
  const today = useDashboardSummary('today')
  const turnover = useHousekeepingSummary()

  const createRoom = useCreateRoom()
  const updateRoom = useUpdateRoom()

  // Deep link from global search: /rooms?room=12
  useEffect(() => {
    const roomId = params.get('room')
    if (!roomId) return
    const room = rooms.data?.items.find((item) => String(item.id) === roomId)
    if (room) {
      setSearch(room.roomNumber)
      params.delete('room')
      setParams(params, { replace: true })
    }
  }, [params, setParams, rooms.data])

  const items = rooms.data?.items ?? []
  const inService = items.filter(
    (room) => room.isActive && room.operationalStatus !== 'maintenance',
  ).length

  const typeOptions = useMemo(
    () => [
      { value: 'all', label: 'All room types' },
      ...(roomTypes.data ?? []).map((type) => ({ value: String(type.id), label: type.name })),
    ],
    [roomTypes.data],
  )

  const columns: Column<Room>[] = [
    {
      key: 'room',
      header: 'Room',
      sortBy: (room) => room.roomNumber,
      render: (room) => (
        <div className="flex items-center gap-3">
          <RoomThumb roomType={room.roomType} className="size-9 rounded-lg" />
          <div className="min-w-0">
            <p className="text-[13px] font-bold text-ink">Room {room.roomNumber}</p>
            <p className="text-[11px] text-muted">Floor {room.floor}</p>
          </div>
        </div>
      ),
    },
    {
      key: 'type',
      header: 'Type',
      sortBy: (room) => room.roomType,
      render: (room) => <span className="text-[13px] text-ink">{room.roomType}</span>,
    },
    {
      key: 'capacity',
      header: 'Capacity',
      align: 'center',
      sortBy: (room) => room.capacity,
      render: (room) => (
        <span className="text-[13px] text-muted">
          {room.capacity} {room.capacity === 1 ? 'guest' : 'guests'}
        </span>
      ),
    },
    {
      key: 'price',
      header: 'Base price / night',
      align: 'right',
      sortBy: (room) => room.basePriceVnd,
      render: (room) => (
        <span className="text-[13px] font-semibold text-ink">{formatVnd(room.basePriceVnd)}</span>
      ),
    },
    {
      key: 'status',
      header: 'Operational',
      render: (room) =>
        room.operationalStatus === 'maintenance' ? (
          <Badge tone="danger">Maintenance</Badge>
        ) : room.isActive ? (
          <Badge tone="success">In service</Badge>
        ) : (
          <Badge tone="neutral">Hidden</Badge>
        ),
    },
    {
      key: 'housekeeping',
      header: 'Housekeeping',
      render: (room) => <HousekeepingBadge status={room.housekeepingStatus} />,
    },
    {
      key: 'actions',
      header: <span className="sr-only">Actions</span>,
      align: 'right',
      render: (room) => (
        <Button
          size="sm"
          variant="secondary"
          icon={<Pencil className="size-3.5" aria-hidden />}
          onClick={(event) => {
            event.stopPropagation()
            setEditing(room)
          }}
        >
          Edit
        </Button>
      ),
    },
  ]

  return (
    <div className="space-y-4">
      <PageHeader
        title="Rooms"
        description="The sellable inventory. A room under maintenance leaves the rentable room-night count entirely, so it also drops out of occupancy, ADR and RevPAR."
        actions={
          <Button
            variant="primary"
            icon={<Plus className="size-4" aria-hidden />}
            onClick={() => setEditing('new')}
          >
            Add room
          </Button>
        }
      />

      {rooms.isError && (
        <ErrorState
          title="Could not load rooms"
          description={errorMessage(rooms.error)}
          onRetry={() => void rooms.refetch()}
        />
      )}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatTile label="Total rooms" value={String(rooms.data?.total ?? 0)} />
        <StatTile
          label="In service"
          value={String(inService)}
          hint={`${items.length - inService} out of service`}
        />
        <StatTile
          label="Free tonight"
          value={String(today.data?.available_rooms_today.value ?? 0)}
          hint="No booking covering today"
        />
        <StatTile
          label="Needs cleaning"
          value={String(turnover.data?.dirty ?? 0)}
          hint="Cannot be handed to a new guest"
        />
      </div>

      <Card>
        <CardBody className="pt-5">
          <DataTable
            columns={columns}
            rows={items}
            rowKey={(room) => room.id}
            loading={rooms.isPending}
            pageSize={10}
            emptyTitle="No rooms match these filters"
            emptyDescription="Try clearing the search box or widening the room type and status filters."
            toolbar={
              <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-[1.4fr_1fr_1fr_1fr]">
                <Input
                  label="Search"
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder="Room number or type"
                  icon={<Search className="size-4" aria-hidden />}
                />
                <Select
                  label="Room type"
                  showLabel
                  value={typeId}
                  onChange={(event) => setTypeId(event.target.value)}
                  options={typeOptions}
                />
                <Select
                  label="Operational status"
                  showLabel
                  value={status}
                  onChange={(event) => setStatus(event.target.value)}
                  options={STATUS_OPTIONS}
                />
                <Select
                  label="Housekeeping"
                  showLabel
                  value={housekeeping}
                  onChange={(event) => setHousekeeping(event.target.value)}
                  options={HOUSEKEEPING_OPTIONS}
                />
              </div>
            }
          />
        </CardBody>
      </Card>

      <RoomEditor
        room={editing}
        roomTypes={roomTypes.data ?? []}
        saving={createRoom.isPending || updateRoom.isPending}
        onClose={() => setEditing(null)}
        onSave={async (values, id) => {
          try {
            if (id === undefined) await createRoom.mutateAsync(values)
            else await updateRoom.mutateAsync({ id, ...values })
            toast.success(id === undefined ? 'Room created' : 'Room updated')
            setEditing(null)
          } catch (error) {
            toast.error('Could not save the room', errorMessage(error))
          }
        }}
      />
    </div>
  )
}

interface RoomValues {
  roomNumber: string
  roomTypeId: number
  floor: number
  isActive: boolean
  operationalStatus: OperationalStatus
  housekeepingStatus: HousekeepingStatus
}

interface RoomEditorProps {
  room: Room | 'new' | null
  roomTypes: RoomType[]
  saving: boolean
  onClose: () => void
  onSave: (values: RoomValues, id?: number) => void
}

function RoomEditor({ room, roomTypes, saving, onClose, onSave }: RoomEditorProps) {
  const isNew = room === 'new'
  const current = isNew ? null : room

  const [roomNumber, setRoomNumber] = useState('')
  const [roomTypeId, setRoomTypeId] = useState<string>('')
  const [floor, setFloor] = useState('1')
  const [operational, setOperational] = useState<OperationalStatus>('available')
  const [housekeeping, setHousekeeping] = useState<HousekeepingStatus>('clean')
  const [isActive, setIsActive] = useState(true)

  useEffect(() => {
    if (!room) return
    const fallbackType = roomTypes[0]?.id
    const matched = roomTypes.find((type) => type.name === current?.roomType)?.id
    setRoomNumber(current?.roomNumber ?? '')
    setRoomTypeId(String(matched ?? fallbackType ?? ''))
    setFloor(String(current?.floor ?? 1))
    setOperational(current?.operationalStatus ?? 'available')
    setHousekeeping(current?.housekeepingStatus ?? 'clean')
    setIsActive(current?.isActive ?? true)
  }, [room, current, roomTypes])

  if (!room) return null

  const selectedType = roomTypes.find((type) => String(type.id) === roomTypeId)

  return (
    <Modal
      open
      onClose={onClose}
      title={isNew ? 'Add room' : `Edit room ${current?.roomNumber}`}
      description={
        isNew
          ? 'Room numbers must be unique. Price and capacity follow the room type.'
          : 'Rooms are never deleted — take one out of service instead, so its booking history survives.'
      }
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button
            variant="primary"
            loading={saving}
            onClick={() =>
              onSave(
                {
                  roomNumber,
                  roomTypeId: Number(roomTypeId),
                  floor: Number(floor) || 1,
                  isActive,
                  operationalStatus: operational,
                  housekeepingStatus:
                    operational === 'maintenance' ? 'maintenance' : housekeeping,
                },
                current?.id,
              )
            }
          >
            {isNew ? 'Create room' : 'Save changes'}
          </Button>
        </>
      }
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <Input
          label="Room number"
          value={roomNumber}
          onChange={(event) => setRoomNumber(event.target.value)}
          placeholder="501"
          icon={<BedDouble className="size-4" aria-hidden />}
        />
        <Select
          label="Room type"
          showLabel
          value={roomTypeId}
          onChange={(event) => setRoomTypeId(event.target.value)}
          options={roomTypes.map((type) => ({ value: String(type.id), label: type.name }))}
        />
        <Input
          label="Floor"
          type="number"
          min={1}
          value={floor}
          onChange={(event) => setFloor(event.target.value)}
        />
        <Input
          label="Price per night"
          value={selectedType ? formatVnd(selectedType.basePriceVnd) : '—'}
          readOnly
          hint="Set by the room type; change it on the General settings rate card."
        />
        <Select
          label="Operational status"
          showLabel
          value={operational}
          onChange={(event) => setOperational(event.target.value as OperationalStatus)}
          options={[
            { value: 'available', label: 'In service' },
            { value: 'maintenance', label: 'Maintenance (not bookable)' },
          ]}
        />
        <Select
          label="Housekeeping"
          showLabel
          value={operational === 'maintenance' ? 'maintenance' : housekeeping}
          disabled={operational === 'maintenance'}
          onChange={(event) => setHousekeeping(event.target.value as HousekeepingStatus)}
          options={[
            { value: 'clean', label: 'Clean' },
            { value: 'dirty', label: 'Dirty' },
            { value: 'cleaning', label: 'Cleaning' },
            ...(operational === 'maintenance'
              ? [{ value: 'maintenance', label: 'Maintenance' }]
              : []),
          ]}
        />
        <label className="flex items-start gap-2.5 rounded-xl border border-hairline bg-surface-soft px-3 py-2.5 sm:col-span-2">
          <input
            type="checkbox"
            checked={isActive}
            onChange={(event) => setIsActive(event.target.checked)}
            className="mt-0.5 size-4 accent-[#4F46E5]"
          />
          <span>
            <span className="block text-[13px] font-semibold text-ink">Listed for booking</span>
            <span className="block text-[11px] leading-4 text-muted">
              Unlisting keeps the room and its history but removes it from availability searches
              and from the rentable inventory. A room still holding a future booking cannot be
              unlisted.
            </span>
          </span>
        </label>
      </div>
    </Modal>
  )
}
