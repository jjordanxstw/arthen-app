"use client"

import { IconArrowRight } from "@arthen/ui"
import { useState } from "react"
import { copy } from "@/copy"
import { joinWaitlist } from "@/lib/client-api"

/**
 * One bordered row: a borderless field and the arrow that submits it.
 *
 * The placeholder reads "subscribe" rather than naming the format, so the
 * visible word is decoration, not the label. Everything that actually says
 * what the control wants is still there for assistive tech — the hidden
 * label, `type="email"`, and the arrow's own name — and the browser still
 * validates the address before this ever posts.
 */
export function NewsletterForm({ source }: { source: string }) {
  const [email, setEmail] = useState("")
  const [state, setState] = useState<"idle" | "busy" | "done" | "error">("idle")

  return state === "done" ? (
    <p className="sf-form-success" role="status">
      {copy.home.newsletterSuccess}
    </p>
  ) : (
    <form
      className="sf-newsletter-form"
      onSubmit={async (event) => {
        event.preventDefault()
        setState("busy")
        try {
          await joinWaitlist({ email, source })
          setState("done")
        } catch {
          setState("error")
        }
      }}
    >
      <div className="sf-newsletter-row">
        <label className="ui-visually-hidden" htmlFor={`newsletter-${source}`}>
          {copy.waitlist.email}
        </label>
        <input
          id={`newsletter-${source}`}
          className="sf-newsletter-input"
          type="email"
          required
          placeholder={copy.home.newsletterPlaceholder}
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          autoComplete="email"
        />
        <button
          type="submit"
          className="sf-newsletter-go"
          aria-label={copy.home.newsletterButton}
          disabled={state === "busy"}
        >
          <IconArrowRight size={16} />
        </button>
      </div>

      {/* Outside the row on purpose: inside it, the message would land in the
          bordered box and break the single line. */}
      {state === "error" ? (
        <p className="sf-form-error" role="alert">
          {copy.home.newsletterError}
        </p>
      ) : null}
    </form>
  )
}
