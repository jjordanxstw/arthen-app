import { parseInlineBold } from "@arthen/core"
import { IconArrowRight } from "@arthen/ui"
import type { Metadata } from "next"
import Image from "next/image"
import { HoldingSubscribe } from "@/components/holding/HoldingSubscribe"
import { copy } from "@/copy"
import { readHolding } from "@/lib/holding"
import { brandCase } from "@/lib/seo"

/**
 * The closed shop.
 *
 * Reached only by rewrite from the middleware, which has already decided the
 * shop is shut — so this renders the same screen for every URL, and the
 * visitor's address bar keeps the page they asked for.
 *
 * Everything on it comes from the KV mirror, never the database: a closed shop
 * that still cost a query per crawler would be worse than an open one. The
 * one thing that touches Postgres is a visitor deliberately joining the
 * restock list, which is worth waking it for.
 */
export const metadata: Metadata = {
  title: brandCase("Updating"),
  robots: { index: false, follow: false },
}

const TH_MONTHS = ["01", "02", "03", "04", "05", "06", "07", "08", "09", "10", "11", "12"]

/** `2026-09-17` → `17.09.26`. A log line, not a sentence. */
function stamp(isoDate: string): string {
  const [year, month, day] = isoDate.split("-")
  if (!year || !month || !day) return isoDate
  return `${day}.${TH_MONTHS[Number(month) - 1] ?? month}.${year.slice(2)}`
}

/** Owner-written text carries `**bold**` and nothing else — see core/rich-text. */
function Rich({ source }: { source: string }) {
  return (
    <>
      {parseInlineBold(source).map((segment, index) =>
        segment.bold ? (
          // biome-ignore lint/suspicious/noArrayIndexKey: segments are positional
          <strong key={index}>{segment.text}</strong>
        ) : (
          // biome-ignore lint/suspicious/noArrayIndexKey: segments are positional
          <span key={index}>{segment.text}</span>
        ),
      )}
    </>
  )
}

export default async function HoldingPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>
}) {
  const [holding, params] = await Promise.all([readHolding(), searchParams])
  const failed = params.error === "1"
  const limited = params.error === "limit"

  const heading = holding?.heading ?? copy.holding.heading
  const message = holding?.message ?? copy.holding.message
  const notes = holding?.notes ?? []
  const faq = holding?.faq ?? []
  const social = holding?.socialLinks ?? {}

  return (
    <main className="sf-holding" data-hook="holding">
      <div className="sf-holding-panel">
        {/* unoptimized: the project image loader treats every src as an R2
            object key, and this mark ships with the app. */}
        <Image
          src="/logos/arthen-mark.png"
          alt={heading}
          width={842}
          height={209}
          unoptimized
          priority
          className="sf-holding-logo"
        />

        <p className="sf-holding-message">{message}</p>

        <HoldingSubscribe />

        {notes.length > 0 ? (
          <ol className="sf-holding-log" aria-label={copy.holding.logLabel}>
            {notes.map((note) => (
              <li className="sf-holding-log-row" key={note.id}>
                <time className="sf-holding-log-date" dateTime={note.notedOn}>
                  {stamp(note.notedOn)}
                </time>
                <span className="sf-holding-log-body">
                  <Rich source={note.body} />
                </span>
              </li>
            ))}
          </ol>
        ) : null}

        <p className="sf-holding-wait">{copy.holding.wait}</p>

        {faq.length > 0 ? (
          <section className="sf-holding-faq" aria-labelledby="holding-faq-title">
            <h2 className="sf-holding-faq-title" id="holding-faq-title">
              {copy.holding.faqTitle}
            </h2>
            {/* <details> rather than a scripted accordion: the CSP has no
                nonce for anything inline, and this needs none. */}
            {faq.map((item) => (
              <details className="sf-holding-faq-item" key={item.id}>
                <summary className="sf-holding-faq-q">{item.question}</summary>
                <p className="sf-holding-faq-a">{item.answer}</p>
              </details>
            ))}
          </section>
        ) : null}

        {/* The way in, folded away: a plain form, because the CSP forbids
            inline scripts and this must work before any JavaScript does. Held
            open when the last try failed, so the error is not hidden behind a
            closed fold. */}
        <details className="sf-holding-enter" open={failed || limited}>
          <summary className="sf-holding-enter-toggle">{copy.holding.enterWithPassword}</summary>
          <form className="sf-holding-form" method="post" action="/api/holding">
            <div className="sf-holding-row">
              <label className="ui-visually-hidden" htmlFor="holding-password">
                {copy.holding.passwordLabel}
              </label>
              <input
                id="holding-password"
                name="password"
                className="sf-holding-input"
                type="password"
                required
                autoComplete="current-password"
                placeholder={copy.holding.passwordPlaceholder}
              />
              <button type="submit" className="sf-holding-go" aria-label={copy.holding.enter}>
                <IconArrowRight size={18} />
              </button>
            </div>
            {failed || limited ? (
              <p className="sf-form-error" role="alert">
                {limited ? copy.holding.tooManyTries : copy.holding.wrongPassword}
              </p>
            ) : null}
          </form>
        </details>

        <div className="sf-holding-social">
          {social.instagram ? (
            <a href={social.instagram} target="_blank" rel="noreferrer">
              {copy.holding.instagram}
            </a>
          ) : null}
          {social.tiktok ? (
            <a href={social.tiktok} target="_blank" rel="noreferrer">
              {copy.holding.tiktok}
            </a>
          ) : null}
        </div>
      </div>
    </main>
  )
}
