import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { CircleQuestionMark, Pencil, Plus, Trash } from "lucide-react"
import { useState } from "react"
import {
  Button,
  ConfirmDialog,
  Dialog,
  DialogContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  EmptyState,
  Field,
  Form,
  Input,
  ListSkeleton,
  PageHeader,
  QueryView,
  RowActions,
  SortableList,
  Switch,
  Textarea,
  toast,
} from "@/components/ui"
import { copy } from "@/copy"
import { api } from "@/lib/api"

interface FaqRow {
  id: string
  question: string
  answer: string
  position: number
  isActive: boolean
}

export function FaqScreen() {
  const queryClient = useQueryClient()
  const faq = useQuery({
    queryKey: ["admin-faq"],
    queryFn: () => api.get<{ items: FaqRow[] }>("/v1/admin/faq"),
  })
  const [editing, setEditing] = useState<FaqRow | "new" | null>(null)
  const [deleting, setDeleting] = useState<FaqRow | null>(null)
  const invalidate = () => queryClient.invalidateQueries({ queryKey: ["admin-faq"] })

  const reorder = useMutation({
    mutationFn: (ids: string[]) => api.post("/v1/admin/faq/reorder", { ids }),
    onMutate: async (ids) => {
      await queryClient.cancelQueries({ queryKey: ["admin-faq"] })
      const previous = queryClient.getQueryData<{ items: FaqRow[] }>(["admin-faq"])
      if (previous) {
        const byId = new Map(previous.items.map((f) => [f.id, f]))
        queryClient.setQueryData(["admin-faq"], {
          items: ids.map((id) => byId.get(id)).filter((f): f is FaqRow => Boolean(f)),
        })
      }
      return { previous }
    },
    onError: (error, _ids, context) => {
      if (context?.previous) queryClient.setQueryData(["admin-faq"], context.previous)
      toast(error.message, "error")
    },
  })
  const setVisible = useMutation({
    mutationFn: (input: { row: FaqRow; isActive: boolean }) =>
      api.patch(`/v1/admin/faq/${input.row.id}`, {
        question: input.row.question,
        answer: input.row.answer,
        position: input.row.position,
        isActive: input.isActive,
      }),
    onSuccess: () => {
      toast(copy.common.saved)
      invalidate()
    },
    onError: (error) => toast(error.message, "error"),
  })
  const remove = useMutation({
    mutationFn: (id: string) => api.del(`/v1/admin/faq/${id}`),
    onSuccess: invalidate,
    onError: (error) => toast(error.message, "error"),
  })
  // Undo re-creates the row: the API has no soft delete, and nothing else
  // references an FAQ entry, so a fresh id is as good as the old one.
  const restore = useMutation({
    mutationFn: (row: FaqRow) =>
      api.post("/v1/admin/faq", {
        question: row.question,
        answer: row.answer,
        position: row.position,
        isActive: row.isActive,
      }),
    onSuccess: invalidate,
    onError: (error) => toast(error.message, "error"),
  })

  const newItemButton = (
    <Button onClick={() => setEditing("new")}>
      <Plus />
      {copy.faq.newItem}
    </Button>
  )

  return (
    <div className="screen" data-hook="faq">
      <PageHeader title={copy.faq.title} description={copy.faq.subtitle} actions={newItemButton} />

      <QueryView query={faq} skeleton={<ListSkeleton />}>
        {(data) =>
          data.items.length === 0 ? (
            <EmptyState
              icon={<CircleQuestionMark />}
              title={copy.faq.empty}
              description={copy.faq.emptyHint}
              action={newItemButton}
            />
          ) : (
            <SortableList
              items={data.items}
              onReorder={(ids) => reorder.mutate(ids)}
              renderItem={(item) => (
                <div className="row">
                  <div className="row__main">
                    <p className="row__title">{item.question}</p>
                    <p className="row__meta row__meta--wrap clamp-2">{item.answer}</p>
                  </div>
                  <div className="row__side">
                    <Switch
                      size="sm"
                      checked={item.isActive}
                      onCheckedChange={(checked) =>
                        setVisible.mutate({ row: item, isActive: checked })
                      }
                      aria-label={copy.faq.visible}
                    />
                    <RowActions label={`${copy.common.moreActions}: ${item.question}`}>
                      <DropdownMenuItem icon={<Pencil />} onSelect={() => setEditing(item)}>
                        {copy.common.edit}
                      </DropdownMenuItem>
                      <DropdownMenuSeparator />
                      <DropdownMenuItem
                        tone="danger"
                        icon={<Trash />}
                        onSelect={() => setDeleting(item)}
                      >
                        {copy.common.delete}
                      </DropdownMenuItem>
                    </RowActions>
                  </div>
                </div>
              )}
            />
          )
        }
      </QueryView>

      {editing ? (
        <FaqDialog
          item={editing === "new" ? null : editing}
          position={faq.data?.items.length ?? 0}
          onClose={() => setEditing(null)}
          onSaved={() => {
            invalidate()
            setEditing(null)
          }}
        />
      ) : null}

      <ConfirmDialog
        open={deleting !== null}
        onOpenChange={(open) => {
          if (!open) setDeleting(null)
        }}
        title={copy.common.confirmDeleteTitle}
        description={deleting ? copy.common.confirmDeleteBody(deleting.question) : ""}
        confirmLabel={copy.common.delete}
        onConfirm={async () => {
          if (!deleting) return
          const row = deleting
          await remove.mutateAsync(row.id)
          toast(copy.common.deleted(row.question), "info", undefined, {
            label: copy.common.undo,
            onClick: () => restore.mutate(row),
          })
        }}
      />
    </div>
  )
}

function FaqDialog({
  item,
  position,
  onClose,
  onSaved,
}: {
  item: FaqRow | null
  position: number
  onClose: () => void
  onSaved: () => void
}) {
  const [question, setQuestion] = useState(item?.question ?? "")
  const [answer, setAnswer] = useState(item?.answer ?? "")
  const [isActive, setIsActive] = useState(item?.isActive ?? true)

  const save = useMutation({
    mutationFn: () => {
      const payload = {
        question,
        answer,
        position: item?.position ?? position,
        isActive,
      }
      return item
        ? api.patch(`/v1/admin/faq/${item.id}`, payload)
        : api.post("/v1/admin/faq", payload)
    },
    onSuccess: () => {
      toast(copy.common.saved)
      onSaved()
    },
    onError: (error) => toast(error.message, "error"),
  })

  const canSave = Boolean(question.trim() && answer.trim()) && !save.isPending

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) onClose()
      }}
    >
      <DialogContent
        size="md"
        title={item ? copy.faq.editItem : copy.faq.newItem}
        footer={
          <>
            <Button variant="ghost" onClick={onClose}>
              {copy.common.cancel}
            </Button>
            <Button disabled={!canSave} loading={save.isPending} onClick={() => save.mutate()}>
              {copy.common.save}
            </Button>
          </>
        }
      >
        <Form onSubmit={() => canSave && save.mutate()}>
          <Field label={copy.faq.question} required>
            <Input value={question} onChange={(e) => setQuestion(e.target.value)} />
          </Field>
          <Field label={copy.faq.answer} required>
            <Textarea rows={5} value={answer} onChange={(e) => setAnswer(e.target.value)} />
          </Field>
          <Switch label={copy.faq.visible} checked={isActive} onCheckedChange={setIsActive} />
        </Form>
      </DialogContent>
    </Dialog>
  )
}
