"use client"

import { Button, Field, Input, Select } from "@arthen/ui"
import { useState } from "react"
import { copy } from "@/copy"
import { joinWaitlist } from "@/lib/client-api"

const SIZES = ["S", "M", "L", "XL", "XXL"]

export default function WaitlistPage() {
  const [form, setForm] = useState({ email: "", size: "", lineId: "", heightCm: "", weightKg: "" })
  const [state, setState] = useState<"idle" | "busy" | "done" | "error">("idle")

  return (
    <div className="sf-container sf-page sf-page--narrow" data-hook="waitlist">
      <p className="sf-drawer-label">{copy.waitlist.code}</p>
      <h1 className="sf-page-title">{copy.waitlist.title}</h1>
      <p className="sf-page-intro">{copy.waitlist.intro}</p>

      {state === "done" ? (
        <p className="sf-state sf-state--success" role="status">
          {copy.waitlist.success}
        </p>
      ) : (
        <form
          className="sf-waitlist-form"
          onSubmit={async (event) => {
            event.preventDefault()
            setState("busy")
            try {
              await joinWaitlist({
                email: form.email,
                interestedSize: form.size || undefined,
                lineId: form.lineId || undefined,
                heightCm: form.heightCm ? Number(form.heightCm) : undefined,
                weightKg: form.weightKg ? Number(form.weightKg) : undefined,
                source: "waitlist-page",
              })
              setState("done")
            } catch {
              setState("error")
            }
          }}
        >
          <Field label={copy.waitlist.email} required>
            {(props) => (
              <Input
                {...props}
                type="email"
                required
                autoComplete="email"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
              />
            )}
          </Field>
          <Field label={copy.waitlist.size}>
            {(props) => (
              <Select
                {...props}
                value={form.size}
                onChange={(e) => setForm({ ...form, size: e.target.value })}
              >
                <option value="">{copy.waitlist.sizeAny}</option>
                {SIZES.map((size) => (
                  <option key={size} value={size}>
                    {size}
                  </option>
                ))}
              </Select>
            )}
          </Field>
          <Field label={copy.waitlist.lineId}>
            {(props) => (
              <Input
                {...props}
                value={form.lineId}
                onChange={(e) => setForm({ ...form, lineId: e.target.value })}
              />
            )}
          </Field>
          <div className="sf-field-row">
            <Field label={copy.waitlist.heightCm}>
              {(props) => (
                <Input
                  {...props}
                  inputMode="numeric"
                  value={form.heightCm}
                  onChange={(e) =>
                    setForm({ ...form, heightCm: e.target.value.replace(/\D/g, "") })
                  }
                />
              )}
            </Field>
            <Field label={copy.waitlist.weightKg}>
              {(props) => (
                <Input
                  {...props}
                  inputMode="numeric"
                  value={form.weightKg}
                  onChange={(e) =>
                    setForm({ ...form, weightKg: e.target.value.replace(/\D/g, "") })
                  }
                />
              )}
            </Field>
          </div>
          {state === "error" ? (
            <p className="sf-form-error" role="alert">
              {copy.waitlist.error}
            </p>
          ) : null}
          <Button type="submit" loading={state === "busy"}>
            {copy.waitlist.button}
          </Button>
        </form>
      )}
    </div>
  )
}
