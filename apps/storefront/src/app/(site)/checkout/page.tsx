"use client"

import type { DiscountQuoteResponse, QuoteResponse } from "@arthen/contracts"
import { checkoutRequestSchema } from "@arthen/contracts"
import { money } from "@arthen/core"
import { Button, Field, Input, Textarea } from "@arthen/ui"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { useEffect, useMemo, useState } from "react"
import { useCart } from "@/components/cart/CartProvider"
import { TURNSTILE_ENABLED, TurnstileWidget } from "@/components/checkout/TurnstileWidget"
import { EmptyState } from "@/components/shared/states"
import { copy } from "@/copy"
import { ApiError, requestDiscount, requestQuote, submitCheckout } from "@/lib/client-api"
import { price } from "@/lib/format"

type FieldKey =
  | "email"
  | "phone"
  | "recipient"
  | "line1"
  | "subdistrict"
  | "district"
  | "province"
  | "postalCode"

const validators: Record<FieldKey, (value: string) => string | null> = {
  email: (v) => (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v) ? null : copy.checkout.invalidEmail),
  phone: (v) => (/^0\d{8,9}$/.test(v.replace(/[\s-]/g, "")) ? null : copy.checkout.invalidPhone),
  recipient: (v) => (v.trim() ? null : copy.checkout.fieldRequired),
  line1: (v) => (v.trim() ? null : copy.checkout.fieldRequired),
  subdistrict: (v) => (v.trim() ? null : copy.checkout.fieldRequired),
  district: (v) => (v.trim() ? null : copy.checkout.fieldRequired),
  province: (v) => (v.trim() ? null : copy.checkout.fieldRequired),
  postalCode: (v) => (/^\d{5}$/.test(v) ? null : copy.checkout.invalidPostal),
}

export default function CheckoutPage() {
  const cart = useCart()
  const router = useRouter()

  const [form, setForm] = useState({
    email: "",
    phone: "",
    lineId: "",
    recipient: "",
    line1: "",
    line2: "",
    subdistrict: "",
    district: "",
    province: "",
    postalCode: "",
    heightCm: "",
    weightKg: "",
    note: "",
  })
  const [errors, setErrors] = useState<Partial<Record<FieldKey, string>>>({})
  const [quote, setQuote] = useState<QuoteResponse | null>(null)
  const [submitState, setSubmitState] = useState<"idle" | "busy">("idle")
  const [submitError, setSubmitError] = useState<string | null>(null)
  const [turnstileToken, setTurnstileToken] = useState<string | null>(null)
  // A promo code is priced by the API against this exact cart and checked
  // again at checkout; the shopper only ever sees the server's number.
  const [code, setCode] = useState("")
  const [discount, setDiscount] = useState<DiscountQuoteResponse | null>(null)
  const [codeState, setCodeState] = useState<"idle" | "busy" | "error">("idle")
  const [codeError, setCodeError] = useState<string | null>(null)
  const applyCode = async () => {
    if (!code.trim()) return
    setCodeState("busy")
    setCodeError(null)
    try {
      setDiscount(await requestDiscount(items, code.trim()))
      setCodeState("idle")
    } catch (error) {
      setDiscount(null)
      setCodeState("error")
      setCodeError(error instanceof ApiError ? error.message : copy.checkout.discountInvalid)
    }
  }

  const items = useMemo(
    () => cart.items.map((item) => ({ variantId: item.variantId, qty: item.qty })),
    [cart.items],
  )

  useEffect(() => {
    if (!cart.hydrated || items.length === 0) return
    let cancelled = false
    requestQuote(items)
      .then((q) => {
        if (!cancelled) setQuote(q)
      })
      .catch(() => {
        if (!cancelled) setQuote(null)
      })
    return () => {
      cancelled = true
    }
  }, [items, cart.hydrated])

  if (cart.hydrated && cart.items.length === 0) {
    return (
      <div className="sf-container sf-page">
        <h1 className="sf-page-title">{copy.checkout.title}</h1>
        <EmptyState title={copy.cart.empty} cta={copy.cart.emptyCta} href="/collections/all" />
      </div>
    )
  }

  const setField = (key: keyof typeof form) => (value: string) =>
    setForm((current) => ({ ...current, [key]: value }))

  const validateOnBlur = (key: FieldKey) => () =>
    setErrors((current) => ({ ...current, [key]: validators[key](form[key]) ?? undefined }))

  const onSubmit = async (event: React.FormEvent) => {
    event.preventDefault()
    const nextErrors: Partial<Record<FieldKey, string>> = {}
    for (const key of Object.keys(validators) as FieldKey[]) {
      const message = validators[key](form[key])
      if (message) nextErrors[key] = message
    }
    setErrors(nextErrors)
    if (Object.keys(nextErrors).length > 0) return

    const payload = checkoutRequestSchema.safeParse({
      items,
      email: form.email,
      phone: form.phone,
      lineId: form.lineId,
      shippingAddress: {
        recipient: form.recipient,
        phone: form.phone,
        line1: form.line1,
        line2: form.line2,
        subdistrict: form.subdistrict,
        district: form.district,
        province: form.province,
        postalCode: form.postalCode,
      },
      heightCm: form.heightCm ? Number(form.heightCm) : undefined,
      weightKg: form.weightKg ? Number(form.weightKg) : undefined,
      note: form.note,
      discountCode: discount?.code,
      turnstileToken: turnstileToken ?? undefined,
    })
    if (!payload.success) {
      setSubmitError(copy.checkout.errorGeneric)
      return
    }

    setSubmitState("busy")
    setSubmitError(null)
    try {
      const response = await submitCheckout(payload.data)
      cart.clear()
      // The pay token authorizes the pay page; without it (or the email) a
      // guessed order number opens nothing.
      router.push(`/pay/${response.orderNumber}?t=${response.payToken}`)
    } catch (error) {
      setSubmitState("idle")
      if (error instanceof ApiError && error.code === "OUT_OF_STOCK") {
        const sku = (error.details as { sku?: string } | undefined)?.sku
        const line = quote?.lines.find((l) => sku?.includes(l.size))
        setSubmitError(copy.checkout.errorSoldOut(line?.size ?? sku ?? "?"))
      } else if (error instanceof ApiError) {
        setSubmitError(error.message)
      } else {
        setSubmitError(copy.checkout.errorGeneric)
      }
    }
  }

  return (
    <div className="sf-container sf-page sf-checkout" data-hook="checkout">
      <h1 className="sf-page-title">{copy.checkout.title}</h1>
      {/* Step two of two. The cart page already showed the order in full, so
          this one is the form and nothing else — one column, no sidebar. */}
      <Link href="/cart" className="sf-text-link sf-checkout-back">
        ← {copy.checkout.backToCart}
      </Link>
      <form className="sf-checkout-form" onSubmit={onSubmit} noValidate>
        <fieldset className="sf-fieldset">
          <legend className="sf-fieldset-legend">{copy.checkout.contact}</legend>
          <Field label={copy.checkout.email} error={errors.email} required>
            {(props) => (
              <Input
                {...props}
                type="email"
                autoComplete="email"
                value={form.email}
                onChange={(e) => setField("email")(e.target.value)}
                onBlur={validateOnBlur("email")}
              />
            )}
          </Field>
          <Field label={copy.checkout.phone} error={errors.phone} required>
            {(props) => (
              <Input
                {...props}
                type="tel"
                autoComplete="tel"
                inputMode="tel"
                placeholder="0812345678"
                value={form.phone}
                onChange={(e) => setField("phone")(e.target.value)}
                onBlur={validateOnBlur("phone")}
              />
            )}
          </Field>
          <Field label={copy.checkout.lineId} hint={copy.checkout.lineHint}>
            {(props) => (
              <Input
                {...props}
                value={form.lineId}
                onChange={(e) => setField("lineId")(e.target.value)}
              />
            )}
          </Field>
        </fieldset>

        <fieldset className="sf-fieldset">
          <legend className="sf-fieldset-legend">{copy.checkout.shippingAddress}</legend>
          <Field label={copy.checkout.recipient} error={errors.recipient} required>
            {(props) => (
              <Input
                {...props}
                autoComplete="name"
                value={form.recipient}
                onChange={(e) => setField("recipient")(e.target.value)}
                onBlur={validateOnBlur("recipient")}
              />
            )}
          </Field>
          <Field label={copy.checkout.addressLine1} error={errors.line1} required>
            {(props) => (
              <Input
                {...props}
                autoComplete="address-line1"
                value={form.line1}
                onChange={(e) => setField("line1")(e.target.value)}
                onBlur={validateOnBlur("line1")}
              />
            )}
          </Field>
          <Field label={copy.checkout.addressLine2}>
            {(props) => (
              <Input
                {...props}
                autoComplete="address-line2"
                value={form.line2}
                onChange={(e) => setField("line2")(e.target.value)}
              />
            )}
          </Field>
          <div className="sf-field-row">
            <Field label={copy.checkout.subdistrict} error={errors.subdistrict} required>
              {(props) => (
                <Input
                  {...props}
                  value={form.subdistrict}
                  onChange={(e) => setField("subdistrict")(e.target.value)}
                  onBlur={validateOnBlur("subdistrict")}
                />
              )}
            </Field>
            <Field label={copy.checkout.district} error={errors.district} required>
              {(props) => (
                <Input
                  {...props}
                  value={form.district}
                  onChange={(e) => setField("district")(e.target.value)}
                  onBlur={validateOnBlur("district")}
                />
              )}
            </Field>
          </div>
          <div className="sf-field-row">
            <Field label={copy.checkout.province} error={errors.province} required>
              {(props) => (
                <Input
                  {...props}
                  autoComplete="address-level1"
                  value={form.province}
                  onChange={(e) => setField("province")(e.target.value)}
                  onBlur={validateOnBlur("province")}
                />
              )}
            </Field>
            <Field label={copy.checkout.postalCode} error={errors.postalCode} required>
              {(props) => (
                <Input
                  {...props}
                  inputMode="numeric"
                  autoComplete="postal-code"
                  maxLength={5}
                  value={form.postalCode}
                  onChange={(e) => setField("postalCode")(e.target.value)}
                  onBlur={validateOnBlur("postalCode")}
                />
              )}
            </Field>
          </div>
        </fieldset>

        <fieldset className="sf-fieldset">
          <legend className="sf-fieldset-legend">{copy.checkout.fitInfo}</legend>
          <p className="sf-fieldset-hint">{copy.checkout.fitExplainer}</p>
          <div className="sf-field-row">
            <Field label={copy.checkout.heightCm}>
              {(props) => (
                <Input
                  {...props}
                  inputMode="numeric"
                  value={form.heightCm}
                  onChange={(e) => setField("heightCm")(e.target.value.replace(/\D/g, ""))}
                />
              )}
            </Field>
            <Field label={copy.checkout.weightKg}>
              {(props) => (
                <Input
                  {...props}
                  inputMode="numeric"
                  value={form.weightKg}
                  onChange={(e) => setField("weightKg")(e.target.value.replace(/\D/g, ""))}
                />
              )}
            </Field>
          </div>
          <Field label={copy.checkout.note}>
            {(props) => (
              <Textarea
                {...props}
                rows={3}
                value={form.note}
                onChange={(e) => setField("note")(e.target.value)}
              />
            )}
          </Field>
        </fieldset>

        {/* The manifest closes the form rather than standing beside it: it
              is the last thing read before the order is placed, and it is the
              only place the quoted shipping and total are ever shown. */}
        <section className="sf-summary" aria-label={copy.checkout.summary}>
          <h2 className="sf-summary-title">{copy.checkout.summary}</h2>
          <ul className="sf-summary-items">
            {cart.items.map((item) => (
              <li key={item.variantId}>
                <span>
                  {item.productName} · {item.size} ×{item.qty}
                </span>
                <span>
                  {price(money(item.unitPrice.amountMinor * item.qty, item.unitPrice.currency))}
                </span>
              </li>
            ))}
          </ul>
          <dl className="sf-summary-rows">
            <div className="sf-summary-row">
              <dt>{copy.cart.subtotal}</dt>
              <dd>
                {quote ? price(quote.subtotal) : price(money(cart.subtotalMinor, cart.currency))}
              </dd>
            </div>
            <div className="sf-summary-row">
              <dt>{copy.cart.shipping}</dt>
              <dd>{discount ? price(discount.shipping) : quote ? price(quote.shipping) : "—"}</dd>
            </div>
            {discount && !discount.freeShipping ? (
              <div className="sf-summary-row">
                <dt>
                  {copy.checkout.discountRow} <span className="sf-mono">{discount.code}</span>
                </dt>
                <dd>−{price(discount.discount)}</dd>
              </div>
            ) : null}
            <div className="sf-summary-row sf-summary-row--total">
              <dt>{copy.cart.total}</dt>
              <dd>{discount ? price(discount.total) : quote ? price(quote.total) : "—"}</dd>
            </div>
          </dl>

          <div className="sf-discount" data-hook="discount">
            <label className="ui-visually-hidden" htmlFor="discount-code">
              {copy.checkout.discountCode}
            </label>
            <div className="sf-newsletter-row">
              <input
                id="discount-code"
                className="sf-newsletter-input"
                placeholder={copy.checkout.discountCode}
                value={code}
                autoCapitalize="characters"
                autoComplete="off"
                onChange={(event) => {
                  setCode(event.target.value.toUpperCase())
                  if (discount) setDiscount(null)
                }}
                onKeyDown={(event) => {
                  if (event.key === "Enter") {
                    event.preventDefault()
                    void applyCode()
                  }
                }}
              />
              <button
                type="button"
                className="sf-newsletter-go"
                aria-label={copy.checkout.applyCode}
                disabled={codeState === "busy" || !code.trim()}
                onClick={() => void applyCode()}
              >
                {discount ? copy.checkout.codeApplied : copy.checkout.applyCode}
              </button>
            </div>
            {codeError ? (
              <p className="sf-form-error" role="alert">
                {codeError}
              </p>
            ) : null}
          </div>
        </section>

        <p className="sf-checkout-terms" data-hook="preorder-terms">
          {copy.checkout.terms}{" "}
          <Link href="/pages/pre-order-policy" className="sf-text-link">
            {copy.footer.preorderPolicy}
          </Link>
        </p>

        {submitError ? (
          <p className="sf-form-error" role="alert">
            {submitError}
          </p>
        ) : null}

        <TurnstileWidget onToken={setTurnstileToken} />
        <Button
          type="submit"
          className="sf-checkout-submit"
          loading={submitState === "busy"}
          disabled={TURNSTILE_ENABLED && !turnstileToken}
        >
          {submitState === "busy" ? copy.checkout.placing : copy.checkout.placeOrder}
        </Button>
      </form>
    </div>
  )
}
