"use client"

import { Button, Input } from "@arthen/ui"
import { useState } from "react"
import { copy } from "@/copy"
import { joinWaitlist } from "@/lib/client-api"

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
      <label className="ui-visually-hidden" htmlFor={`newsletter-${source}`}>
        {copy.waitlist.email}
      </label>
      <Input
        id={`newsletter-${source}`}
        type="email"
        required
        placeholder={copy.home.newsletterPlaceholder}
        value={email}
        onChange={(event) => setEmail(event.target.value)}
        autoComplete="email"
      />
      <Button type="submit" variant="secondary" loading={state === "busy"}>
        {copy.home.newsletterButton}
      </Button>
      {state === "error" ? (
        <p className="sf-form-error" role="alert">
          {copy.home.newsletterError}
        </p>
      ) : null}
    </form>
  )
}
