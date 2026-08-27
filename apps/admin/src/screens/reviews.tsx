import {
  Badge,
  Button,
  Checkbox,
  Dialog,
  Field,
  Input,
  Skeleton,
  Textarea,
  toast,
} from "@arthen/ui"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { useState } from "react"
import { ConfirmButton, LoadError, ScreenHeader } from "@/components/shared"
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
  reviewedAt: string
}

export function ReviewsScreen() {
  const queryClient = useQueryClient()
  const reviews = useQuery({
    queryKey: ["admin-reviews"],
    queryFn: () => api.get<{ items: ReviewRow[] }>("/v1/admin/reviews"),
  })
  const [editing, setEditing] = useState<ReviewRow | "new" | null>(null)
  const invalidate = () => queryClient.invalidateQueries({ queryKey: ["admin-reviews"] })

  const patch = useMutation({
    mutationFn: (input: { row: ReviewRow; changes: Partial<ReviewRow> }) =>
      api.patch(`/v1/admin/reviews/${input.row.id}`, {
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
    onSuccess: () => {
      toast(copy.common.saved)
      invalidate()
    },
    onError: (error) => toast(error.message, "error"),
  })
  const remove = useMutation({
    mutationFn: (id: string) => api.del(`/v1/admin/reviews/${id}`),
    onSuccess: invalidate,
    onError: (error) => toast(error.message, "error"),
  })

  return (
    <div className="adm-screen" data-hook="reviews">
      <ScreenHeader title={copy.reviews.title}>
        <Button size="sm" onClick={() => setEditing("new")}>
          {copy.reviews.newReview}
        </Button>
      </ScreenHeader>

      {reviews.isPending ? (
        <Skeleton height="12rem" />
      ) : reviews.isError ? (
        <LoadError retry={() => reviews.refetch()} />
      ) : (
        <ul className="adm-cards">
          {reviews.data.items.map((review) => (
            <li key={review.id} className="adm-card">
              <div>
                <p className="adm-card-title">
                  {"★".repeat(review.rating)}
                  {"☆".repeat(5 - review.rating)} {review.title ?? ""}
                </p>
                <p className="adm-muted adm-clamp">{review.body}</p>
                <p className="adm-muted">
                  {review.authorName} · {formatDate(review.reviewedAt)}
                </p>
              </div>
              <div className="adm-badge-col">
                {review.isFeatured ? <Badge tone="warn">{copy.common.featured}</Badge> : null}
                <Badge tone={review.isPublished ? "success" : "neutral"}>
                  {review.isPublished ? copy.common.published : copy.common.draft}
                </Badge>
              </div>
              <div className="adm-btn-row">
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() =>
                    patch.mutate({ row: review, changes: { isFeatured: !review.isFeatured } })
                  }
                >
                  {copy.common.featured}
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() =>
                    patch.mutate({ row: review, changes: { isPublished: !review.isPublished } })
                  }
                >
                  {review.isPublished ? copy.common.draft : copy.common.published}
                </Button>
                <Button size="sm" variant="secondary" onClick={() => setEditing(review)}>
                  {copy.common.edit}
                </Button>
                <ConfirmButton
                  label={copy.common.delete}
                  title={copy.common.confirmDeleteTitle}
                  body={copy.common.confirmDeleteBody(review.authorName)}
                  onConfirm={() => remove.mutateAsync(review.id)}
                />
              </div>
            </li>
          ))}
        </ul>
      )}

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

  return (
    <Dialog open onClose={onClose} title={review ? copy.common.edit : copy.reviews.newReview}>
      <div className="adm-form">
        <div className="adm-form-row">
          <Field label={copy.reviews.author} required>
            {(props) => (
              <Input
                {...props}
                value={form.authorName}
                onChange={(e) => setForm({ ...form, authorName: e.target.value })}
              />
            )}
          </Field>
          <Field label={copy.reviews.rating}>
            {(props) => (
              <Input
                {...props}
                type="number"
                min={1}
                max={5}
                value={String(form.rating)}
                onChange={(e) =>
                  setForm({
                    ...form,
                    rating: Math.min(5, Math.max(1, Number(e.target.value) || 5)),
                  })
                }
              />
            )}
          </Field>
        </div>
        <Field label={copy.reviews.reviewTitle}>
          {(props) => (
            <Input
              {...props}
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
            />
          )}
        </Field>
        <Field label={copy.reviews.body} required>
          {(props) => (
            <Textarea
              {...props}
              rows={4}
              value={form.body}
              onChange={(e) => setForm({ ...form, body: e.target.value })}
            />
          )}
        </Field>
        <div className="adm-form-row">
          <Field label={copy.reviews.reviewedAt}>
            {(props) => (
              <Input
                {...props}
                type="date"
                value={form.reviewedAt}
                onChange={(e) => setForm({ ...form, reviewedAt: e.target.value })}
              />
            )}
          </Field>
          <div className="adm-check-col">
            <Checkbox
              label={copy.common.featured}
              checked={form.isFeatured}
              onChange={(e) => setForm({ ...form, isFeatured: e.target.checked })}
            />
            <Checkbox
              label={copy.common.published}
              checked={form.isPublished}
              onChange={(e) => setForm({ ...form, isPublished: e.target.checked })}
            />
          </div>
        </div>
        <div className="adm-btn-row">
          <Button
            disabled={!form.authorName.trim() || !form.body.trim()}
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
