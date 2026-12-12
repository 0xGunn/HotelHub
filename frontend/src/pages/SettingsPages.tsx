import { useAuth } from '@/services/auth'
import { Building2, Clock, Coins, Globe2, Puzzle } from 'lucide-react'
import { PageHeader } from '@/components/layout/PageHeader'
import { Card, CardBody, CardHeader } from '@/components/ui/Card'
import { Badge } from '@/components/ui/Badge'
import { Input } from '@/components/ui/Input'
import { Avatar } from '@/components/ui/Avatar'
import { CURRENT_USER } from '@/lib/session'
import { HOTEL_TIMEZONE } from '@/lib/date'
import { useRoomTypes } from '@/services/rooms'
import { ListSkeleton } from '@/components/ui/Skeleton'
import { formatVnd } from '@/lib/currency'

export function ProfilePage() {
  const { user } = useAuth()
  const CURRENT_USER = { name: user?.name ?? 'Operator', email: user?.email ?? '', role: user?.role ?? 'Hotel Manager', property: 'HotelHub' }
  return (
    <div className="space-y-4">
      <PageHeader
        title="Profile"
        description="Your signed-in operator account. Contact your administrator to update account details."
      />

      <Card>
        <CardBody className="pt-5">
          <div className="flex items-center gap-4 border-b border-hairline pb-5">
            <Avatar name={CURRENT_USER.name} size="lg" className="size-14 text-base" />
            <div className="min-w-0">
              <p className="text-[17px] font-extrabold text-ink">{CURRENT_USER.name}</p>
              <p className="text-[12.5px] text-muted">{CURRENT_USER.role}</p>
            </div>
            <Badge tone="brand" className="ml-auto">
              Demo account
            </Badge>
          </div>

          <div className="grid gap-3 pt-5 sm:grid-cols-2">
            <Input label="Full name" value={CURRENT_USER.name} readOnly />
            <Input label="Role" value={CURRENT_USER.role} readOnly />
            <Input label="Work e-mail" value={CURRENT_USER.email} readOnly />
            <Input label="Property" value={CURRENT_USER.property} readOnly />
          </div>
        </CardBody>
      </Card>
    </div>
  )
}

export function GeneralSettingsPage() {
  const roomTypes = useRoomTypes()

  return (
    <div className="space-y-4">
      <PageHeader
        title="General"
        description="The conventions every screen in HotelHub follows. They are fixed for the demo; Phase 2 moves them into backend configuration."
      />

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader title="Property" subtitle="Where the numbers come from" />
          <CardBody className="space-y-3">
            <SettingRow
              icon={Building2}
              label="Property"
              value={CURRENT_USER.property}
              hint="Single-property demo — multi-hotel support is out of scope."
            />
            <SettingRow
              icon={Globe2}
              label="Timezone"
              value={HOTEL_TIMEZONE.replace('_', ' ')}
              hint="All day boundaries, KPI windows and date filters use hotel-local days."
            />
            <SettingRow
              icon={Clock}
              label="Stay convention"
              value="[check-in, check-out)"
              hint="A booking checking out on the 14th and another checking in on the 14th do not clash."
            />
            <SettingRow
              icon={Coins}
              label="Currency"
              value="VND, integer amounts"
              hint="Money never passes through a floating-point value, so totals are exact."
            />
          </CardBody>
        </Card>

        <Card>
          <CardHeader title="Rate card" subtitle="Base price per night by room type" />
          <CardBody>
            {roomTypes.isPending ? (
              <ListSkeleton rows={4} />
            ) : (
            <ul className="divide-y divide-hairline/70">
              {(roomTypes.data ?? []).map((type) => (
                <li key={type.id} className="flex items-center justify-between gap-3 py-3">
                  <div>
                    <p className="text-[13.5px] font-bold text-ink">{type.name}</p>
                    <p className="text-[11.5px] text-muted">
                      Sleeps {type.capacity}
                    </p>
                  </div>
                  <span className="text-[13.5px] font-semibold text-brand-strong">
                    {formatVnd(type.basePriceVnd)}
                  </span>
                </li>
              ))}
            </ul>
            )}
            <p className="mt-3 text-[11.5px] leading-5 text-muted">
              A booking snapshots the nightly rate when it is created, so changing a base price
              never rewrites an existing folio.
            </p>
          </CardBody>
        </Card>
      </div>
    </div>
  )
}

export function IntegrationPage() {
  return (
    <div className="space-y-4">
      <PageHeader
        title="Integration"
        description="Channel manager, OTA sync and payment gateway connections."
      />
      <Card>
        <CardBody className="flex flex-col items-center gap-3 py-12 text-center">
          <span className="flex size-12 items-center justify-center rounded-2xl bg-brand-soft text-brand-strong">
            <Puzzle className="size-6" aria-hidden />
          </span>
          <div>
            <p className="text-[15px] font-bold text-ink">Not part of this project</p>
            <p className="mx-auto mt-1 max-w-md text-[12.5px] leading-5 text-muted">
              HotelHub deliberately ships no third-party integrations: the coursework scope is the
              booking engine and its analytics. This page exists so the navigation matches the
              product design, and it is marked “Soon” in the sidebar rather than pretending to
              work.
            </p>
          </div>
        </CardBody>
      </Card>
    </div>
  )
}

function SettingRow({
  icon: Icon,
  label,
  value,
  hint,
}: {
  icon: typeof Building2
  label: string
  value: string
  hint: string
}) {
  return (
    <div className="flex items-start gap-3 rounded-xl border border-hairline px-4 py-3">
      <span className="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-xl bg-brand-soft text-brand-strong">
        <Icon className="size-4" aria-hidden />
      </span>
      <div className="min-w-0">
        <p className="text-[11.5px] font-medium text-muted">{label}</p>
        <p className="text-[13.5px] font-bold text-ink">{value}</p>
        <p className="mt-0.5 text-[11.5px] leading-4 text-muted">{hint}</p>
      </div>
    </div>
  )
}
