import type { MaintenanceAdminView } from "@arthen/contracts"
import { parseInlineBold, toggleBold } from "@arthen/core"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { Bold, ExternalLink, Pencil, Plus, Save, Trash, X } from "lucide-react"
import { useRef, useState } from "react"
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  ConfirmButton,
  DatePicker,
  EmptyState,
  Field,
  Input,
  QueryView,
  Select,
  type SelectOption,
  Skeleton,
  Switch,
  Textarea,
  toast,
} from "@/components/ui"
import { copy } from "@/copy"
import { api } from "@/lib/api"
import { STOREFRONT_URL } from "@/lib/image"

/** Admin sees drafts too, so notes carry `isPublished` here. */
interface NoteRow {
  id: string
  notedOn: string
  body: string
  isPublished: boolean
}

interface MaintenanceResponse extends Omit<MaintenanceAdminView, "notes"> {
  notes: NoteRow[]
}

const STATUS_OPTIONS: SelectOption[] = [
  { value: "503", label: copy.maintenance.status503 },
  { value: "200", label: copy.maintenance.status200 },
]

const todayInBangkok = (): string =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Bangkok" }).format(new Date())

export function MaintenanceTab() {
  const query = useQuery({
    queryKey: ["maintenance"],
    queryFn: () => api.get<MaintenanceResponse>("/v1/admin/maintenance"),
  })

  return (
    <QueryView query={query} skeleton={<Skeleton height="24rem" />}>
      {(data) => <MaintenanceForm data={data} />}
    </QueryView>
  )
}

function MaintenanceForm({ data }: { data: MaintenanceResponse }) {
  const client = useQueryClient()
  const invalidate = () => client.invalidateQueries({ queryKey: ["maintenance"] })

  const [heading, setHeading] = useState(data.heading)
  const [message, setMessage] = useState(data.message)
  const [logoKey, setLogoKey] = useState(data.logoKey ?? "")
  const [password, setPassword] = useState("")

  /* The text fields save on a button; the switches save on the spot. A
     half-applied "the shop is closed" is not a state worth having. */
  const patch = useMutation({
    mutationFn: (body: Record<string, unknown>) =>
      api.patch<MaintenanceResponse>("/v1/admin/maintenance", body),
    onSuccess: () => {
      toast(copy.common.saved)
      setPassword("")
      invalidate()
    },
    onError: (error: Error) => toast(error.message, "error"),
  })

  return (
    <>
      <Card>
        <CardHeader
          title={copy.maintenance.title}
          description={copy.maintenance.subtitle}
          actions={
            <Button variant="outline" size="sm" asChild>
              <a href={`${STOREFRONT_URL}/holding`} target="_blank" rel="noreferrer">
                <ExternalLink />
                {copy.maintenance.preview}
              </a>
            </Button>
          }
        />
        <CardContent>
          {data.active ? (
            <Badge tone="warn" dot>
              {copy.maintenance.liveWarning}
            </Badge>
          ) : null}

          <Switch
            label={copy.maintenance.active}
            description={copy.maintenance.activeHint}
            checked={data.active}
            onCheckedChange={(checked) => patch.mutate({ active: checked })}
          />

          <Switch
            label={copy.maintenance.allowOrders}
            description={copy.maintenance.allowOrdersHint}
            checked={data.allowOrders}
            onCheckedChange={(checked) => patch.mutate({ allowOrders: checked })}
          />

          <Field label={copy.maintenance.status} hint={copy.maintenance.statusHint}>
            <Select
              options={STATUS_OPTIONS}
              value={String(data.statusCode)}
              onValueChange={(value) => patch.mutate({ statusCode: Number(value) })}
            />
          </Field>
        </CardContent>
      </Card>

      <Card>
        <CardHeader title={copy.maintenance.pageCard} />
        <CardContent>
          <Field label={copy.maintenance.heading}>
            <Input value={heading} onChange={(e) => setHeading(e.target.value)} />
          </Field>
          <Field label={copy.maintenance.message} hint={copy.maintenance.messageHint}>
            <Textarea rows={2} value={message} onChange={(e) => setMessage(e.target.value)} />
          </Field>
          <Field label={copy.maintenance.logo}>
            <Input mono value={logoKey} onChange={(e) => setLogoKey(e.target.value)} />
          </Field>
          <Field
            label={copy.maintenance.password}
            hint={
              data.hasPassword
                ? `${copy.maintenance.passwordSet}. ${copy.maintenance.passwordHint}`
                : copy.maintenance.passwordNone
            }
          >
            <Input
              type="password"
              autoComplete="new-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </Field>
          <div className="inline">
            <Button
              loading={patch.isPending}
              onClick={() =>
                patch.mutate({
                  heading,
                  message,
                  logoKey: logoKey || null,
                  ...(password ? { password } : {}),
                })
              }
            >
              <Save />
              {copy.common.save}
            </Button>
            {data.hasPassword ? (
              <ConfirmButton
                variant="ghost"
                size="sm"
                title={copy.maintenance.passwordClear}
                description={copy.maintenance.passwordNone}
                confirmLabel={copy.maintenance.passwordClear}
                tone="danger"
                onConfirm={() => patch.mutateAsync({ password: "" })}
              >
                {copy.maintenance.passwordClear}
              </ConfirmButton>
            ) : null}
          </div>
        </CardContent>
      </Card>

      <NotesCard notes={data.notes} onChanged={invalidate} />
    </>
  )
}

/** Matches holdingNoteSchema — the field cuts the text off where the API would. */
const NOTE_MAX = 4000

/** The same reading of `**bold**` the holding page does, so this is a preview. */
function NotePreview({ body }: { body: string }) {
  return (
    <>
      {parseInlineBold(body).map((segment, index) =>
        segment.bold ? (
          // biome-ignore lint/suspicious/noArrayIndexKey: segments are positional
          <strong key={index}>{segment.text}</strong>
        ) : (
          // biome-ignore lint/suspicious/noArrayIndexKey: segments are positional
          <span key={index}>{segment.text}</span>
        ),
      )}
    </>
  )
}

/**
 * Writing one update.
 *
 * Bold is the only formatting the page renders, so it is the only button
 * here — on the selection, with ⌘/Ctrl+B, and pressed again to take it off.
 * The preview underneath is the point: "bold or not bold" is a question you
 * answer by looking, not by reading `**` in a textarea.
 */
function NoteEditor({
  value,
  onChange,
  placeholder,
}: {
  value: string
  onChange: (next: string) => void
  placeholder?: string
}) {
  const ref = useRef<HTMLTextAreaElement>(null)

  const bold = () => {
    const el = ref.current
    if (!el) return
    const next = toggleBold(value, el.selectionStart, el.selectionEnd)
    onChange(next.value)
    // The new text arrives as a prop, so the caret is put back after React has
    // written it — otherwise the browser parks it at the end of the field.
    requestAnimationFrame(() => {
      el.focus()
      el.setSelectionRange(next.selectionStart, next.selectionEnd)
    })
  }

  return (
    <div className="note-editor">
      <Textarea
        ref={ref}
        rows={4}
        maxLength={NOTE_MAX}
        value={value}
        placeholder={placeholder}
        onChange={(event) => onChange(event.target.value)}
        onKeyDown={(event) => {
          if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "b") {
            event.preventDefault()
            bold()
          }
        }}
      />
      <div className="note-editor__bar">
        <Button variant="outline" size="sm" onClick={bold}>
          <Bold />
          {copy.maintenance.bold}
        </Button>
        <span className="muted text-xs">{copy.maintenance.boldHint}</span>
        <span className="note-editor__count num">
          {copy.maintenance.charCount(value.length, NOTE_MAX)}
        </span>
      </div>
      {value.trim() ? (
        <div className="note-editor__preview">
          <span className="note-editor__preview-label">{copy.maintenance.preview2}</span>
          <p className="note-editor__preview-body">
            <NotePreview body={value} />
          </p>
        </div>
      ) : null}
    </div>
  )
}

function NotesCard({ notes, onChanged }: { notes: NoteRow[]; onChanged: () => void }) {
  const [draftDate, setDraftDate] = useState(todayInBangkok())
  const [draftBody, setDraftBody] = useState("")
  const [editing, setEditing] = useState<NoteRow | null>(null)

  const create = useMutation({
    mutationFn: () =>
      api.post("/v1/admin/maintenance/notes", {
        notedOn: draftDate,
        body: draftBody,
        isPublished: true,
      }),
    onSuccess: () => {
      setDraftBody("")
      setDraftDate(todayInBangkok())
      onChanged()
    },
    onError: (error: Error) => toast(error.message, "error"),
  })

  const update = useMutation({
    mutationFn: (note: NoteRow) =>
      api.patch(`/v1/admin/maintenance/notes/${note.id}`, {
        notedOn: note.notedOn,
        body: note.body,
        isPublished: note.isPublished,
      }),
    onSuccess: () => {
      setEditing(null)
      onChanged()
    },
    onError: (error: Error) => toast(error.message, "error"),
  })

  const remove = useMutation({
    mutationFn: (id: string) => api.del(`/v1/admin/maintenance/notes/${id}`),
    onSuccess: onChanged,
    onError: (error: Error) => toast(error.message, "error"),
  })

  return (
    <Card>
      <CardHeader title={copy.maintenance.log} description={copy.maintenance.logHint} />
      <CardContent>
        <div className="holding-note-new">
          <DatePicker value={draftDate} onChange={setDraftDate} />
          <NoteEditor
            value={draftBody}
            onChange={setDraftBody}
            placeholder={copy.maintenance.logBody}
          />
          <div>
            <Button
              disabled={!draftBody.trim() || !draftDate}
              loading={create.isPending}
              onClick={() => create.mutate()}
            >
              <Plus />
              {copy.maintenance.logAdd}
            </Button>
          </div>
        </div>

        {notes.length === 0 ? (
          <EmptyState title={copy.maintenance.logEmpty} />
        ) : (
          <ul className="holding-notes">
            {notes.map((note) =>
              editing?.id === note.id ? (
                <li className="holding-note holding-note--editing" key={note.id}>
                  <DatePicker
                    value={editing.notedOn}
                    onChange={(notedOn) => setEditing({ ...editing, notedOn })}
                  />
                  <NoteEditor
                    value={editing.body}
                    onChange={(body) => setEditing({ ...editing, body })}
                  />
                  <div className="inline">
                    <Button
                      size="sm"
                      disabled={!editing.body.trim()}
                      loading={update.isPending}
                      onClick={() => update.mutate(editing)}
                    >
                      <Save />
                      {copy.common.save}
                    </Button>
                    <Button size="sm" variant="ghost" onClick={() => setEditing(null)}>
                      <X />
                      {copy.common.cancel}
                    </Button>
                  </div>
                </li>
              ) : (
                <li className="holding-note" key={note.id}>
                  <span className="num muted">{note.notedOn}</span>
                  <span className="clamp-2">
                    <NotePreview body={note.body} />
                  </span>
                  <Switch
                    size="sm"
                    label={copy.maintenance.logPublished}
                    checked={note.isPublished}
                    onCheckedChange={(checked) => update.mutate({ ...note, isPublished: checked })}
                  />
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    aria-label={`${copy.common.edit}: ${note.notedOn}`}
                    onClick={() => setEditing(note)}
                  >
                    <Pencil />
                  </Button>
                  <ConfirmButton
                    variant="ghost"
                    size="icon-sm"
                    title={copy.maintenance.logDelete}
                    description={note.body}
                    confirmLabel={copy.common.delete}
                    tone="danger"
                    onConfirm={() => remove.mutateAsync(note.id)}
                  >
                    <Trash />
                  </ConfirmButton>
                </li>
              ),
            )}
          </ul>
        )}
      </CardContent>
    </Card>
  )
}
