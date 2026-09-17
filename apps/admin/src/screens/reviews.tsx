import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { Pencil, Plus, Star, Trash } from "lucide-react"
import { useState } from "react"
import {
  Badge,
  Button,
  ConfirmDialog,
  DatePicker,
  Dialog,
  DialogContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  EmptyState,
  Field,
  Form,
  FormRow,
  Input,
  ListSkeleton,
  PageHeader,
  QueryView,
  RowActions,
  Select,
  Switch,
  Textarea,
  toast,
} from "@/components/ui"
import { copy } from "@/copy"
import { api } from "@/lib/api"
import { formatDate } from "@/lib/format"

interface ReviewRow {
  id: string
  authorName: string
  rating: number
  title: string | null
  body: string
  productId: string | null
  isFeatured: boolean
  isPublished: boolean
  source: "owner" | "customer"
  orderId: string | null
  reviewedAt: string
}

const STARS = [1, 2, 3, 4, 5] as const

const RATING_OPTIONS = STARS.map((n) => ({ value: String(n), label: copy.reviews.ratingLabel(n) }))

function Stars({ rating }: { rating: number }) {
  return (
    <span className="stars" role="img" aria-label={copy.reviews.ratingLabel(rating)}>
      {STARS.map((n) => (
        <Star key={n} data-empty={n > rating || undefined} aria-hidden="true" />
      ))}
    </span>
  )
}

export function ReviewsScreen() {
  const queryClient = useQueryClient()
  const reviews = useQuery({
    queryKey: ["admin-reviews"],
    queryFn: () => api.get<{ items: ReviewRow[] }>("/v1/admin/reviews"),
  })
  const [editing, setEditing] = useState<ReviewRow | "new" | null>(null)
  const [deleting, setDeleting] = useState<ReviewRow | null>(null)
  const invalidate = () => queryClient.invalidateQueries({ queryKey: ["admin-reviews"] })

  const patch = useMutation({
    mutationFn: (input: { row: ReviewRow; changes: Partial<ReviewRow> }) =>
      api.patch<ReviewRow>(`/v1/admin/reviews/${input.row.id}`, {
        authorName: input.row.authorName,
        rating: input.row.rating,
        title: input.row.title,
        body: input.row.body,
        productId: input.row.productId,
        isFeatured: input.row.isFeatured,
        isPublished: input.row.isPublished,
        reviewedAt: input.row.reviewedAt,
        ...input.changes,
      }),
    // The row the write returned, put straight into the list — not a
    // refetch. A switch should settle where it was put without a round trip,
    // and this is the screen that found the stale-read bug: production reads
    // went through Hyperdrive's SQL cache, which answered the reread with the
    // pre-update row and flicked the switch back. That cache is off now, but
    // taking the row the write already handed us is still the better answer.
    onSuccess: (row) => {
      toast(copy.common.saved)
      queryClient.setQueryData<{ items: ReviewRow[] }>(["admin-reviews"], (current) =>
        current ? { items: current.items.map((one) => (one.id === row.id ? row : one)) } : current,
      )
    },
    onError: (error) => toast(error.message, "error"),
  })
  const remove = useMutation({
    mutationFn: (id: string) => api.del(`/v1/admin/reviews/${id}`),
    onSuccess: invalidate,
    onError: (error) => toast(error.message, "error"),
  })
  // Undo for owner-typed rows only: a customer review is tied to its order
  // and re-creating it here would turn it into a testimonial.
  const restore = useMutation({
    mutationFn: (row: ReviewRow) =>
      api.post("/v1/admin/reviews", {
        authorName: row.authorName,
        rating: row.rating,
        title: row.title,
        body: row.body,
        productId: row.productId,
        isFeatured: row.isFeatured,
        isPublished: row.isPublished,
        reviewedAt: row.reviewedAt,
      }),
    onSuccess: invalidate,
    onError: (error) => toast(error.message, "error"),
  })

  const newReviewButton = (
    <Button onClick={() => setEditing("new")}>
      <Plus />
      {copy.reviews.newReview}
    </Button>
  )

  return (
    <div className="screen" data-hook="reviews">
      <PageHeader
        title={copy.reviews.title}
        description={copy.reviews.subtitle}
        actions={newReviewButton}
      />

      <QueryView query={reviews} skeleton={<ListSkeleton />}>
        {(data) =>
          data.items.length === 0 ? (
            <EmptyState
              icon={<Star />}
              title={copy.reviews.empty}
              description={copy.reviews.emptyHint}
              action={newReviewButton}
            />
          ) : (
            <ul className="list">
              {data.items.map((review) => (
                <li key={review.id} className="list__row">
                  <div className="row">
                    <div className="row__main">
                      <Stars rating={review.rating} />
                      <p className="row__title">{review.title || review.authorName}</p>
                      <p className="muted text-xs clamp-2">{review.body}</p>
                      <p className="row__meta">
                        {review.authorName} · {formatDate(review.reviewedAt)}
                        {review.source === "customer" ? (
                          <>
                            {" "}
                            <Badge tone="info">{copy.reviews.fromCustomer}</Badge>
                          </>
                        ) : null}
                      </p>
                    </div>
                    <div className="row__side">
                      <Switch
                        size="sm"
                        label={copy.reviews.featured}
                        checked={review.isFeatured}
                        onCheckedChange={(checked) =>
                          patch.mutate({ row: review, changes: { isFeatured: checked } })
                        }
                      />
                      <Switch
                        size="sm"
                        label={copy.reviews.published}
                        checked={review.isPublished}
                        onCheckedChange={(checked) =>
                          patch.mutate({ row: review, changes: { isPublished: checked } })
                        }
                      />
                      <RowActions label={`${copy.common.moreActions}: ${review.authorName}`}>
                        <DropdownMenuItem icon={<Pencil />} onSelect={() => setEditing(review)}>
                          {copy.common.edit}
                        </DropdownMenuItem>
                        <DropdownMenuSeparator />
                        <DropdownMenuItem
                          tone="danger"
                          icon={<Trash />}
                          onSelect={() => setDeleting(review)}
                        >
                          {copy.common.delete}
                        </DropdownMenuItem>
                      </RowActions>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          )
        }
      </QueryView>

      {editing ? (
        <ReviewDialog
          review={editing === "new" ? null : editing}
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
        description={deleting ? copy.common.confirmDeleteBody(deleting.authorName) : ""}
        confirmLabel={copy.common.delete}
        onConfirm={async () => {
          if (!deleting) return
          const row = deleting
          await remove.mutateAsync(row.id)
          if (row.source === "customer") return
          toast(copy.common.deleted(row.title || row.authorName), "info", undefined, {
            label: copy.common.undo,
            onClick: () => restore.mutate(row),
          })
        }}
      />
    </div>
  )
}

function ReviewDialog({
  review,
  onClose,
  onSaved,
}: {
  review: ReviewRow | null
  onClose: () => void
  onSaved: () => void
}) {
  const [form, setForm] = useState({
    authorName: review?.authorName ?? "",
    rating: review?.rating ?? 5,
    title: review?.title ?? "",
    body: review?.body ?? "",
    isFeatured: review?.isFeatured ?? false,
    isPublished: review?.isPublished ?? true,
    reviewedAt: (review?.reviewedAt ?? new Date().toISOString()).slice(0, 10),
  })

  const save = useMutation({
    mutationFn: () => {
      const payload = {
        authorName: form.authorName,
        rating: form.rating,
        title: form.title || null,
        body: form.body,
        productId: review?.productId ?? null,
        isFeatured: form.isFeatured,
        isPublished: form.isPublished,
        reviewedAt: new Date(`${form.reviewedAt}T12:00:00+07:00`).toISOString(),
      }
      return review
        ? api.patch(`/v1/admin/reviews/${review.id}`, payload)
        : api.post("/v1/admin/reviews", payload)
    },
    onSuccess: () => {
      toast(copy.common.saved)
      onSaved()
    },
    onError: (error) => toast(error.message, "error"),
  })

  const canSave = Boolean(form.authorName.trim() && form.body.trim()) && !save.isPending

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) onClose()
      }}
    >
      <DialogContent
        size="md"
        title={review ? copy.reviews.editReview : copy.reviews.newReview}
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
          <FormRow>
            <Field label={copy.reviews.author} required>
              <Input
                value={form.authorName}
                onChange={(e) => setForm({ ...form, authorName: e.target.value })}
              />
            </Field>
            <Field label={copy.reviews.rating}>
              <Select
                value={String(form.rating)}
                onValueChange={(value) => setForm({ ...form, rating: Number(value) })}
                options={RATING_OPTIONS}
              />
            </Field>
          </FormRow>
          <Field label={copy.reviews.reviewTitle}>
            <Input
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
            />
          </Field>
          <Field label={copy.reviews.body} required>
            <Textarea
              rows={4}
              value={form.body}
              onChange={(e) => setForm({ ...form, body: e.target.value })}
            />
          </Field>
          <Field label={copy.reviews.reviewedAt}>
            <DatePicker
              value={form.reviewedAt}
              onChange={(reviewedAt) => setForm({ ...form, reviewedAt })}
            />
          </Field>
          <div className="stack">
            <Switch
              label={copy.reviews.featured}
              checked={form.isFeatured}
              onCheckedChange={(checked) => setForm({ ...form, isFeatured: checked })}
            />
            <Switch
              label={copy.reviews.published}
              checked={form.isPublished}
              onCheckedChange={(checked) => setForm({ ...form, isPublished: checked })}
            />
          </div>
        </Form>
      </DialogContent>
    </Dialog>
  )
}
