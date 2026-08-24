"use client"

import { Button } from "@arthen/ui"
import Link from "next/link"
import { copy } from "@/copy"

export function ErrorState({ retry }: { retry?: () => void }) {
  return (
    <div className="sf-state sf-state--error" data-hook="error-state">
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
      <p>{title}</p>
      {cta && href ? (
        <Link href={href} className="ui-button ui-button--secondary ui-button--base">
          {cta}
        </Link>
      ) : null}
    </div>
  )
}
