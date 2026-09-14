"use client"

import { Button } from "@arthen/ui"
import Link from "next/link"
import type { ReactNode } from "react"
import { copy } from "@/copy"

/* The one loop the site owns. It ships from /public rather than the CDN: that
   bucket carries product photography, uploaded through the admin, and a fixed
   piece of chrome has no business in it — nor anything to gain from being
   resized on the way out. Scaled and re-encoded once, from 1200px of GIF to
   640px of animated WebP, which is the same picture at a quarter of the bytes.

   A <picture> rather than next/image, and the reason is the first source: an
   eighteen-frame loop is motion, and anyone who has asked their system for
   less of it gets the still frame instead. next/image cannot express that
   swap, and the custom loader would rewrite a bare src to the CDN besides. */
const NOTICE_LOOP = "/smiley-start.webp"
const NOTICE_STILL = "/smiley-start-still.webp"
const NOTICE_FRAME = 640

export function ErrorState({ retry }: { retry?: () => void }) {
  return (
    <div className="sf-state sf-state--error" data-hook="error-state">
      <p className="sf-state-code">{copy.errors.errorCode}</p>
      <h2>{copy.errors.title}</h2>
      <p>{copy.errors.body}</p>
      {retry ? (
        <Button variant="secondary" onClick={retry}>
          {copy.errors.retry}
        </Button>
      ) : null}
    </div>
  )
}

/**
 * What a room says when it has nothing to give: a line of type, the shrug,
 * and — where there is one worth offering — the way back.
 *
 * The title is a `p` by default and an `h1` on the 404, which is the only one
 * of these that IS the page rather than a report inside it.
 */
function Notice({
  title,
  note,
  cta,
  href,
  heading = false,
  hook,
}: {
  title: string
  note?: string
  cta?: string
  href?: string
  heading?: boolean
  hook: string
}) {
  const titled: ReactNode = heading ? (
    <h1 className="sf-notice-title">{title}</h1>
  ) : (
    <p className="sf-notice-title">{title}</p>
  )

  return (
    <div className="sf-notice" data-hook={hook}>
      {titled}
      {note ? <p className="sf-notice-note">{note}</p> : null}
      <picture className="sf-notice-figure">
        <source srcSet={NOTICE_STILL} media="(prefers-reduced-motion: reduce)" type="image/webp" />
        <img
          src={NOTICE_LOOP}
          alt=""
          width={NOTICE_FRAME}
          height={NOTICE_FRAME}
          decoding="async"
          className="sf-notice-image"
        />
      </picture>
      {cta && href ? (
        <Link href={href} className="sf-notice-action">
          {/* The label is its own element so the hover rule can be drawn under
              the words alone, leaving the arrow beside them clear. */}
          <span className="sf-notice-action-label">{cta}</span>
          <span aria-hidden="true">→</span>
        </Link>
      ) : null}
    </div>
  )
}

export function EmptyState({ title, cta, href }: { title: string; cta?: string; href?: string }) {
  return <Notice title={title} cta={cta} href={href} hook="empty-state" />
}

export function NotFoundState() {
  return (
    <Notice
      heading
      title={copy.errors.notFoundTitle}
      note={copy.errors.notFoundBody}
      cta={copy.errors.returnHome}
      href="/"
      hook="not-found"
    />
  )
}
