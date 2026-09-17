import { Button, Input } from "@arthen/ui"
import type { Metadata } from "next"
import Form from "next/form"
import { PayView } from "@/components/pay/PayView"
import { copy } from "@/copy"
import { fetchPaymentView } from "@/lib/api"
import { brandCase } from "@/lib/seo"

interface Props {
  params: Promise<{ orderNumber: string }>
  searchParams: Promise<{ t?: string; e?: string }>
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { orderNumber } = await params
  return { title: `${brandCase("Pay")} ${orderNumber}`, robots: { index: false } }
}

/**
 * Access needs the pay token (?t=, from checkout redirect and email links) or
 * the checkout email (?e=). A bare order number shows the gate below —
 * numbers are sequential, so alone they must reveal nothing.
 */
export default async function PayPage({ params, searchParams }: Props) {
  const { orderNumber } = await params
  const { t, e } = await searchParams

  const access = { token: t, email: e }
  const payment = t || e ? await fetchPaymentView(orderNumber, access) : null

  if (!payment) {
    return (
      <div className="sf-container sf-page sf-page--narrow" data-hook="pay-gate">
        <h1 className="sf-page-title">{copy.pay.title(orderNumber)}</h1>
        <Form action={`/pay/${orderNumber}`} className="sf-lookup">
          <p className="sf-lookup-intro">{t || e ? copy.pay.gateFailed : copy.pay.gateIntro}</p>
          <label className="sf-field-inline-label" htmlFor="pay-gate-email">
            {copy.order.email}
          </label>
          <Input id="pay-gate-email" type="email" name="e" required autoComplete="email" />
          <Button type="submit">{copy.pay.gateButton}</Button>
        </Form>
      </div>
    )
  }

  return <PayView initial={payment} access={access} />
}
