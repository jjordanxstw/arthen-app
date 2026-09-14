import QRCode from "qrcode"
import { useEffect, useRef, useState } from "react"
import { copy } from "@/copy"
import { signOut, twoFactor } from "@/lib/auth"
import { AuthLayout } from "./AuthLayout"
import { Button, Field, Form, FormError, Input } from "./ui"

type Step = "password" | "codes" | "verify"

/**
 * TOTP enrolment, in two shapes. As the mandatory gate it takes over the whole
 * screen — the API refuses admin data routes in production until the account
 * has TOTP, while /v1/admin/auth/* stays reachable so this can always finish.
 * Embedded in Settings it is the voluntary path: how an admin enrols before
 * the gate ever applies (development included) or re-enrols on a new phone.
 */
export function TwoFactorEnroll({ embedded = false }: { embedded?: boolean }) {
  const [step, setStep] = useState<Step>("password")
  const [password, setPassword] = useState("")
  const [code, setCode] = useState("")
  const [totpUri, setTotpUri] = useState("")
  const [backupCodes, setBackupCodes] = useState<string[]>([])
  const [state, setState] = useState<"idle" | "busy" | "failed">("idle")

  const flow = (
    <div className="form">
      {embedded ? <p className="muted">{copy.twoFactor.setupIntro}</p> : null}
      <FormError>{state === "failed" ? copy.twoFactor.failed : null}</FormError>

      {step === "password" ? (
        <Form
          onSubmit={async () => {
            setState("busy")
            const result = await twoFactor.enable({ password })
            // The plugin can answer with an OTP flow; we only enrol TOTP.
            if (result.error || result.data?.method !== "totp") {
              setState("failed")
              return
            }
            setTotpUri(result.data.totpURI)
            setBackupCodes(result.data.backupCodes)
            setState("idle")
            setStep("codes")
          }}
        >
          <Field label={copy.twoFactor.passwordLabel} required>
            <Input
              type="password"
              required
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </Field>
          <div>
            <Button type="submit" loading={state === "busy"}>
              {copy.twoFactor.start}
            </Button>
          </div>
        </Form>
      ) : null}

      {step === "codes" ? (
        <div className="form">
          <div className="stack">
            <h2 className="card__title">{copy.twoFactor.backupTitle}</h2>
            <p className="muted">{copy.twoFactor.backupIntro}</p>
          </div>
          <ul className="backup-codes">
            {backupCodes.map((backupCode) => (
              <li key={backupCode}>
                <code>{backupCode}</code>
              </li>
            ))}
          </ul>
          <div>
            <Button onClick={() => setStep("verify")}>{copy.twoFactor.backupConfirm}</Button>
          </div>
        </div>
      ) : null}

      {step === "verify" ? (
        <Form
          onSubmit={async () => {
            setState("busy")
            const result = await twoFactor.verifyTotp({ code })
            if (result.error) {
              setState("failed")
              setCode("")
              return
            }
            // The session now carries twoFactorEnabled; reload past the gate.
            window.location.reload()
          }}
        >
          <h2 className="card__title">{copy.twoFactor.scanTitle}</h2>
          <TotpQr uri={totpUri} />
          <div className="stack">
            <p className="muted">{copy.twoFactor.manualKey}</p>
            <code className="totp-secret">{secretFromUri(totpUri)}</code>
          </div>
          <Field label={copy.login.totpCode} hint={copy.twoFactor.verifyHint} required>
            <Input
              required
              inputMode="numeric"
              autoComplete="one-time-code"
              mono
              value={code}
              onChange={(e) => setCode(e.target.value.trim())}
            />
          </Field>
          <div>
            <Button type="submit" loading={state === "busy"}>
              {copy.twoFactor.finish}
            </Button>
          </div>
        </Form>
      ) : null}
    </div>
  )

  // Embedded: just the flow, inside whatever panel hosts it.
  if (embedded) return flow

  // Gate: full screen, with a way out for someone who opened the wrong account.
  return (
    <AuthLayout
      title={copy.twoFactor.setupTitle}
      intro={copy.twoFactor.setupIntro}
      hook="two-factor-gate"
      footer={
        <Button variant="ghost" size="sm" onClick={() => signOut()}>
          {copy.nav.signOut}
        </Button>
      }
    >
      {flow}
    </AuthLayout>
  )
}

const secretFromUri = (uri: string): string => {
  try {
    return new URL(uri).searchParams.get("secret") ?? ""
  } catch {
    return ""
  }
}

function TotpQr({ uri }: { uri: string }) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas || !uri) return
    QRCode.toCanvas(canvas, uri, { width: 220, margin: 2 }).catch((error) =>
      console.error("QR render failed", error),
    )
  }, [uri])
  return (
    <div className="totp-qr">
      <canvas ref={canvasRef} role="img" aria-label={copy.twoFactor.scanTitle} />
    </div>
  )
}
