import { Button, Field, Input } from "@arthen/ui"
import { useState } from "react"
import { copy } from "@/copy"
import { signIn } from "@/lib/auth"

export function LoginScreen() {
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [state, setState] = useState<"idle" | "busy" | "failed">("idle")

  return (
    <div className="adm-login">
      <form
        className="adm-login-card"
        onSubmit={async (event) => {
          event.preventDefault()
          setState("busy")
          const result = await signIn.email({ email, password })
          if (result.error) setState("failed")
          // Success re-renders the shell via useSession.
        }}
      >
        <h1 className="adm-login-title">{copy.appName}</h1>
        {state === "failed" ? (
          <p className="adm-form-error" role="alert">
            {copy.login.failed}
          </p>
        ) : null}
        <Field label={copy.login.email} required>
          {(props) => (
            <Input
              {...props}
              type="email"
              required
              autoComplete="username"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          )}
        </Field>
        <Field label={copy.login.password} required>
          {(props) => (
            <Input
              {...props}
              type="password"
              required
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          )}
        </Field>
        <Button type="submit" loading={state === "busy"}>
          {copy.login.button}
        </Button>
      </form>
    </div>
  )
}
