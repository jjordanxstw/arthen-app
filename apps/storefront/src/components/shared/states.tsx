"use client"

import { Button } from "@arthen/ui"
import Link from "next/link"
import { ScrambleText } from "@/components/fx/ScrambleText"
import { StippleVignette } from "@/components/fx/StippleVignette"
import { copy } from "@/copy"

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

export function EmptyState({ title, cta, href }: { title: string; cta?: string; href?: string }) {
  return (
    <div className="sf-state sf-state--empty" data-hook="empty-state">
      <p className="sf-state-code">{copy.errors.emptyCode}</p>
      <p>{title}</p>
      {cta && href ? (
        <Link href={href} className="ui-button ui-button--secondary ui-button--base">
          {cta}
        </Link>
      ) : null}
    </div>
  )
}

/**
 * The 404 voice: no box — an oversized pixel code over a flower that grows
 * and wilts on loop (the engine's erase IS the wilt), title resolving out of
 * scramble. Semantics stay honest: the page's h1 is the real title, the
 * giant code is decoration.
 */
export function NotFoundState() {
  return (
    <div className="sf-state sf-state--notfound" data-hook="not-found">
      <StippleVignette mode="wilt" />
      <p className="sf-state-code">{copy.errors.notFoundCode}</p>
      <span className="sf-notfound-code" aria-hidden="true">
        404
      </span>
      <h1>
        <ScrambleText text={copy.errors.notFoundTitle} />
      </h1>
      <p>{copy.errors.notFoundBody}</p>
      <Link href="/" className="ui-button ui-button--secondary ui-button--base">
        {copy.errors.backHome}
      </Link>
    </div>
  )
}
