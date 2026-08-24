"use client"

import { Button, Field, Input } from "@arthen/ui"
import { useRouter } from "next/navigation"
import { useState } from "react"
import { copy } from "@/copy"

export function LookupForm({
  initialNumber = "",
  notFoundError = false,
}: {
  initialNumber?: string
  notFoundError?: boolean
}) {
  const router = useRouter()
  const [number, setNumber] = useState(initialNumber)
  const [email, setEmail] = useState("")

  return (
    <form
      className="sf-lookup"
      data-hook="order-lookup"
      onSubmit={(event) => {
        event.preventDefault()
        router.push(
          `/order/${number.trim().toUpperCase()}?email=${encodeURIComponent(email.trim())}`,
        )
      }}
    >
      <p className="sf-lookup-intro">{copy.order.lookupIntro}</p>
      {notFoundError ? (
        <p className="sf-form-error" role="alert">
          {copy.order.notFound}
        </p>
      ) : null}
      <Field label={copy.order.orderNumber} required>
        {(props) => (
          <Input
            {...props}
            required
            placeholder={copy.order.orderNumberPlaceholder}
            value={number}
            onChange={(event) => setNumber(event.target.value)}
          />
        )}
      </Field>
      <Field label={copy.order.email} required>
        {(props) => (
          <Input
            {...props}
            type="email"
            required
            autoComplete="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
          />
        )}
      </Field>
      <Button type="submit">{copy.order.lookupButton}</Button>
    </form>
  )
}
