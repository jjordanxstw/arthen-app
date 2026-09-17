"use client"

import type { ReviewContext } from "@arthen/contracts"
import { Button, Field, Input, Textarea } from "@arthen/ui"
import { useEffect, useState } from "react"
import { copy } from "@/copy"
import { ApiError, fetchReviewContext, submitReview } from "@/lib/client-api"

type Stage =
  | { kind: "loading" }
  | { kind: "invalid" }
  | { kind: "already" }
  | { kind: "form"; context: ReviewContext }
  | { kind: "done" }

export function ReviewForm({ orderNumber, token }: { orderNumber: string; token: string }) {
  const [stage, setStage] = useState<Stage>({ kind: "loading" })
  const [name, setName] = useState("")
  const [rating, setRating] = useState(0)
  const [title, setTitle] = useState("")
  const [body, setBody] = useState("")
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    fetchReviewContext(orderNumber, token)
      .then((context) => {
        if (cancelled) return
        setStage(context.alreadyReviewed ? { kind: "already" } : { kind: "form", context })
      })
      .catch(() => {
        if (!cancelled) setStage({ kind: "invalid" })
      })
    return () => {
      cancelled = true
    }
  }, [orderNumber, token])

  if (stage.kind === "loading") return <p className="sf-lookup-intro">{copy.review.loading}</p>
  if (stage.kind === "invalid") {
    return (
      <p className="sf-form-error" role="alert">
        {copy.review.invalidLink}
      </p>
    )
  }
  if (stage.kind === "already") return <p className="sf-lookup-intro">{copy.review.already}</p>
  if (stage.kind === "done") {
    return (
      <div className="sf-review-done" role="status">
        <p className="sf-form-success">{copy.review.done}</p>
        <p className="sf-lookup-intro">{copy.review.doneBody}</p>
      </div>
    )
  }

  const { context } = stage
  return (
    <form
      className="sf-review-form"
      data-hook="review-form"
      onSubmit={async (event) => {
        event.preventDefault()
        if (rating === 0) {
          setError(copy.review.pickRating)
          return
        }
        setBusy(true)
        setError(null)
        try {
          await submitReview({
            orderNumber,
            token,
            authorName: name,
            rating,
            title: title.trim() || null,
            body,
          })
          setStage({ kind: "done" })
        } catch (cause) {
          setError(cause instanceof ApiError ? cause.message : copy.review.failed)
        } finally {
          setBusy(false)
        }
      }}
    >
      <p className="sf-lookup-intro">{copy.review.intro(context.productName, orderNumber)}</p>
      {error ? (
        <p className="sf-form-error" role="alert">
          {error}
        </p>
      ) : null}

      <fieldset className="sf-fieldset">
        <legend className="sf-fieldset-legend">{copy.review.rating}</legend>
        <div className="sf-rating-row">
          {[1, 2, 3, 4, 5].map((n) => (
            <label
              key={n}
              className="sf-rating-btn"
              data-checked={rating === n || undefined}
              data-lit={n <= rating || undefined}
            >
              <input
                type="radio"
                name="rating"
                value={n}
                className="ui-visually-hidden"
                checked={rating === n}
                onChange={() => setRating(n)}
                aria-label={copy.review.ratingLabel(n)}
              />
              <span aria-hidden="true">{n <= rating ? "★" : "☆"}</span>
            </label>
          ))}
        </div>
      </fieldset>

      <Field label={copy.review.name} required>
        {(props) => (
          <Input
            {...props}
            required
            maxLength={60}
            autoComplete="given-name"
            value={name}
            onChange={(event) => setName(event.target.value)}
          />
        )}
      </Field>
      <Field label={copy.review.reviewTitle}>
        {(props) => (
          <Input
            {...props}
            maxLength={120}
            value={title}
            onChange={(event) => setTitle(event.target.value)}
          />
        )}
      </Field>
      <Field label={copy.review.body} hint={copy.review.bodyHint} required>
        {(props) => (
          <Textarea
            {...props}
            required
            minLength={10}
            maxLength={2000}
            rows={6}
            value={body}
            onChange={(event) => setBody(event.target.value)}
          />
        )}
      </Field>
      <Button type="submit" disabled={busy}>
        {busy ? copy.review.sending : copy.review.submit}
      </Button>
    </form>
  )
}
