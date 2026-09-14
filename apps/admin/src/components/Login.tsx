import { useState } from "react"
import { copy } from "@/copy"
import { signIn, twoFactor } from "@/lib/auth"
import { AuthLayout } from "./AuthLayout"
import { Button, Field, Form, FormError, Input } from "./ui"

type Step = "credentials" | "totp" | "backup"

export function LoginScreen() {
  const [step, setStep] = useState<Step>("credentials")
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [code, setCode] = useState("")
  const [state, setState] = useState<"idle" | "busy" | "failed">("idle")

  if (step === "credentials") {
    return (
      <AuthLayout title={copy.login.title} intro={copy.login.intro} hook="login">
        <Form
          onSubmit={async () => {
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
          <FormError>{state === "failed" ? copy.login.failed : null}</FormError>
          <Field label={copy.login.email} required>
            <Input
              type="email"
              required
              autoComplete="username"
              autoFocus
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </Field>
          <Field label={copy.login.password} required>
            <Input
              type="password"
              required
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </Field>
          <Button type="submit" loading={state === "busy"}>
            {copy.login.button}
          </Button>
        </Form>
      </AuthLayout>
    )
  }

  const usingBackup = step === "backup"
  return (
    <AuthLayout
      title={copy.login.totpTitle}
      intro={usingBackup ? copy.login.backupCode : copy.login.totpHint}
      hook="login-totp"
      footer={
        <Button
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
      }
    >
      <Form
        onSubmit={async () => {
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
        <FormError>{state === "failed" ? copy.login.totpFailed : null}</FormError>
        <Field label={usingBackup ? copy.login.backupCode : copy.login.totpCode} required>
          <Input
            required
            autoFocus
            autoComplete="one-time-code"
            inputMode={usingBackup ? "text" : "numeric"}
            mono
            value={code}
            onChange={(e) => setCode(e.target.value.trim())}
          />
        </Field>
        <Button type="submit" loading={state === "busy"}>
          {copy.login.totpVerify}
        </Button>
      </Form>
    </AuthLayout>
  )
}
