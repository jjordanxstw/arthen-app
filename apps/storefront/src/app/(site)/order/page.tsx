import type { Metadata } from "next"
import { LookupForm } from "@/components/order/LookupForm"
import { copy } from "@/copy"

export const metadata: Metadata = { title: copy.order.lookupTitle }

export default function OrderLookupPage() {
  return (
    <div className="sf-container sf-page sf-page--narrow">
      <h1 className="sf-page-title sf-doc-title">{copy.order.lookupTitle}</h1>
      <LookupForm />
    </div>
  )
}
