import type { Metadata } from "next"
import { ReviewForm } from "@/components/order/ReviewForm"
import { copy } from "@/copy"
import { brandCase } from "@/lib/seo"

interface Props {
  params: Promise<{ orderNumber: string }>
  searchParams: Promise<{ t?: string }>
}

export const metadata: Metadata = { title: brandCase(copy.review.title), robots: { index: false } }

/**
 * Reached from the delivery email. The order's token in `?t=` is the whole
 * credential; the form fetches its context client-side so this page itself
 * costs the database nothing when a crawler lands on it without one.
 */
export default async function ReviewPage({ params, searchParams }: Props) {
  const { orderNumber } = await params
  const { t } = await searchParams

  return (
    <div className="sf-container sf-page sf-page--narrow" data-hook="review-page">
      <h1 className="sf-page-title">{copy.review.title}</h1>
      {t ? (
        <ReviewForm orderNumber={orderNumber.toUpperCase()} token={t} />
      ) : (
        <p className="sf-form-error" role="alert">
          {copy.review.invalidLink}
        </p>
      )}
    </div>
  )
}
