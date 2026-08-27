import { Badge, Button, Dialog, Field, Input, Skeleton, Textarea, toast } from "@arthen/ui"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { useState } from "react"
import { ConfirmButton, LoadError, ScreenHeader, SortableList } from "@/components/shared"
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
  const remove = useMutation({
    mutationFn: (id: string) => api.del(`/v1/admin/faq/${id}`),
    onSuccess: invalidate,
    onError: (error) => toast(error.message, "error"),
  })

  return (
    <div className="adm-screen" data-hook="faq">
      <ScreenHeader title={copy.faq.title}>
        <Button size="sm" onClick={() => setEditing("new")}>
          {copy.faq.newItem}
        </Button>
      </ScreenHeader>

      {faq.isPending ? (
        <Skeleton height="12rem" />
      ) : faq.isError ? (
        <LoadError retry={() => faq.refetch()} />
      ) : (
        <SortableList
          items={faq.data.items}
          onReorder={(ids) => reorder.mutate(ids)}
          renderItem={(item) => (
            <div className="adm-faq-row">
              <div>
                <p className="adm-card-title">{item.question}</p>
                <p className="adm-muted adm-clamp">{item.answer}</p>
              </div>
              <Badge tone={item.isActive ? "success" : "neutral"}>
                {item.isActive ? copy.common.active : copy.common.inactive}
              </Badge>
              <div className="adm-btn-row">
                <Button size="sm" variant="secondary" onClick={() => setEditing(item)}>
                  {copy.common.edit}
                </Button>
                <ConfirmButton
                  label={copy.common.delete}
                  title={copy.common.confirmDeleteTitle}
                  body={copy.common.confirmDeleteBody(item.question)}
                  onConfirm={() => remove.mutateAsync(item.id)}
                />
              </div>
            </div>
          )}
        />
      )}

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

  const save = useMutation({
    mutationFn: () => {
      const payload = {
        question,
        answer,
        position: item?.position ?? position,
        isActive: item?.isActive ?? true,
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

  return (
    <Dialog open onClose={onClose} title={item ? copy.common.edit : copy.faq.newItem}>
      <div className="adm-form">
        <Field label={copy.faq.question} required>
          {(props) => (
            <Input {...props} value={question} onChange={(e) => setQuestion(e.target.value)} />
          )}
        </Field>
        <Field label={copy.faq.answer} required>
          {(props) => (
            <Textarea
              {...props}
              rows={5}
              value={answer}
              onChange={(e) => setAnswer(e.target.value)}
            />
          )}
        </Field>
        <div className="adm-btn-row">
          <Button
            disabled={!question.trim() || !answer.trim()}
            loading={save.isPending}
            onClick={() => save.mutate()}
          >
            {copy.common.save}
          </Button>
          <Button variant="ghost" onClick={onClose}>
            {copy.common.cancel}
          </Button>
        </div>
      </div>
    </Dialog>
  )
}
