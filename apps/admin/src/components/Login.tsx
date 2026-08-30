import { Button, Field, Input } from "@arthen/ui"
import { useState } from "react"
import { copy } from "@/copy"
import { signIn, twoFactor } from "@/lib/auth"

type Step = "credentials" | "totp" | "backup"

export function LoginScreen() {
  const [step, setStep] = useState<Step>("credentials")
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [code, setCode] = useState("")
  const [state, setState] = useState<"idle" | "busy" | "failed">("idle")

  if (step === "credentials") {
    return (
      <div className="adm-login">
        <form
          className="adm-login-card"
          onSubmit={async (event) => {
            event.preventDefault()
            setState("busy")
            const result = await signIn.email({ email, password })
            if (result.error) {
              setState("failed")
              return
            }
            // Enrolled accounts get no session yet — a TOTP code completes it.
            if ((result.data as { twoFactorRedirect?: boolean } | null)?.twoFactorRedirect) {
              setState("idle")
              setStep("totp")
            }
            // Otherwise success re-renders the shell via useSession.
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

  const usingBackup = step === "backup"
  return (
    <div className="adm-login">
      <form
        className="adm-login-card"
        onSubmit={async (event) => {
          event.preventDefault()
          setState("busy")
          const result = usingBackup
            ? await twoFactor.verifyBackupCode({ code })
            : await twoFactor.verifyTotp({ code })
          if (result.error) {
            setState("failed")
            setCode("")
            return
          }
          // Session now exists; useSession swaps in the shell.
        }}
      >
        <h1 className="adm-login-title">{copy.login.totpTitle}</h1>
        <p className="adm-muted">{usingBackup ? copy.login.backupCode : copy.login.totpHint}</p>
        {state === "failed" ? (
          <p className="adm-form-error" role="alert">
            {copy.login.totpFailed}
          </p>
        ) : null}
        <Field label={usingBackup ? copy.login.backupCode : copy.login.totpCode} required>
          {(props) => (
            <Input
              {...props}
              required
              autoComplete="one-time-code"
              inputMode={usingBackup ? "text" : "numeric"}
              value={code}
              onChange={(e) => setCode(e.target.value.trim())}
            />
          )}
        </Field>
        <Button type="submit" loading={state === "busy"}>
          {copy.login.totpVerify}
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={() => {
            setCode("")
            setState("idle")
            setStep(usingBackup ? "totp" : "backup")
          }}
        >
          {usingBackup ? copy.login.useTotpCode : copy.login.useBackupCode}
        </Button>
      </form>
    </div>
  )
}
