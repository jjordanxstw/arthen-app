import type { ReviewView } from "@arthen/contracts"
import { copy } from "@/copy"
import { formatDate } from "@/lib/format"

export function Stars({ rating }: { rating: number }) {
  return (
    <span className="sf-stars" role="img" aria-label={copy.review.ratingLabel(rating)}>
      {[1, 2, 3, 4, 5].map((n) => (
        <span key={n} data-empty={n > rating || undefined} aria-hidden="true">
          {n > rating ? "☆" : "★"}
        </span>
      ))}
    </span>
  )
}

/**
 * Published reviews for one product, customers and owner alike; the summary
 * line only counts customers, matching the AggregateRating markup.
 */
export function ProductReviews({
  items,
  rating,
}: {
  items: ReviewView[]
  rating: { average: number; count: number } | null
}) {
  if (items.length === 0) return null
  return (
    <section className="sf-section sf-container sf-reviews" data-hook="reviews" data-reveal>
      <div className="sf-reviews-head">
        <h2 className="sf-section-title">{copy.product.reviewsTitle}</h2>
        {rating ? (
          <p className="sf-reviews-summary">
            {copy.product.reviewsSummary(rating.average, rating.count)}
          </p>
        ) : null}
      </div>
      <ul className="sf-reviews-list">
        {items.map((review) => (
          <li key={review.id} className="sf-review">
            <Stars rating={review.rating} />
            {review.title ? <h3 className="sf-review-title">{review.title}</h3> : null}
            <p className="sf-review-body">{review.body}</p>
            <p className="sf-review-meta">
              {review.authorName}
              {review.source === "customer" ? ` · ${copy.product.verifiedBuyer}` : ""} ·{" "}
              {formatDate(review.reviewedAt)}
            </p>
          </li>
        ))}
      </ul>
    </section>
  )
}
