import type { Metadata } from "next"
import { notFound } from "next/navigation"
import { PayView } from "@/components/pay/PayView"
import { fetchPaymentView } from "@/lib/api"

interface Props {
  params: Promise<{ orderNumber: string }>
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { orderNumber } = await params
  return { title: `Pay ${orderNumber}`, robots: { index: false } }
}

export default async function PayPage({ params }: Props) {
  const { orderNumber } = await params
  const payment = await fetchPaymentView(orderNumber)
  if (!payment) notFound()
  return <PayView initial={payment} />
}
