"use client"

import type { PaymentView } from "@arthen/contracts"
import { Badge, Button, IconUpload } from "@arthen/ui"
import Image from "next/image"
import Link from "next/link"
import QRCode from "qrcode"
import { useCallback, useEffect, useRef, useState } from "react"
import { copy } from "@/copy"
import {
  type PayAccessInput,
  presignProof,
  submitProof,
  uploadWithProgress,
} from "@/lib/client-api"
import { price } from "@/lib/format"

const ACCEPTED = ["image/jpeg", "image/png", "image/webp", "image/heic", "application/pdf"]
const MAX_BYTES = 10 * 1024 * 1024

export function PayView({ initial, access }: { initial: PaymentView; access: PayAccessInput }) {
  const [view, setView] = useState(initial)
  // The window closes on this screen the second the countdown reaches zero:
  // no QR left to scan, no upload box to use. The server refuses a late slip
  // regardless; this only stops the customer paying for an order that is gone.
  const [timedOut, setTimedOut] = useState(false)
  const markTimedOut = useCallback(() => setTimedOut(true), [])
  const lapsed = timedOut && view.orderStatus === "pending_payment"
  const payable =
    !lapsed && (view.orderStatus === "pending_payment" || view.orderStatus === "payment_submitted")
  const expired = lapsed || view.orderStatus === "expired" || view.orderStatus === "cancelled"

  return (
    <div className="sf-pay sf-container" data-hook="pay-page" data-status={view.orderStatus}>
      <header className="sf-pay-header">
        <h1 className="sf-page-title">{copy.pay.title(view.orderNumber)}</h1>
        <Badge tone={expired ? "danger" : payable ? "warn" : "success"}>
          {lapsed
            ? (copy.order.statusLabel.expired ?? "expired")
            : (copy.order.statusLabel[view.orderStatus] ?? view.orderStatus)}
        </Badge>
      </header>

      {expired ? (
        <div className="sf-state sf-state--error" data-hook="pay-expired" role="status">
          <p>{lapsed ? copy.pay.timedOut : copy.pay.expired}</p>
          <Link href="/collections/all" className="ui-button ui-button--secondary ui-button--base">
            {copy.errors.backHome}
          </Link>
        </div>
      ) : !payable ? (
        <div className="sf-state sf-state--success" data-hook="pay-confirmed">
          <p>{copy.pay.confirmed}</p>
          <Link
            href={`/order/${view.orderNumber}`}
            className="ui-button ui-button--secondary ui-button--base"
          >
            {copy.pay.orderLink}
          </Link>
        </div>
      ) : (
        <div className="sf-pay-layout">
          <section className="sf-pay-qr-panel" aria-label={copy.pay.scanInstruction}>
            <p className="sf-pay-amount-label">{copy.pay.amountDue}</p>
            <p className="sf-pay-amount">{price(view.amount)}</p>
            {view.orderStatus === "pending_payment" && view.expiresAt ? (
              <Countdown expiresAt={view.expiresAt} onExpire={markTimedOut} />
            ) : null}
            {view.qrPayload ? <QrCanvas payload={view.qrPayload} /> : null}
            <dl className="sf-pay-facts">
              <div>
                <dt>{copy.pay.accountName}</dt>
                <dd>{view.promptpayAccountName}</dd>
              </div>
              <div>
                <dt>{copy.pay.amountDue}</dt>
                <dd className="sf-pay-fact-amount">{price(view.amount)}</dd>
              </div>
            </dl>
            <p className="sf-pay-amount-note">{copy.pay.amountNote}</p>
          </section>

          <section className="sf-pay-steps-panel">
            <ol className="sf-pay-steps">
              {copy.pay.steps.map((step) => (
                <li key={step}>{step}</li>
              ))}
            </ol>

            {view.proof?.status === "rejected" ? (
              <div className="sf-pay-rejected" role="alert" data-hook="proof-rejected">
                <p className="sf-pay-rejected-title">{copy.pay.rejected}</p>
                {view.proof.rejectReason ? <p>“{view.proof.rejectReason}”</p> : null}
                <p>{copy.pay.rejectedRetry}</p>
              </div>
            ) : null}

            {view.proof?.status === "pending" ? (
              <div className="sf-state sf-state--success" data-hook="proof-submitted">
                <p className="sf-pay-submitted-title">{copy.pay.submitted}</p>
                <p>{copy.pay.submittedBody}</p>
                <Link href={`/order/${view.orderNumber}`} className="sf-text-link">
                  {copy.pay.orderLink} →
                </Link>
              </div>
            ) : (
              <ProofUploader
                orderNumber={view.orderNumber}
                access={access}
                amountMinor={view.amount.amountMinor}
                onSubmitted={setView}
              />
            )}
          </section>
        </div>
      )}
    </div>
  )
}

function QrCanvas({ payload }: { payload: string }) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    QRCode.toCanvas(canvas, payload, { width: 280, margin: 2 }).catch((error) =>
      console.error("QR render failed", error),
    )
  }, [payload])
  return (
    <canvas
      ref={canvasRef}
      className="sf-pay-qr"
      role="img"
      aria-label={copy.pay.scanInstruction}
    />
  )
}

function Countdown({ expiresAt, onExpire }: { expiresAt: string; onExpire: () => void }) {
  const [remaining, setRemaining] = useState(() => new Date(expiresAt).getTime() - Date.now())
  useEffect(() => {
    const timer = setInterval(() => setRemaining(new Date(expiresAt).getTime() - Date.now()), 1000)
    return () => clearInterval(timer)
  }, [expiresAt])
  const expired = remaining <= 0
  useEffect(() => {
    if (expired) onExpire()
  }, [expired, onExpire])

  if (expired) return null
  const hours = Math.floor(remaining / 3_600_000)
  const minutes = Math.floor((remaining % 3_600_000) / 60_000)
  const seconds = Math.floor((remaining % 60_000) / 1000)
  const pad = (n: number) => String(n).padStart(2, "0")
  return (
    <p className="sf-pay-countdown" data-hook="countdown">
      {copy.pay.expiresIn}{" "}
      <time className="sf-pay-countdown-time">
        {hours > 0 ? `${hours}:${pad(minutes)}:${pad(seconds)}` : `${minutes}:${pad(seconds)}`}
      </time>
    </p>
  )
}

function ProofUploader({
  orderNumber,
  access,
  amountMinor,
  onSubmitted,
}: {
  orderNumber: string
  access: PayAccessInput
  amountMinor: number
  onSubmitted: (view: PaymentView) => void
}) {
  const [file, setFile] = useState<File | null>(null)
  const [previewUrl, setPreviewUrl] = useState<string | null>(null)
  const [dragOver, setDragOver] = useState(false)
  const [progress, setProgress] = useState<number | null>(null)
  const [error, setError] = useState<string | null>(null)
  const inputRef = useRef<HTMLInputElement>(null)

  const pick = useCallback((candidate: File) => {
    setError(null)
    if (!ACCEPTED.includes(candidate.type)) {
      setError(copy.pay.fileWrongType)
      return
    }
    if (candidate.size > MAX_BYTES) {
      setError(copy.pay.fileTooLarge)
      return
    }
    setFile(candidate)
    setPreviewUrl((old) => {
      if (old) URL.revokeObjectURL(old)
      return candidate.type.startsWith("image/") ? URL.createObjectURL(candidate) : null
    })
  }, [])

  const submit = async () => {
    if (!file) return
    setError(null)
    setProgress(0)
    try {
      const presigned = await presignProof(orderNumber, access, {
        filename: file.name,
        mime: file.type,
        sizeBytes: file.size,
      })
      await uploadWithProgress(presigned.uploadUrl, file, setProgress)
      const next = await submitProof(orderNumber, access, {
        key: presigned.key,
        declaredAmountMinor: amountMinor,
      })
      onSubmitted(next)
    } catch (cause) {
      setProgress(null)
      setError(cause instanceof Error ? cause.message : copy.checkout.errorGeneric)
    }
  }

  return (
    <div className="sf-uploader" data-hook="slip-uploader">
      <h2 className="sf-uploader-title">{copy.pay.uploadTitle}</h2>
      <button
        type="button"
        className="sf-dropzone"
        data-drag={dragOver || undefined}
        onClick={() => inputRef.current?.click()}
        onDragOver={(event) => {
          event.preventDefault()
          setDragOver(true)
        }}
        onDragLeave={() => setDragOver(false)}
        onDrop={(event) => {
          event.preventDefault()
          setDragOver(false)
          const dropped = event.dataTransfer.files[0]
          if (dropped) pick(dropped)
        }}
      >
        {previewUrl ? (
          <Image
            src={previewUrl}
            alt={file?.name ?? ""}
            width={160}
            height={220}
            className="sf-dropzone-preview"
            unoptimized
          />
        ) : (
          <>
            <IconUpload size={28} />
            <span>{copy.pay.uploadHint}</span>
          </>
        )}
        {file ? <span className="sf-dropzone-filename">{file.name}</span> : null}
      </button>
      <input
        ref={inputRef}
        type="file"
        accept={ACCEPTED.join(",")}
        className="ui-visually-hidden"
        onChange={(event) => {
          const chosen = event.target.files?.[0]
          if (chosen) pick(chosen)
        }}
      />

      {progress !== null ? (
        <div
          className="sf-upload-progress"
          role="progressbar"
          aria-valuenow={progress}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label={copy.pay.uploadProgress(progress)}
        >
          <span className="sf-upload-progress-fill" style={{ width: `${progress}%` }} />
        </div>
      ) : null}

      {error ? (
        <p className="sf-form-error" role="alert">
          {error}
        </p>
      ) : null}

      <Button onClick={submit} disabled={!file || progress !== null} className="sf-uploader-submit">
        {progress !== null ? copy.pay.uploading : copy.pay.uploadButton}
      </Button>
    </div>
  )
}
