"use client"

import { IconArrowRight } from "@arthen/ui"
import { useState } from "react"
import { copy } from "@/copy"
import { subscribe } from "@/lib/client-api"

/**
 * The restock list, on the one page a closed shop serves.
 *
 * The page asks people to sign up, so this has to be a real address field that
 * really posts — the password field below it is the owner's way in and looks
 * nothing like an invitation. Posting straight to the API rather than through
 * the storefront: the middleware gates pages, and the API is a different
 * origin, so this keeps working while the shop is shut.
 */
export function HoldingSubscribe() {
  const [email, setEmail] = useState("")
  const [state, setState] = useState<"idle" | "busy" | "done" | "error">("idle")

  if (state === "done") {
    return (
      <p className="sf-holding-subscribed" role="status">
        {copy.holding.subscribeSuccess}
      </p>
    )
  }

  return (
    <form
      className="sf-holding-form"
      data-hook="holding-subscribe"
      onSubmit={async (event) => {
        event.preventDefault()
        setState("busy")
        try {
          await subscribe({ email, source: "holding" })
          setState("done")
        } catch {
          setState("error")
        }
      }}
    >
      <div className="sf-holding-row">
        <label className="ui-visually-hidden" htmlFor="holding-email">
          {copy.holding.subscribeLabel}
        </label>
        <input
          id="holding-email"
          name="email"
          className="sf-holding-input"
          type="email"
          required
          autoComplete="email"
          placeholder={copy.holding.subscribePlaceholder}
          value={email}
          onChange={(event) => setEmail(event.target.value)}
        />
        <button
          type="submit"
          className="sf-holding-go"
          aria-label={copy.holding.subscribeButton}
          disabled={state === "busy"}
        >
          <IconArrowRight size={18} />
        </button>
      </div>
      {state === "error" ? (
        <p className="sf-form-error" role="alert">
          {copy.holding.subscribeError}
        </p>
      ) : null}
    </form>
  )
}
