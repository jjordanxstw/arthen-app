import { Button, Field, Input } from "@arthen/ui"
import QRCode from "qrcode"
import { useEffect, useRef, useState } from "react"
import { copy } from "@/copy"
import { signOut, twoFactor } from "@/lib/auth"

type Step = "password" | "codes" | "verify"

/**
 * Mandatory enrolment gate. The API refuses admin data routes in production
 * until the account has TOTP, but /v1/admin/auth/* stays reachable — so this
 * screen can always complete the setup it demands.
 */
export function TwoFactorEnroll() {
  const [step, setStep] = useState<Step>("password")
  const [password, setPassword] = useState("")
  const [code, setCode] = useState("")
  const [totpUri, setTotpUri] = useState("")
  const [backupCodes, setBackupCodes] = useState<string[]>([])
  const [state, setState] = useState<"idle" | "busy" | "failed">("idle")

  return (
    <div className="adm-login">
      <div className="adm-login-card">
        <h1 className="adm-login-title">{copy.twoFactor.setupTitle}</h1>
        <p className="adm-muted">{copy.twoFactor.setupIntro}</p>
        {state === "failed" ? (
          <p className="adm-form-error" role="alert">
            {copy.twoFactor.failed}
          </p>
        ) : null}

        {step === "password" ? (
          <form
            className="adm-form"
            onSubmit={async (event) => {
              event.preventDefault()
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
              {copy.twoFactor.start}
            </Button>
          </form>
        ) : null}

        {step === "codes" ? (
          <div className="adm-form">
            <h2 className="adm-section-title">{copy.twoFactor.backupTitle}</h2>
            <p className="adm-muted">{copy.twoFactor.backupIntro}</p>
            <ul className="adm-backup-codes">
              {backupCodes.map((backupCode) => (
                <li key={backupCode}>
                  <code>{backupCode}</code>
                </li>
              ))}
            </ul>
            <Button type="button" onClick={() => setStep("verify")}>
              {copy.twoFactor.backupConfirm}
            </Button>
          </div>
        ) : null}

        {step === "verify" ? (
          <form
            className="adm-form"
            onSubmit={async (event) => {
              event.preventDefault()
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
            <h2 className="adm-section-title">{copy.twoFactor.scanTitle}</h2>
            <TotpQr uri={totpUri} />
            <p className="adm-muted">{copy.twoFactor.manualKey}</p>
            <code className="adm-totp-secret">{secretFromUri(totpUri)}</code>
            <p className="adm-muted">{copy.twoFactor.verifyHint}</p>
            <Field label={copy.login.totpCode} required>
              {(props) => (
                <Input
                  {...props}
                  required
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  value={code}
                  onChange={(e) => setCode(e.target.value.trim())}
                />
              )}
            </Field>
            <Button type="submit" loading={state === "busy"}>
              {copy.twoFactor.finish}
            </Button>
          </form>
        ) : null}

        <Button variant="ghost" size="sm" onClick={() => signOut()}>
          {copy.nav.signOut}
        </Button>
      </div>
    </div>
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
  return <canvas ref={canvasRef} role="img" aria-label={copy.twoFactor.scanTitle} />
}
