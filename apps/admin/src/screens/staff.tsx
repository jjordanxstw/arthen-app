import type { StaffRow } from "@arthen/contracts"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import type { ColumnDef } from "@tanstack/react-table"
import { KeyRound, LogOut, Plus, ShieldOff, Trash, UserCog } from "lucide-react"
import { useState } from "react"
import {
  Badge,
  Button,
  DataTable,
  Dialog,
  DialogContent,
  DropdownMenuItem,
  EmptyState,
  Field,
  Form,
  Input,
  PageHeader,
  QueryView,
  RowActions,
  Select,
  type SelectOption,
  Skeleton,
  toast,
} from "@/components/ui"
import { copy } from "@/copy"
import { api } from "@/lib/api"
import { useSession } from "@/lib/auth"
import { formatDateTime } from "@/lib/format"

/**
 * Staff. Owner-only — the one place the two roles differ.
 *
 * Until now a second admin meant `scripts/create-admin.mjs` against the
 * production database, and a lost phone meant psql. Everything here writes
 * to the same Better Auth tables, so nothing about how sign-in works changed.
 */

const ROLE_OPTIONS: SelectOption[] = [
  { value: "admin", label: copy.staff.roleAdmin },
  { value: "owner", label: copy.staff.roleOwner },
]

export function StaffScreen() {
  const client = useQueryClient()
  const session = useSession()
  const me = (session.data?.user as { id?: string } | undefined)?.id
  const [creating, setCreating] = useState(false)
  const [passwordFor, setPasswordFor] = useState<StaffRow | null>(null)

  const query = useQuery({
    queryKey: ["staff"],
    queryFn: () => api.get<{ items: StaffRow[] }>("/v1/admin/staff"),
  })
  const invalidate = () => client.invalidateQueries({ queryKey: ["staff"] })
  const onError = (error: Error) => toast(error.message, "error")

  const setRole = useMutation({
    mutationFn: ({ id, role }: { id: string; role: string }) =>
      api.patch(`/v1/admin/staff/${id}/role`, { role }),
    onSuccess: invalidate,
    onError,
  })
  const revoke = useMutation({
    mutationFn: (id: string) => api.post(`/v1/admin/staff/${id}/revoke-sessions`),
    onSuccess: () => {
      toast(copy.staff.revoked)
      invalidate()
    },
    onError,
  })
  const reset2fa = useMutation({
    mutationFn: (id: string) => api.post(`/v1/admin/staff/${id}/reset-2fa`),
    onSuccess: () => {
      toast(copy.staff.twoFactorReset)
      invalidate()
    },
    onError,
  })
  const remove = useMutation({
    mutationFn: (id: string) => api.del(`/v1/admin/staff/${id}`),
    onSuccess: invalidate,
    onError,
  })

  const columns: ColumnDef<StaffRow, unknown>[] = [
    {
      id: "name",
      header: copy.staff.name,
      cell: ({ row }) => (
        <span className="inline">
          {row.original.name}
          {row.original.id === me ? <Badge tone="info">{copy.staff.you}</Badge> : null}
        </span>
      ),
    },
    { id: "email", header: copy.staff.email, accessorKey: "email" },
    {
      id: "role",
      header: copy.staff.role,
      cell: ({ row }) => (
        <Badge tone={row.original.role === "owner" ? "inverse" : "neutral"}>
          {row.original.role === "owner" ? copy.staff.roleOwner : copy.staff.roleAdmin}
        </Badge>
      ),
    },
    {
      id: "twoFactor",
      header: copy.staff.twoFactor,
      cell: ({ row }) =>
        row.original.twoFactorEnabled ? (
          <Badge tone="success">{copy.common.yes}</Badge>
        ) : (
          <Badge tone="warn">{copy.common.no}</Badge>
        ),
    },
    {
      id: "sessions",
      header: copy.staff.sessions,
      accessorKey: "sessions",
      meta: { numeric: true },
    },
    {
      id: "lastSeen",
      header: copy.staff.lastSeen,
      cell: ({ row }) =>
        row.original.lastSeenAt ? formatDateTime(row.original.lastSeenAt) : copy.common.none,
      meta: { numeric: true },
    },
    {
      id: "actions",
      header: "",
      cell: ({ row }) => {
        const isMe = row.original.id === me
        return (
          <RowActions label={`${copy.common.moreActions}: ${row.original.email}`}>
            <DropdownMenuItem
              icon={<UserCog />}
              disabled={isMe}
              onSelect={() =>
                setRole.mutate({
                  id: row.original.id,
                  role: row.original.role === "owner" ? "admin" : "owner",
                })
              }
            >
              {row.original.role === "owner" ? copy.staff.makeAdmin : copy.staff.makeOwner}
            </DropdownMenuItem>
            <DropdownMenuItem icon={<KeyRound />} onSelect={() => setPasswordFor(row.original)}>
              {copy.staff.setPassword}
            </DropdownMenuItem>
            <DropdownMenuItem icon={<LogOut />} onSelect={() => revoke.mutate(row.original.id)}>
              {copy.staff.signOutEverywhere}
            </DropdownMenuItem>
            <DropdownMenuItem
              icon={<ShieldOff />}
              onSelect={() => reset2fa.mutate(row.original.id)}
            >
              {copy.staff.resetTwoFactor}
            </DropdownMenuItem>
            <DropdownMenuItem
              icon={<Trash />}
              tone="danger"
              disabled={isMe}
              onSelect={() => remove.mutate(row.original.id)}
            >
              {copy.staff.remove}
            </DropdownMenuItem>
          </RowActions>
        )
      },
      meta: { className: "shrink" },
    },
  ]

  return (
    <div className="screen" data-hook="staff">
      <PageHeader
        title={copy.staff.title}
        description={copy.staff.subtitle}
        actions={
          <Button onClick={() => setCreating(true)}>
            <Plus />
            {copy.staff.invite}
          </Button>
        }
      />
      <QueryView query={query} skeleton={<Skeleton height="16rem" />}>
        {(data) =>
          data.items.length === 0 ? (
            <EmptyState title={copy.staff.empty} />
          ) : (
            <DataTable columns={columns} data={data.items} getRowId={(row) => row.id} />
          )
        }
      </QueryView>

      {creating ? <CreateDialog onClose={() => setCreating(false)} onSaved={invalidate} /> : null}
      {passwordFor ? (
        <PasswordDialog staff={passwordFor} onClose={() => setPasswordFor(null)} />
      ) : null}
    </div>
  )
}

function CreateDialog({ onClose, onSaved }: { onClose: () => void; onSaved: () => void }) {
  const [email, setEmail] = useState("")
  const [name, setName] = useState("")
  const [password, setPassword] = useState("")
  const [role, setRole] = useState("admin")

  const create = useMutation({
    mutationFn: () => api.post("/v1/admin/staff", { email, name, password, role }),
    onSuccess: () => {
      toast(copy.staff.created)
      onSaved()
      onClose()
    },
    onError: (error: Error) => toast(error.message, "error"),
  })

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent
        title={copy.staff.invite}
        aria-describedby={undefined}
        footer={
          <>
            <Button variant="outline" onClick={onClose}>
              {copy.common.cancel}
            </Button>
            <Button
              loading={create.isPending}
              disabled={!email || !name || password.length < 12}
              onClick={() => create.mutate()}
            >
              {copy.common.create}
            </Button>
          </>
        }
      >
        <Form>
          <Field label={copy.staff.name} required>
            <Input value={name} onChange={(e) => setName(e.target.value)} />
          </Field>
          <Field label={copy.staff.email} required>
            <Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
          </Field>
          <Field label={copy.staff.password} hint={copy.staff.passwordHint} required>
            <Input
              type="password"
              autoComplete="new-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </Field>
          <Field label={copy.staff.role}>
            <Select options={ROLE_OPTIONS} value={role} onValueChange={setRole} />
          </Field>
        </Form>
      </DialogContent>
    </Dialog>
  )
}

function PasswordDialog({ staff, onClose }: { staff: StaffRow; onClose: () => void }) {
  const [password, setPassword] = useState("")
  const save = useMutation({
    mutationFn: () => api.post(`/v1/admin/staff/${staff.id}/password`, { password }),
    onSuccess: () => {
      toast(copy.staff.passwordSet)
      onClose()
    },
    onError: (error: Error) => toast(error.message, "error"),
  })
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent
        title={`${copy.staff.setPassword}: ${staff.email}`}
        aria-describedby={undefined}
        footer={
          <>
            <Button variant="outline" onClick={onClose}>
              {copy.common.cancel}
            </Button>
            <Button
              loading={save.isPending}
              disabled={password.length < 12}
              onClick={() => save.mutate()}
            >
              {copy.common.save}
            </Button>
          </>
        }
      >
        <Field label={copy.staff.password} hint={copy.staff.passwordResetHint} required>
          <Input
            type="password"
            autoComplete="new-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </Field>
      </DialogContent>
    </Dialog>
  )
}
